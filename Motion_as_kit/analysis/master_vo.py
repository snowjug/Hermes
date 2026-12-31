"""Voice mastering: one broadcast-style chain for the narration, with NO change in timing (numpy and ffmpeg only).

    high-pass 80 Hz -> presence +2.5 dB around 4 kHz -> de-ess 5-8 kHz (dynamic) -> 3:1 compression (6 ms attack, 140 ms release, 4 ms
    look-ahead) -> the speech level of the raw voice restored -> true-peak limiter at -1.5 dBTP -> 8 ms fades at both ends; mono.

Every filter is zero-phase (applied in the frequency domain) and every gain curve is computed from the signal and applied in place, so the output
has the same length and every word sits on the same sample as in the input: data/lyrics.json and the beat-snapped onsets stay valid. By default
the mastered voice keeps the raw voice's speech level (it is denser, not louder), so the absolute-dB cue sheets keep their balance; the final mix is
loudness-normalised to -14 LUFS anyway.

In the pipeline audio_vo.py runs it by default after align_vo.py (episode.json "voice": {"master": false} skips it; an object overrides options, e.g.
{"presence_db": 3, "ratio": 2.5, "deess": 0.7}; an episode with an "edit" block already went through edit_vo.py's chain and is left alone). It keeps the
unmastered original as audio/voiceover.raw.wav, writes the mastered audio/voiceover.wav and .mp3, and a second run changes nothing (audio/voiceover.master.json).

    EPISODE=<id> python analysis/master_vo.py [--force]                       # what audio_vo.py does
    python analysis/master_vo.py in.wav out.wav [--report] [--script script.json]    # one file; --report prints LUFS/LRA/crest/true peak/tilt before
                                                                                    # and after (needs scipy), --script adds the whisper match
"""
import hashlib, json, shutil, subprocess, sys, wave
from pathlib import Path

import numpy as np

DEFAULTS = {
    "hp": 80.0,  # Hz, the -3 dB point of a 12 dB/octave zero-phase high-pass
    "presence_db": 2.5, "presence_hz": 4000.0, "presence_q": 0.8,
    "deess": 1.0,  # 0 = off; scales the reduction (1 = 3:1 above the threshold, at most 6 dB, on the loudest sibilants)
    "deess_lo": 5000.0, "deess_hi": 8000.0, "deess_pct": 90.0,
    "ratio": 3.0, "threshold_pct": 65.0, "knee_db": 8.0, "attack_ms": 6.0, "release_ms": 140.0, "lookahead_ms": 4.0,
    "makeup_db": 0.0,  # on top of keeping the raw speech level
    "ceiling_dbtp": -1.5, "fade_ms": 8.0,
}


# ---------------------------------------------------------------- files
def read_audio(path: Path):
    """(mono float32, sample rate): any format ffmpeg reads; several channels are averaged (centred mono)."""
    p = json.loads(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries", "stream=sample_rate", "-of", "json", str(path)],
                                  capture_output=True, text=True, check=True).stdout)
    sr = int(p["streams"][0]["sample_rate"])
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy(), sr


def write_wav(path: Path, x: np.ndarray, sr: int) -> None:
    pcm = (np.clip(x, -1.0, 1.0) * 32767).round().astype("<i2")
    with wave.open(str(path), "wb") as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(sr); f.writeframes(pcm.tobytes())


def encode_mp3(wav: Path, mp3: Path) -> None:
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-ar", "44100", "-ac", "1", "-b:a", "192k", str(mp3)], check=True)


def sha1(path: Path) -> str:
    return hashlib.sha1(path.read_bytes()).hexdigest()


# ---------------------------------------------------------------- building blocks
def zero_phase(x: np.ndarray, sr: int, response) -> np.ndarray:
    """Filter with a real magnitude response f -> gain applied in the frequency domain: no phase, so no delay."""
    n = len(x)
    size = 1 << int(np.ceil(np.log2(n + int(0.1 * sr))))
    f = np.fft.rfftfreq(size, 1.0 / sr)
    return np.fft.irfft(np.fft.rfft(x.astype(np.float64), size) * response(f), size)[:n]


def hp_response(f, fc):
    return 1.0 / np.sqrt(1.0 + (fc / np.maximum(f, 1e-3)) ** 4)


def bell_response(f, f0, gain_db, q):
    a, x = 10 ** (gain_db / 40), f / f0
    return np.sqrt((1 - x ** 2) ** 2 + (x * a / q) ** 2) / np.sqrt((1 - x ** 2) ** 2 + (x / (a * q)) ** 2)


def band_response(f, lo, hi):
    return hp_response(f, lo) / np.sqrt(1.0 + (np.maximum(f, 1e-3) / hi) ** 4)


def block_db(x: np.ndarray, hop: int, win: int):
    """Power in dB of `win`-sample windows centred every `hop` samples, and the centres."""
    c = np.concatenate([[0.0], np.cumsum(x.astype(np.float64) ** 2)])
    centres = np.arange(0, len(x), hop)
    a, b = np.clip(centres - win // 2, 0, len(x)), np.clip(centres + win // 2, 0, len(x))
    return 10 * np.log10((c[b] - c[a]) / np.maximum(b - a, 1) + 1e-12), centres


def smooth_gain(target: np.ndarray, fs: float, attack_ms: float, release_ms: float) -> np.ndarray:
    """One-pole follower of a gain reduction in dB (<= 0): fast when the reduction deepens, slow when it lets go."""
    a_att, a_rel = np.exp(-1.0 / (attack_ms * 1e-3 * fs)), np.exp(-1.0 / (release_ms * 1e-3 * fs))
    out, prev = np.empty_like(target), 0.0
    for i, g in enumerate(target.tolist()):
        c = a_att if g < prev else a_rel
        prev = c * prev + (1 - c) * g
        out[i] = prev
    return out


def deess(x: np.ndarray, sr: int, o: dict):
    """Dynamic de-esser: the 5-8 kHz band is turned down, and only it, when it jumps above its own usual level."""
    s = zero_phase(x, sr, lambda f: band_response(f, o["deess_lo"], o["deess_hi"]))
    hop = max(1, sr // 2000)
    lvl, centres = block_db(s, hop, int(0.003 * sr))
    full, _ = block_db(x, hop, int(0.003 * sr))
    active = full > full.max() - 45
    thr = np.percentile(lvl[active], o["deess_pct"])
    gr = -np.minimum(np.maximum(lvl - thr, 0.0) * (2.0 / 3.0) * o["deess"], 6.0 * o["deess"])
    gr[~active] = 0.0
    gr = smooth_gain(gr, sr / hop, 1.0, 30.0)
    cut = 1.0 - 10 ** (np.interp(np.arange(len(x)), centres, gr) / 20)
    return x - s * cut, float(gr.min())


def compress(x: np.ndarray, sr: int, o: dict):
    """Feed-forward compressor on a 10 ms RMS detector: threshold at the given percentile of the speech levels, soft knee, look-ahead."""
    hop = max(1, sr // 1000)
    lvl, centres = block_db(x, hop, int(0.010 * sr))
    active = lvl > lvl.max() - 45
    thr = float(np.percentile(lvl[active], o["threshold_pct"]))
    over, knee, slope = lvl - thr, o["knee_db"], 1.0 / o["ratio"] - 1.0
    gr = np.where(over <= -knee / 2, 0.0, np.where(over >= knee / 2, slope * over, slope * (over + knee / 2) ** 2 / (2 * knee)))
    fs = sr / hop
    gr = smooth_gain(gr, fs, o["attack_ms"], o["release_ms"])
    la = int(round(o["lookahead_ms"] * 1e-3 * fs))
    if la:
        gr = np.concatenate([gr[la:], np.full(la, gr[-1])])  # the gain starts to move before the loud part arrives
    gain = np.interp(np.arange(len(x)), centres, gr)
    return x * 10 ** (gain / 20), {"threshold_db": round(thr, 1), "gr_max_db": round(float(-gr.min()), 1), "gr_mean_db": round(float(-gr[active].mean()), 1)}


def _sinc_taps(d: float, half: int = 16) -> np.ndarray:
    """Kaiser-windowed sinc (beta 8) giving the value at offset d (0..1) between two samples from the 2*half samples around it."""
    j = np.arange(-half + 1, half + 1) - d
    return np.sinc(j) * np.i0(8.0 * np.sqrt(np.maximum(0.0, 1 - (j / half) ** 2))) / np.i0(8.0)


def peak_envelope(x: np.ndarray) -> np.ndarray:
    """For every sample, the largest |value| of the signal 4x oversampled around it (the true peak, windowed-sinc interpolation)."""
    half = 16
    xp = np.concatenate([np.zeros(half - 1), x.astype(np.float64), np.zeros(half)])
    pk = np.abs(x).astype(np.float64)
    for d in (0.25, 0.5, 0.75):
        y = np.convolve(xp, _sinc_taps(d, half)[::-1], mode="valid")
        pk = np.maximum(pk, np.abs(y))
    return pk


def true_peak_db(x: np.ndarray) -> float:
    return 20 * float(np.log10(peak_envelope(x).max() + 1e-12))


def limit(x: np.ndarray, sr: int, ceiling_db: float):
    """True-peak limiter: gain from a 3 ms look-ahead minimum, smoothed to arrive before the peak, released over ~50 ms; nothing is delayed."""
    ceil = 10 ** (ceiling_db / 20)
    pk = peak_envelope(x)
    hot = np.flatnonzero(pk > ceil)
    if not len(hot):
        return x, 0, 0.0
    n, half = len(x), int(0.003 * sr)
    g = np.ones(n)
    for i, need in zip(hot.tolist(), (ceil / pk[hot]).tolist()):
        a, b = max(0, i - half), min(n, i + half + 1)
        np.minimum(g[a:b], need, out=g[a:b])
    c = np.concatenate([[0.0], np.cumsum(g)])
    idx = np.arange(n)
    h = half // 2
    lo, hi = np.clip(idx - h, 0, n), np.clip(idx + h + 1, 0, n)
    gs = (c[hi] - c[lo]) / np.maximum(hi - lo, 1)
    rel = np.exp(-1.0 / (0.05 * sr))
    cut = np.flatnonzero(gs < 1.0)
    reach = int(0.4 * sr)  # the release tail after the last limited sample of a stretch
    breaks = np.flatnonzero(np.diff(cut) > reach)
    r = gs.copy()
    for a, b in zip(np.r_[cut[0], cut[breaks + 1]], np.r_[cut[breaks], cut[-1]] + reach):
        prev = 1.0
        for i in range(max(0, int(a) - 1), min(n, int(b))):
            prev = min(gs[i], prev + (1.0 - prev) * (1.0 - rel))
            r[i] = prev
    return x * r, int((r < 0.999).sum()), float(-20 * np.log10(r.min()))


def fade(x: np.ndarray, sr: int, ms: float) -> np.ndarray:
    f = min(len(x) // 2, int(ms * 1e-3 * sr))
    if f > 1:
        ramp = 0.5 - 0.5 * np.cos(np.pi * np.arange(f) / f)
        x = x.copy()
        x[:f] *= ramp
        x[-f:] *= ramp[::-1]
    return x


def speech_db(x: np.ndarray, sr: int) -> float:
    """Level (dB, energy mean) of the speech frames: the 10 ms frames within 40 dB of the loudest one."""
    lvl, _ = block_db(x, sr // 100, sr // 100)
    ms = 10 ** (lvl / 10)
    return float(10 * np.log10(ms[lvl > lvl.max() - 40].mean()))


# ---------------------------------------------------------------- the chain
def master(x: np.ndarray, sr: int, opts: dict | None = None):
    """(mastered float32, stats) for a mono voice."""
    o = {**DEFAULTS, **(opts or {})}
    x = x.astype(np.float64)
    before = {"rms_db": round(speech_db(x, sr), 2), "peak_db": round(20 * np.log10(np.abs(x).max() + 1e-12), 2), "true_peak_db": round(true_peak_db(x), 2)}
    y = zero_phase(x, sr, lambda f: hp_response(f, o["hp"]) * bell_response(f, o["presence_hz"], o["presence_db"], o["presence_q"]))
    deess_gr = 0.0
    if o["deess"] > 0:
        y, deess_gr = deess(y, sr, o)
    y, comp = compress(y, sr, o)
    y *= 10 ** ((before["rms_db"] - speech_db(y, sr) + o["makeup_db"]) / 20)  # the raw voice's speech level (plus any makeup)
    y, limited, lim_gr = limit(y, sr, o["ceiling_dbtp"] - 0.25)  # 0.25 dB of margin: ffmpeg's true-peak reading is ~0.12 dB above this module's and qa_audio's
    y = fade(y, sr, o["fade_ms"])
    after = {"rms_db": round(speech_db(y, sr), 2), "peak_db": round(20 * np.log10(np.abs(y).max() + 1e-12), 2), "true_peak_db": round(true_peak_db(y), 2)}
    return y.astype(np.float32), {"before": before, "after": after, "compressor": comp, "deess_gr_db": round(-deess_gr, 1),
                                  "limiter_samples": limited, "limiter_gr_db": round(lim_gr, 2)}


def restore_episode(ep_dir: Path, log=print) -> bool:
    """voice.master turned off after a mastering: put the unmastered take back in audio/voiceover.wav/.mp3 (only while voiceover.wav is still our output)."""
    audio = ep_dir / "audio"
    wav, raw, meta, mp3 = audio / "voiceover.wav", audio / "voiceover.raw.wav", audio / "voiceover.master.json", audio / "voiceover.mp3"
    if not meta.exists():
        return False
    m = json.loads(meta.read_text(encoding="utf-8"))
    if raw.exists() and wav.exists() and sha1(wav) == m.get("out_sha1"):
        shutil.copyfile(raw, wav)
        encode_mp3(wav, mp3)
        raw.unlink()
        log("master_vo: voice.master is off, the unmastered take is back in audio/voiceover.wav/.mp3")
    meta.unlink()
    return True


def master_episode(ep_dir: Path, opts=True, force: bool = False, log=print):
    """Master audio/voiceover.wav of an episode in place (the original is kept as voiceover.raw.wav) and rewrite voiceover.mp3. Idempotent."""
    audio = ep_dir / "audio"
    wav, raw, meta, mp3 = audio / "voiceover.wav", audio / "voiceover.raw.wav", audio / "voiceover.master.json", audio / "voiceover.mp3"
    if not wav.exists():
        log("master_vo: no audio/voiceover.wav, nothing to master")
        return None
    o = {**DEFAULTS, **(opts if isinstance(opts, dict) else {})}
    cur = sha1(wav)
    m = json.loads(meta.read_text(encoding="utf-8")) if meta.exists() else None
    if m and m.get("out_sha1") == cur:  # voiceover.wav is our own output
        edited = raw.exists() and m.get("src_sha1") not in (None, sha1(raw))  # the raw take was trimmed or edited: master it again (M284)
        if m.get("opts") == o and not force and not edited:
            if not mp3.exists() or mp3.stat().st_mtime < wav.stat().st_mtime:
                encode_mp3(wav, mp3)
            log(f"master_vo: voiceover.wav is already mastered ({m['stats']['before']['rms_db']} -> {m['stats']['after']['rms_db']} dB speech level), nothing changed")
            return m["stats"]
        if not raw.exists():
            log("master_vo: cannot re-master, audio/voiceover.raw.wav is missing")
            return None
    else:
        shutil.copyfile(wav, raw)  # a fresh read from the TTS: keep it as the unmastered original
    x, sr = read_audio(raw)
    y, stats = master(x, sr, o)
    write_wav(wav, y, sr)
    encode_mp3(wav, mp3)
    meta.write_text(json.dumps({"opts": o, "src_sha1": sha1(raw), "out_sha1": sha1(wav), "stats": stats}, indent=1), encoding="utf-8")
    c = stats["compressor"]
    log(f"master_vo: {len(y) / sr:.2f}s, same length and timing; compressor {c['gr_mean_db']} dB mean / {c['gr_max_db']} dB max, de-ess {stats['deess_gr_db']} dB max, "
        f"limiter {stats['limiter_samples']} samples; true peak {stats['before']['true_peak_db']} -> {stats['after']['true_peak_db']} dBTP, speech level "
        f"{stats['before']['rms_db']} -> {stats['after']['rms_db']} dB")
    return stats


# ---------------------------------------------------------------- measuring (for --report)
def xcorr_lag(a: np.ndarray, b: np.ndarray) -> int:
    """Samples by which a lags b (0 = aligned), from the peak of their cross-correlation."""
    n = 1 << int(np.ceil(np.log2(len(a) + len(b))))
    c = np.fft.irfft(np.fft.rfft(a.astype(np.float64), n) * np.conj(np.fft.rfft(b.astype(np.float64), n)), n)
    k = int(np.argmax(c))
    return k if k < n // 2 else k - n


def windowed_lag(a: np.ndarray, b: np.ndarray, sr: int, win_s: float = 1.0) -> int:
    """Largest |lag| in samples between a and b over every window of win_s seconds that carries speech (0 = every word sits on the same sample)."""
    n, worst = int(win_s * sr), 0
    for i in range(0, len(a) - n + 1, n):
        seg = b[i: i + n]
        if np.sqrt((seg.astype(np.float64) ** 2).mean()) > 1e-3:
            worst = max(worst, abs(xcorr_lag(a[i: i + n], seg)))
    return worst


def tilt_db_per_octave(x: np.ndarray, sr: int) -> float:
    """Slope of the long-term average spectrum of the speech frames, fitted on 1/3-octave band levels from 200 Hz to 8 kHz, dB per octave."""
    n = 2048
    frames = np.lib.stride_tricks.sliding_window_view(x.astype(np.float64), n)[:: n // 2]
    lvl = 10 * np.log10((frames ** 2).mean(1) + 1e-12)
    frames = frames[lvl > lvl.max() - 40] * np.hanning(n)
    p = (np.abs(np.fft.rfft(frames, axis=1)) ** 2).mean(0)
    f = np.fft.rfftfreq(n, 1.0 / sr)
    centres = 200.0 * 2.0 ** (np.arange(0, 16) / 3.0)
    centres = centres[centres <= 8000.0 / 2 ** (1 / 6)]
    bands = [10 * np.log10(p[(f >= c / 2 ** (1 / 6)) & (f < c * 2 ** (1 / 6))].sum() + 1e-20) for c in centres]
    return float(np.polyfit(np.log2(centres), bands, 1)[0])


def sibilance_peak_db(x: np.ndarray, sr: int, lo: float = 5000.0, hi: float = 8000.0) -> float:
    """How loud the loudest sibilants are: the 99th percentile of the 3 ms power of the 5-8 kHz band, against the speech level of the whole signal, dB."""
    s = zero_phase(x, sr, lambda f: band_response(f, lo, hi))
    hop = max(1, sr // 2000)
    lvl, _ = block_db(s, hop, int(0.003 * sr))
    full, _ = block_db(x, hop, int(0.003 * sr))
    return float(np.percentile(lvl[full > full.max() - 45], 99) - speech_db(x, sr))


def measure(x: np.ndarray, sr: int) -> dict:
    """LUFS / LRA (BS.1770-4, via qa_audio.py: needs scipy), crest factor, true peak, spectral tilt, sibilant peak."""
    out = {"speech_rms_db": round(speech_db(x, sr), 2), "peak_db": round(20 * np.log10(np.abs(x).max() + 1e-12), 2), "true_peak_dbtp": round(true_peak_db(x), 2)}
    out["crest_db"] = round(out["peak_db"] - out["speech_rms_db"], 2)
    out["tilt_db_oct"] = round(tilt_db_per_octave(x, sr), 2)
    out["sibilant_peak_db"] = round(sibilance_peak_db(x, sr), 2)
    try:
        import qa_audio
        from scipy.signal import resample_poly

        x48 = resample_poly(x, 48000, sr) if sr != 48000 else x
        ld = qa_audio.loudness(x48[None, :].astype(np.float64))
        out["lufs"], out["lra"] = round(ld["lufs"], 2), round(ld["lra"], 2) if ld["lra"] is not None else None
    except Exception as e:  # noqa: BLE001
        out["lufs"] = out["lra"] = None
        out["note"] = f"no LUFS/LRA: {type(e).__name__}"
    return out


def main() -> int:
    import argparse

    ap = argparse.ArgumentParser(description="voice mastering (episode mode: EPISODE=<id>; file mode: in.wav out.wav)")
    ap.add_argument("files", nargs="*", help="in.wav out.wav")
    ap.add_argument("--force", action="store_true", help="episode mode: master again even if nothing changed")
    ap.add_argument("--opts", default="", help='JSON options, e.g. \'{"presence_db": 3}\'')
    ap.add_argument("--report", action="store_true", help="file mode: print the numbers before and after")
    ap.add_argument("--script", help="file mode with --report: script.json for the whisper match before and after")
    args = ap.parse_args()
    opts = json.loads(args.opts) if args.opts else None
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    if not args.files:
        from ep import EP, CONFIG

        v = (CONFIG.get("voice") or {}).get("master", True)
        master_episode(EP, opts or (v if isinstance(v, dict) else True), args.force)
        return 0
    src, dst = Path(args.files[0]), Path(args.files[1])
    x, sr = read_audio(src)
    y, stats = master(x, sr, opts)
    write_wav(dst, y, sr)
    print(json.dumps(stats))
    if args.report:
        b, a = measure(x, sr), measure(y, sr)
        lag = xcorr_lag(y[: sr * 30], x[: sr * 30])
        print(f"length {len(x)} -> {len(y)} samples, best lag {lag} samples, worst lag in any 1 s speech window {windowed_lag(y, x, sr)} samples")
        print(f"{'':<20}{'before':>10}{'after':>10}")
        for k in ("lufs", "lra", "speech_rms_db", "peak_db", "true_peak_dbtp", "crest_db", "tilt_db_oct", "sibilant_peak_db"):
            print(f"{k:<20}{str(b.get(k)):>10}{str(a.get(k)):>10}")
        if args.script:
            import qa_audio

            script = json.loads(Path(args.script).read_text(encoding="utf-8"))
            for name, p in (("before", src), ("after", dst)):
                sim, _, _, sims = qa_audio.whisper_check(p, script, 4, "base.en")
                print(f"whisper match {name}: {sim:.4f}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
