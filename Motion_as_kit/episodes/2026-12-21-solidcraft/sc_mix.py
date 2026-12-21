"""The SolidCraft video's mixer: a copy of analysis/sfx_mix.py (the kit file stays untouched) with the round-1 sound-critic fixes.

    EPISODE=2026-12-21-solidcraft python episodes/2026-12-21-solidcraft/sc_mix.py [--dry]
Writes out/mix.wav (48 kHz stereo, -14 LUFS), out/mix_raw.wav, out/sfx_cues.json and out/stems/{voice,sfx,music}.wav like sfx_mix.py.

What differs from sfx_mix.py
  1. DUCKING IS A PHRASE GATE, not a syllable follower: the voice's envelope opens a gate 60 ms before the first word, holds 150 ms, attacks in 30 ms and releases in 450 ms, so the music
     (episode.json music.duck dB) and the effects (SFX_DUCK dB) dip once per phrase instead of breathing 6 dB per second.
  2. HERO CUES (cue(..., hero=True): the six impacts) are not ducked at all; every other cue is.
  3. A LOOK-AHEAD LIMITER (linked stereo, 4 ms look-ahead, 120 ms release) takes the peaks down to where loudnorm can apply ONE linear gain: without it the mix had a 18 dB peak-to-loudness
     ratio and ffmpeg's loudnorm silently fell back to its dynamic mode, squashing the loudest words together with the hits. The same gain curve is applied to the three stems.
  4. The music gets a 30 Hz high-pass (nothing under it is audible on any speaker, it only costs headroom).
"""
import argparse, json, os, re, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.ndimage import minimum_filter1d, uniform_filter1d
from scipy.signal import butter, sosfilt

KIT = Path.home() / "hermes-run" / "Hermes" / "Motion_as_kit"
sys.path.insert(0, str(KIT / "analysis"))
from ep import EP, CONFIG  # noqa: E402
import sfx_sparse  # noqa: E402  (RUNBOOK section 18: the sparse sound profile, applied after the cue sheet ran, as analysis/sfx_mix.py does)
SFX = KIT / "audio" / "sfx"
SR = 48000
DUR = json.loads((EP / "data" / "audio.json").read_text(encoding="utf-8"))["duration"]
HERO_OK = True  # the cue sheet passes hero=True only when it finds this name (the stock sfx_mix.py would reject the keyword)
SFX_DUCK = 4.0  # dB the non-hero effects dip while the voice speaks
TP_MARGIN = 1.7  # the limiter leaves the true peak this far below 0 dBTP after the final gain (loudnorm's own target is -1.5; the AAC encode adds about 0.2 dB)

# ------------------------------------------------------------------ the script
LY = json.loads((EP / "data" / "lyrics.json").read_text(encoding="utf-8"))["lines"]
fold = lambda s: s.lower().replace("’", "'").replace("“", '"').replace("”", '"')
norm = lambda s: re.sub(r"[^a-z0-9()]", "", fold(s))


def line(q, nth=0):
    ls = [l for l in LY if fold(q) in fold(l["text"])]
    return ls[nth]


def W(lq, wq, nth=0):
    ws = [w for w in line(lq)["words"] if norm(w["w"]) == norm(wq)]
    return ws[nth]


def parts(w):
    return w.get("syl") or [[w["start"], w["end"]]]


def cut(q):
    l = line(q)
    i = LY.index(l)
    gap = l["start"] - LY[i - 1]["end"] if i else 1
    return l["start"] - min(0.18, max(0.04, gap * 0.45))


# ------------------------------------------------------------------ the library
MODE = {
    "whoosh_fast": "peak", "whoosh_soft": "peak", "reverse_suck": "end", "riser": "end",
    "spark_sizzle": "raw", "projector_run": "raw", "tape_rewind": "raw", "tape_ff": "raw", "scan_sweep": "raw", "spark_zip": "raw",
    "falling_pieces": "onset", "paper_slide": "onset",
}
try:
    for _k, _v in json.load(open(KIT / "analysis" / "sfx_catalog.json"))["sounds"].items():
        if _v.get("mode") in ("onset", "peak", "end", "raw") and _k not in MODE:
            MODE[_k] = _v["mode"]
except Exception:
    pass
_cache = {}


def decode(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def takes(name):
    if name == "tape_ff":  # the rewind, played backwards: a fast-forward
        return [t[::-1].copy() for t in takes("tape_rewind")]
    if name not in _cache:
        fs = sorted(SFX.glob(f"{name}_*.mp3"))
        if not fs:
            raise FileNotFoundError(f"no takes for {name}")
        out = []
        for f in fs:
            x = decode(f)
            x = x - x.mean()
            pk = np.abs(x).max() + 1e-9
            x = x / pk * 10 ** (-1 / 20)  # peak -1 dBFS
            out.append(x)
        _cache[name] = out
    return _cache[name]


def onset(x):
    """Start of the main transient: the first sample above half the peak, less 8 ms of attack."""
    a = np.abs(x)
    idx = np.where(a > 0.5 * a.max())[0]
    return max(0, int(idx[0]) - int(0.008 * SR)) if len(idx) else 0


def peak_at(x):
    env = np.convolve(np.abs(x), np.ones(int(0.02 * SR)) / (0.02 * SR), mode="same")
    return int(np.argmax(env))


def resample(x, rate):
    if abs(rate - 1) < 1e-4:
        return x
    n = int(len(x) / rate)
    return np.interp(np.arange(n) * rate, np.arange(len(x)), x).astype(np.float32)


# ------------------------------------------------------------------ cues
CUES = []
_n = {}


def cue(t, name, db, pan=0.0, rate=1.0, take=None, length=None, fade=0.03, mode=None, hero=False):
    """Place `name` at time t (seconds). take: 1-based take index (default: alternate). hero: not ducked under the voice."""
    k = _n.get(name, 0)
    _n[name] = k + 1
    CUES.append(dict(t=float(t), name=name, db=float(db), pan=float(pan), rate=float(rate), take=take if take else None, k=k, length=length, fade=fade,
                     mode=mode or MODE.get(name, "onset"), hero=bool(hero)))


def bed(name, t0, t1, db, pan=0.0, rate=1.0, fin=0.06, fout=0.12):
    CUES.append(dict(t=float(t0), name=name, db=float(db), pan=float(pan), rate=float(rate), take=1, k=0, length=float(t1 - t0), fade=fout, fin=fin, mode="bed", hero=False))


def jitter(i, a=0.05):
    """Deterministic ±a pitch jitter for repeated sounds."""
    return 1.0 + a * (((i * 7919) % 101) / 50.0 - 1.0)


def typing(name, t0, t1, db, pan=0.0, step=0.075, start=0):
    t, i = t0, start
    while t < t1 - 0.01:
        cue(t, name, db + (((i * 37) % 7) - 3) * 0.6, pan=pan, rate=jitter(i))
        t += step * (0.8 + 0.4 * (((i * 53) % 11) / 10.0))
        i += 1
    return i


def type_words(name, words, db, pan=0.0, frac=0.75, per=2.6):
    i = 0
    for w in words:
        n = max(1, round(len(w["w"]) / per))
        d = max(0.08, (w["end"] - w["start"]) * frac)
        for j in range(n):
            cue(w["start"] + d * j / n, name, db + (((i * 37) % 7) - 3) * 0.5, pan=pan, rate=jitter(i))
            i += 1


_cues = EP / "sfx_cues.py"
exec(compile(_cues.read_text(encoding="utf-8"), str(_cues), "exec"))

# ------------------------------------------------------------------ the sparse profile (RUNBOOK section 18), exactly as analysis/sfx_mix.py applies it
DENSE = os.environ.get("SFX_PROFILE", "sparse").strip().lower() == "dense"   # tests and diffs only, never for an upload
KIND = sfx_sparse.kind_of(EP.name)
AUD = json.loads((EP / "data" / "audio.json").read_text(encoding="utf-8"))
SPARSE_REPORT = None
if not DENSE:
    _kept, SPARSE_REPORT = sfx_sparse.sparsify(CUES, DUR, KIND, beats=AUD.get("beats"), signature=globals().get("SIGNATURE"))
    CUES[:] = _kept
    _kk = {}
    for _c in CUES:  # the take alternation counts the cues that are left, so a sound's takes still alternate
        _c["k"] = _kk.get(_c["name"], 0)
        _kk[_c["name"]] = _c["k"] + 1


# ------------------------------------------------------------------ the mix
def dry_run():
    counts, outside = {}, []
    for c in CUES:
        counts[c["name"]] = counts.get(c["name"], 0) + 1
        if not -0.05 <= c["t"] <= DUR + 0.05:
            outside.append(c)
    missing = [k for k in counts if not list(SFX.glob(f"{'tape_rewind' if k == 'tape_ff' else k}_*.mp3"))]
    secs = {}
    for c in CUES:
        secs[int(c["t"])] = secs.get(int(c["t"]), 0) + 1
    print(f"{EP.name}: {len(CUES)} cues ({sum(c['hero'] for c in CUES)} hero) over {DUR:.2f}s, {len(counts)} sounds")
    print("  " + ", ".join(f"{k} {v}" for k, v in sorted(counts.items(), key=lambda kv: -kv[1])))
    if secs:
        busy = max(secs, key=secs.get)
        print(f"  busiest second: {busy}s with {secs[busy]} cues")
    if outside:
        print(f"  {len(outside)} cues outside 0..{DUR:.2f}s: " + ", ".join(f"{c['name']}@{c['t']:.2f}" for c in outside[:8]))
    if missing:
        print("  NOT IN THE LIBRARY (audio/sfx/<name>_N.mp3): " + ", ".join(missing))
    return 1 if missing else 0


def wav16(path, x):
    import wave
    pcm = (np.clip(x.T, -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as f:
        f.setnchannels(x.shape[0]); f.setsampwidth(2); f.setframerate(SR); f.writeframes(np.ascontiguousarray(pcm).tobytes())


def phrase_gate(vo, thr=0.07, lead=0.06, hold=0.15, att=0.03, rel=0.45):
    """0..1 per sample: 1 while the voice is speaking, opening `lead` s before it, closing `hold` s after it, with the attack / release times given."""
    n = len(vo)
    hop = int(0.005 * SR)
    env = np.sqrt(np.convolve(vo.astype(np.float64) ** 2, np.ones(hop * 4) / (hop * 4), mode="same"))
    env /= np.percentile(env, 99) + 1e-9
    nb = n // hop + 1
    pad = np.zeros(nb * hop); pad[:n] = env
    act = (pad.reshape(nb, hop).max(axis=1) > thr).astype(float)
    H = int(round(hold / 0.005))
    act = (np.convolve(act, np.ones(H + 1))[:nb] > 0).astype(float)  # hold: the gate stays open `hold` s after the speech
    L = int(round(lead / 0.005))
    act = np.concatenate([act[L:], np.zeros(L)])  # lead: open ahead of the speech (the voice is known in advance)
    a_att, a_rel = np.exp(-0.005 / att), np.exp(-0.005 / rel)
    out = np.zeros(nb); s = 0.0
    for i in range(nb):
        x = act[i]
        c = a_att if x > s else a_rel
        s = c * s + (1 - c) * x
        out[i] = s
    return np.interp(np.arange(n), (np.arange(nb) + 0.5) * hop, out)


def lookahead_limit(x, ceil_db, la_ms=4.0, rel_ms=120.0):
    """Linked-stereo look-ahead peak limiter on x (2, n): the gain is already down la_ms before a peak over the ceiling and recovers with a rel_ms time constant. Returns (y, gain)."""
    n = x.shape[1]
    ceil = 10 ** (ceil_db / 20)
    pk = np.max(np.abs(x), axis=0).astype(np.float64)
    need = np.minimum(1.0, ceil / np.maximum(pk, 1e-9))
    if need.min() >= 1.0:
        return x, np.ones(n)
    la = max(1, int(la_ms / 1000 * SR))
    g = minimum_filter1d(need, size=2 * la + 1, mode="nearest")
    g = uniform_filter1d(g, size=la + 1, mode="nearest")
    r = 1.0 - np.minimum(g, need)
    rel = np.exp(-1.0 / (rel_ms / 1000 * SR))
    R = np.empty(n); carry = 0.0; CH = 100_000
    for s in range(0, n, CH):  # R[i] = max(r[i], R[i-1] * rel), exactly, a chunk at a time (rel ** -k stays finite)
        seg = r[s:s + CH]; k = np.arange(len(seg))
        Rs = np.maximum(np.maximum.accumulate(seg * rel ** (-k.astype(np.float64))) * rel ** k, carry * rel ** (k + 1))
        R[s:s + len(seg)] = Rs; carry = Rs[-1]
    gain = 1.0 - R
    return (x * gain[None, :]).astype(np.float32), gain


def measure(path):
    meas = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(path), "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"], capture_output=True, text=True).stderr
    return json.loads(meas[meas.rindex("{"): meas.rindex("}") + 1])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry", action="store_true")
    args = ap.parse_args()
    if args.dry:
        return dry_run()
    n = int(DUR * SR)
    bus = np.zeros((2, n), np.float32)
    bed_bus = np.zeros((2, n), np.float32)
    hero = np.zeros((2, n), np.float32)
    report = []
    for c in CUES:
        tk = takes(c["name"])
        x = tk[(c["take"] - 1) % len(tk)] if c["take"] else tk[c["k"] % len(tk)]
        x = resample(x, c["rate"])
        mode = c["mode"]
        if mode == "onset":
            x = x[onset(x):]
            start = c["t"]
        elif mode == "peak":
            start = c["t"] - peak_at(x) / SR
        elif mode == "end":
            start = c["t"] - len(x) / SR
        else:
            start = c["t"]
        if mode == "bed":
            L = int(c["length"] * SR)
            reps = int(np.ceil(L / len(x))) + 1
            x = np.tile(x, reps)[:L].copy()
            fi = int(c.get("fin", 0.06) * SR)
            if fi:
                x[:fi] *= np.linspace(0, 1, fi)
        if c.get("length") and mode != "bed":
            x = x[: int(c["length"] * SR)].copy()
        fo = min(len(x), int(c["fade"] * SR))
        if fo > 1:
            x[-fo:] *= np.linspace(1, 0, fo)
        gl = 10 ** (c["db"] / 20)
        a = (c["pan"] + 1) * np.pi / 4
        i0 = int(round(start * SR))
        j0 = max(0, -i0)
        i0 = max(0, i0)
        seg = x[j0:]
        m = min(len(seg), n - i0)
        if m <= 0:
            continue
        tgt = hero if c["hero"] else (bed_bus if mode == "bed" else bus)
        tgt[0, i0:i0 + m] += seg[:m] * gl * np.cos(a)
        tgt[1, i0:i0 + m] += seg[:m] * gl * np.sin(a)
        report.append({**{k: c[k] for k in ("t", "name", "db", "pan", "rate", "mode", "hero")}, "start": round(start, 3)})
    vo = decode(EP / "audio" / "voiceover.mp3")[:n]
    vo = np.pad(vo, (0, n - len(vo)))
    gate = phrase_gate(vo)
    sfx_duck = 10 ** (-SFX_DUCK * gate / 20)
    # S5 (RUNBOOK section 18): where the voice speaks the effects sit >= 12 dB under it (median) and >= 6 dB at the 10th percentile, measured on the hits only (no beds).
    # A louder mix is trimmed as a whole, never raised.
    level = {"median_min_db": sfx_sparse.VOICE_OVER_SFX_MEDIAN_DB, "p10_min_db": sfx_sparse.VOICE_OVER_SFX_P10_DB, "trim_db": 0.0}
    m_before = sfx_sparse.voice_over_sfx(vo[None, :], bus * sfx_duck[None, :] + hero, SR)
    level["voice_over_sfx_before"] = m_before
    if not DENSE:
        need = min(sfx_sparse.trim_needed_db(m_before), 12.0)
        if need > 0:
            bus *= 10 ** (-need / 20)
            hero *= 10 ** (-need / 20)
            level["trim_db"] = round(-need, 2)
            print(f"effects trimmed by {need:.1f} dB: voice over effects was {m_before['median']:.1f} dB (median) / {m_before['p10']:.1f} dB (10th percentile)")
        level["voice_over_sfx_after"] = sfx_sparse.voice_over_sfx(vo[None, :], bus * sfx_duck[None, :] + hero, SR)
    hits_stem = bus * sfx_duck[None, :] + hero
    sfx_stem = hits_stem + bed_bus * sfx_duck[None, :]
    mix = sfx_stem + vo[None, :]
    mus = CONFIG.get("music")
    music_stem = None
    if mus and mus.get("file"):
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(EP / "audio" / mus["file"]), "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
        m = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).T.copy()[:, :n]
        m = np.pad(m, ((0, 0), (0, n - m.shape[1])))
        m = sosfilt(butter(2, 30, "hp", fs=SR, output="sos"), m, axis=1).astype(np.float32)
        vo_db = 20 * np.log10(np.sqrt((vo[np.abs(vo) > 1e-4] ** 2).mean()) + 1e-9)
        m_db = 20 * np.log10(np.sqrt((m ** 2).mean()) + 1e-9)
        g = 10 ** ((vo_db + mus.get("db", -17) - m_db) / 20)
        fi, fo = int(mus.get("fade_in", 0.6) * SR), int(mus.get("fade_out", 1.8) * SR)
        ramp = np.ones(n, np.float32); ramp[:fi] = np.linspace(0, 1, fi); ramp[n - fo:] = np.linspace(1, 0, fo)
        mduck = 10 ** (-mus.get("duck", 8) * gate / 20)
        music_stem = m * (g * ramp * mduck)[None, :]
        mix = mix + music_stem
        print(f"music {mus['file']}: {m_db:.1f} dB RMS, gain {20 * np.log10(g):.1f} dB, ducked {mus.get('duck', 8)} dB under the voice (phrase gate)")
    # limiter: lower the ceiling until the TRUE peak (loudnorm's own measurement) plus the one linear gain that reaches -14 LUFS stays under -(TP_MARGIN) dBTP
    stems_dir = EP / "out" / "stems"; stems_dir.mkdir(exist_ok=True)
    out = EP / "out" / "mix_raw.wav"
    ceil_db = 20 * np.log10(np.abs(mix).max() + 1e-9); mixL = mix; gain = np.ones(n)
    for it in range(6):
        wav16(out, mixL)
        j = measure(out)
        lufs, tp = float(j["input_i"]), float(j["input_tp"])
        excess = tp + (-14.0 - lufs) + TP_MARGIN  # dB the true peak would sit above -TP_MARGIN dBTP after the linear gain
        print(f"  limiter pass {it}: {lufs:.2f} LUFS, true peak {tp:.2f} dBTP, after the gain {tp + (-14.0 - lufs):.2f} dBTP (excess {excess:+.2f} dB)")
        if excess <= 0.0:
            break
        ceil_db -= excess + 0.1
        mixL, gain = lookahead_limit(mix, ceil_db)
    for name, x in (("voice", vo[None, :] * gain[None, :]), ("sfx", sfx_stem * gain[None, :]), ("sfx_hits", hits_stem * gain[None, :]), ("music", None if music_stem is None else music_stem * gain[None, :])):
        if x is not None:
            wav16(stems_dir / f"{name}.wav", x)
        else:
            (stems_dir / f"{name}.wav").unlink(missing_ok=True)
    (EP / "out" / "sfx_cues.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
    sound_report = {**(SPARSE_REPORT or {"profile": "dense"}), "episode": EP.name, "level": level}
    (EP / "out" / "sound_report.json").write_text(json.dumps(sound_report, indent=1), encoding="utf-8")
    sfx_rms = float(np.sqrt((sfx_stem ** 2).mean())); vo_rms = float(np.sqrt((vo ** 2).mean()))
    red = -20 * np.log10(np.maximum(gain, 1e-6))
    print(f"{len(report)} cues ({sum(r['hero'] for r in report)} hero); SFX bus {20 * np.log10(sfx_rms + 1e-9):.1f} dB RMS vs voice {20 * np.log10(vo_rms + 1e-9):.1f} dB RMS; "
          f"limiter ceiling {ceil_db if ceil_db is not None else 'untouched'} dBFS, max gain reduction {red.max():.2f} dB, {100 * float((red > 0.1).mean()):.1f} % of the samples above 0.1 dB")
    j = measure(out)
    af = (f"loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}:"
          f"measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true:print_format=json")
    r = subprocess.run(["ffmpeg", "-hide_banner", "-y", "-i", str(out), "-af", af, "-ar", str(SR), str(EP / "out" / "mix.wav")], capture_output=True, text=True)
    if r.returncode:
        print(r.stderr[-1500:]); return 1
    j2 = json.loads(r.stderr[r.stderr.rindex("{"): r.stderr.rindex("}") + 1])
    print(f"input {j['input_i']} LUFS / {j['input_tp']} dBTP -> output {j2['output_i']} LUFS / {j2['output_tp']} dBTP, loudnorm mode: {j2['normalization_type']}; wrote out/mix.wav")
    return 0


if __name__ == "__main__":
    sys.exit(main())
