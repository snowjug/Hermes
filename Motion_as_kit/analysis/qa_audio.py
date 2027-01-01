"""The audio gate for a finished piece: PASS or FAIL per check, a non-zero exit on any failure, and a one-line JSON summary last.

    python analysis/qa_audio.py out/final.mp4 [--script script.json] [--episode <id>] [--video picture.mp4] [--stems out/stems] [--no-whisper]

Checks (limits are options):
  loudness     integrated loudness within -14 LUFS +/- 0.7 (ITU-R BS.1770-4 with the -70 LUFS / -10 LU gates, measured here and cross-checked
               against ffmpeg's ebur128, whose numbers are printed beside it)
  true peak    <= -1.0 dBTP (4x oversampled)
  clipping     no run longer than 3 samples at >= 0.999 of full scale
  silence      no stretch below -50 dBFS longer than 1.5 s inside the programme (the first 0.3 s and the last 1.0 s are left out)
  voice>music  RUNBOOK section 18, S9-S10: while the voice speaks the music stem is about 15 dB under the voice stem (median 13-18, at least 8 dB at the 10th
               percentile, at most 20 dB over the first 8 s of speech), in pauses about 9 dB (7-12) under the voice's typical level (analysis/music_policy.py); needs the
               stems sfx_mix.py writes to out/stems for a mix with a music bed (or --stems DIR), else SKIP
  end card     the mix from 0.5 s after the last spoken word to 0.8 s before the end is at most 18 dB under the voice's typical level (a bed that collapsed there
               passed the pause check, which leaves the last seconds out: MISTAKES M124); needs the stems and a music bed, and 0.6 s of end card, else SKIP
  voice>sfx    RUNBOOK section 18, S5: in the stretches where the voice speaks AND an effect is audible, the effect stem (out/stems/sfx_hits.wav, else the older
               sfx.wav with its beds) is at least 12 dB (median) and 6 dB (10th percentile) under the voice; needs the stems, else SKIP
  sfx_density  RUNBOOK section 18, S1-S3, measured on out/sfx_cues.json (the cues of the mix) with analysis/sfx_sparse.py: hits per minute (video <= 30, <= 45 in any 90 s;
               Short <= 40, <= 20 in any 30 s), sustained textures <= 6 a minute, micro sounds <= 25 % and never 3 within 1.5 s, bursts, one sound at most 6 a minute except the
               signature in out/sound_report.json; needs the episode (the path in episodes/<id>/out/ or --episode), a missing out/sfx_cues.json is a FAIL there
  sfx_audible  RUNBOOK section 18, S8: every hit is heard: sfx_mix.py measured the peak of each hit as it is rendered (out/sound_report.json, `audibility`); a hit below -55 dBFS is silent
               (a length= cut before the energy of a riser, a sound far too low) and FAILS; hits below -45 dBFS are only listed. SKIP for a mix without the measurement
  duration     the audio is as long as the video (within 0.1 s) when the file has a video stream or --video is given, else SKIP
  whisper      faster-whisper base.en on the FINAL mix, compared with the script's spoken text: letters-only similarity >= 0.95 after
               tts_kokoro.py's fix-ups (misheard names, digits spelled out; script.json "spoken" and "fix" are honoured); the mismatches are printed
The script and the stems are found from the path when it lies in episodes/<id>/out/, or from --episode. Runs in well under a minute for
a 110 s piece (niced: `nice -n 10`). Exit 0 = all run checks passed, 1 = a check failed, 2 = the file could not be read.
"""
import argparse, difflib, json, math, re, shutil, subprocess, sys, time
from pathlib import Path

import numpy as np
from scipy.signal import lfilter, resample_poly

sys.path.insert(0, str(Path(__file__).resolve().parent))
import sfx_sparse  # noqa: E402  (RUNBOOK section 18: the sfx_density and voice>sfx checks)
import music_policy  # noqa: E402  (RUNBOOK section 18: the voice>music check)
ROOT = Path(__file__).resolve().parent.parent
SR = 48000
LICENSED_SINCE = "2027-01-02"  # FEEDBACK-1JAN: the music of new episodes is a composed CC0 / CC BY track
CC_LICENCE = re.compile(r"creativecommons\.org/(licenses/by/|publicdomain/zero/)|^CC0\b|^CC[ -]BY\b")
# BS.1770-4 K-weighting at 48 kHz: a high-shelf (head) then a high-pass (RLB)
K1 = ([1.53512485958697, -2.69169618940638, 1.19839281085285], [1.0, -1.69065929318241, 0.73248077421585])
K2 = ([1.0, -2.0, 1.0], [1.0, -1.99004745483398, 0.99007225036621])


# ---------------------------------------------------------------- reading the file
def probe(path: Path) -> dict:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,sample_rate,channels,duration,nb_frames,r_frame_rate:format=duration",
                          "-of", "json", str(path)], capture_output=True, text=True)
    if out.returncode:
        print(f"qa_audio: cannot read {path}: {out.stderr.strip()[:200]}", file=sys.stderr)
        raise SystemExit(2)
    return json.loads(out.stdout)


def decode(path: Path, ch: int, sr: int = SR) -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-vn", "-ac", str(ch), "-ar", str(sr), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, ch).T.copy()  # (channels, samples)


def end_card_db(voice: np.ndarray, mix: np.ndarray, sr: int = SR):
    """(how many dB the mix sits under the voice's typical level between 0.5 s after the last word and 0.8 s before the end, that stretch's length), or None without 0.6 s of it"""
    V = music_policy.window_db(voice, sr)
    speak = music_policy.speaking(V)
    if speak.sum() < 5:
        return None
    a = int(np.nonzero(speak)[0][-1] * (sr // 10) + 0.4 * sr) + sr // 2
    b = mix.shape[-1] - int(0.8 * sr)
    if b - a < int(0.6 * sr):
        return None
    return float(np.median(V[speak]) - np.median(music_policy.window_db(mix[..., a:b], sr))), (b - a) / sr


# ---------------------------------------------------------------- BS.1770 / EBU R128
def k_weight(x: np.ndarray) -> np.ndarray:
    return lfilter(*K2, lfilter(*K1, x.astype(np.float64), axis=-1), axis=-1)


def loudness(x: np.ndarray) -> dict:
    """Integrated loudness (LUFS), loudness range (LU), loudest momentary / short-term value of x (channels, samples) at 48 kHz."""
    hop = SR // 10
    z = k_weight(x)
    nh = z.shape[1] // hop
    if nh < 4:
        return {"lufs": None, "lra": None, "momentary_max": None, "short_max": None}
    e = (z[:, : nh * hop] ** 2).reshape(z.shape[0], nh, hop).sum(axis=(0, 2))  # energy per 100 ms, channels summed (all weights 1)
    cs = np.concatenate([[0.0], np.cumsum(e)])
    blk = (cs[4:] - cs[:-4]) / (4 * hop)  # 400 ms blocks, 75% overlap
    lk = -0.691 + 10 * np.log10(blk + 1e-20)
    live = lk > -70.0
    if not live.any():
        return {"lufs": None, "lra": None, "momentary_max": float(lk.max()), "short_max": None}
    rel = -0.691 + 10 * math.log10(blk[live].mean()) - 10.0
    lufs = -0.691 + 10 * math.log10(blk[live & (lk > rel)].mean())
    lra, short_max = None, None
    if nh >= 30:
        ls = -0.691 + 10 * np.log10((cs[30:] - cs[:-30]) / (30 * hop) + 1e-20)  # 3 s short-term values every 100 ms
        short_max = float(ls.max())
        a = ls[ls > -70.0]
        if len(a):
            a = a[a > -0.691 + 10 * math.log10(np.mean(10 ** ((a + 0.691) / 10))) - 20.0]  # EBU Tech 3342: relative gate 20 LU down
            lra = float(np.percentile(a, 95) - np.percentile(a, 10))
    return {"lufs": float(lufs), "lra": lra, "momentary_max": float(lk.max()), "short_max": short_max}


def true_peak_db(x: np.ndarray) -> float:
    """Peak of the 4x oversampled signal (dBTP), a channel at a time in chunks."""
    pk, step, pad = 0.0, 1 << 19, 128
    for ch in x:
        for i in range(0, len(ch), step):
            seg = ch[max(0, i - pad): i + step + pad].astype(np.float64)
            up = resample_poly(seg, 4, 1)
            a, b = (i - max(0, i - pad)) * 4, (i - max(0, i - pad) + min(step, len(ch) - i)) * 4
            pk = max(pk, float(np.abs(up[a:b]).max()))
    return 20 * math.log10(pk + 1e-12)


def ffmpeg_ebur128(path: Path):
    """ffmpeg's own numbers (I, LRA, true peak) for comparison, at full precision through the filter's metadata, or None."""
    if not shutil.which("ffmpeg"):
        return None
    out = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-vn", "-af", "ebur128=metadata=1:peak=true,ametadata=mode=print:file=-", "-f", "null", "-"],
                         capture_output=True, text=True).stdout
    last = lambda key: (lambda m: float(m[-1]) if m else None)(re.findall(rf"lavfi\.r128\.{key}=(-?[\d.]+)\s", out))
    tp = last("true_peak")
    return {"lufs": last("I"), "lra": last("LRA"), "true_peak": 20 * math.log10(tp) if tp else None}


# ---------------------------------------------------------------- the other signal checks
def clip_runs(x: np.ndarray, level: float = 0.999, longer_than: int = 3):
    """[(channel, start second, length)] of runs of more than `longer_than` samples at or above `level` of full scale."""
    runs = []
    for c, ch in enumerate(x):
        m = np.concatenate([[False], np.abs(ch) >= level, [False]]).astype(np.int8)
        d = np.diff(m)
        for s, e in zip(np.flatnonzero(d == 1), np.flatnonzero(d == -1)):
            if e - s > longer_than:
                runs.append((c, s / SR, int(e - s)))
    return runs


def longest_silence(x: np.ndarray, floor_db: float, head: float = 0.3, tail: float = 1.0):
    """(seconds, start) of the longest stretch below floor_db (50 ms RMS frames every 25 ms) inside [head, duration - tail]."""
    win, hop = int(0.05 * SR), int(0.025 * SR)
    p = (x.astype(np.float64) ** 2).mean(axis=0)
    cs = np.concatenate([[0.0], np.cumsum(p)])
    starts = np.arange(0, len(p) - win + 1, hop)
    db = 10 * np.log10((cs[starts + win] - cs[starts]) / win + 1e-20)
    quiet = db < floor_db
    lo, hi = head, len(p) / SR - tail
    best, at, run0 = 0.0, 0.0, None
    for i, q in enumerate(np.append(quiet, False)):
        if q and run0 is None:
            run0 = i
        elif not q and run0 is not None:
            a, b = max(starts[run0] / SR, lo), min((starts[i - 1] + win) / SR, hi)
            if b - a > best:
                best, at = b - a, a
            run0 = None
    return best, at


def voice_margin(voice: np.ndarray, music: np.ndarray):
    """(median, 10th percentile, windows) of voice dB minus music dB over the 400 ms windows (every 100 ms) in which the voice speaks."""
    hop, n = SR // 10, min(voice.shape[1], music.shape[1]) // (SR // 10)
    pv = (voice[:, : n * hop].astype(np.float64) ** 2).mean(axis=0).reshape(n, hop).mean(axis=1)
    pm = (music[:, : n * hop].astype(np.float64) ** 2).mean(axis=0).reshape(n, hop).mean(axis=1)
    cv, cm = np.concatenate([[0.0], np.cumsum(pv)]), np.concatenate([[0.0], np.cumsum(pm)])
    v, m = (cv[4:] - cv[:-4]) / 4, (cm[4:] - cm[:-4]) / 4
    speaking = 10 * np.log10(v + 1e-20) > -45.0
    if speaking.sum() < 5:
        return None
    d = 10 * np.log10(v[speaking] + 1e-20) - 10 * np.log10(m[speaking] + 1e-20)
    return float(np.median(d)), float(np.percentile(d, 10)), int(speaking.sum())


# ---------------------------------------------------------------- the script and whisper
def script_texts(script: dict):
    """The spoken text of a script two ways: the `say` sentences, and the displayed lines with the `spoken` map applied. And `fix` pairs."""
    lines = script["lines"]
    say = " ".join(s for l in lines for s in (l.get("say") or [l["text"]]))
    spoken = script.get("spoken", {})
    shown = " ".join(" ".join(" ".join(spoken[w]) if w in spoken else w for w in l["text"].split(" ")) for l in lines)
    extra = tuple((str(k).lower(), str(v).lower()) for k, v in script.get("fix", {}).items())
    return say, shown, extra


def word_diff(ref: list, heard: list, limit: int = 30) -> list:
    out = []
    short = lambda ws: (lambda s: (s[:60] + "...") if len(s) > 63 else s or "-")(" ".join(ws))
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(a=ref, b=heard, autojunk=False).get_opcodes():
        if tag == "equal" or "".join(ref[i1:i2]) == "".join(heard[j1:j2]):
            continue
        out.append(f"  {tag:<7} script: {short(ref[i1:i2]):<30} heard: {short(heard[j1:j2]):<30} (after '{' '.join(ref[max(0, i1 - 3):i1])}')")
    return out[:limit] + ([f"  ... {len(out) - limit} more"] if len(out) > limit else [])


def whisper_check(path: Path, script: dict, threads: int, model: str):
    import tts_kokoro as T

    a16 = decode(path, 1, 16000)[0]
    from faster_whisper import WhisperModel

    wm = WhisperModel(model, device="cpu", compute_type="int8", cpu_threads=threads)
    segs, _ = wm.transcribe(a16, language="en", beam_size=1, condition_on_previous_text=False)
    heard = " ".join(s.text for s in segs).strip()
    say, shown, extra = script_texts(script)
    sims = [difflib.SequenceMatcher(a=T.letters(ref, extra), b=T.letters(heard, extra), autojunk=False).ratio() for ref in (say, shown)]
    ref = (say, shown)[int(sims[1] > sims[0])]  # the reading of the script that fits best (what was said, or the displayed text through the `spoken` map)
    return max(sims), word_diff(T.norm_text(ref, extra).split(), T.norm_text(heard, extra).split()), heard, sims


# ---------------------------------------------------------------- main
def main() -> int:
    ap = argparse.ArgumentParser(description="audio gate for a finished piece")
    ap.add_argument("file", help="final.mp4 or a mix wav")
    ap.add_argument("--script", help="script.json (default: the episode's)")
    ap.add_argument("--episode", help="episode id under episodes/ (default: taken from the path)")
    ap.add_argument("--video", help="picture file whose duration the audio must match (when `file` is audio only)")
    ap.add_argument("--stems", help="folder with voice.wav and music.wav (default: the episode's out/stems)")
    ap.add_argument("--no-whisper", action="store_true", help="skip the speech round trip")
    ap.add_argument("--lufs", type=float, default=-14.0)
    ap.add_argument("--lufs-tol", type=float, default=0.7)
    ap.add_argument("--tp", type=float, default=-1.0, help="true-peak ceiling in dBTP")
    ap.add_argument("--silence-db", type=float, default=-50.0)
    ap.add_argument("--max-silence", type=float, default=1.5)
    ap.add_argument("--min-similarity", type=float, default=0.95)
    ap.add_argument("--threads", type=int, default=4)
    ap.add_argument("--whisper-model", default="base.en")
    args = ap.parse_args()
    t_start = time.time()
    path = Path(args.file).expanduser().resolve()
    info = probe(path)
    streams = info.get("streams", [])
    audio = next((s for s in streams if s["codec_type"] == "audio"), None)
    video = next((s for s in streams if s["codec_type"] == "video"), None)
    if not audio:
        print(f"FAIL  audio        {path.name} has no audio stream")
        print(json.dumps({"pass": False, "error": "no audio stream"}))
        return 2
    ch = min(2, int(audio.get("channels", 2)))
    x = decode(path, ch)
    dur = x.shape[1] / SR

    ep_dir = None
    if args.episode:
        ep_dir = ROOT / "episodes" / args.episode
    elif path.parent.name == "out" and path.parent.parent.parent.name == "episodes":
        ep_dir = path.parent.parent
    script_file = Path(args.script).expanduser() if args.script else (ep_dir / "script.json" if ep_dir and (ep_dir / "script.json").exists() else None)
    stems = Path(args.stems).expanduser() if args.stems else (ep_dir / "out" / "stems" if ep_dir else None)

    results, summary = [], {"file": str(path), "duration_s": round(dur, 3)}

    def check(name, status, text):
        results.append((name, status))
        print(f"{status:<5} {name:<12} {text}", flush=True)

    def seconds(s):
        v = (s or {}).get("duration")
        return None if v in (None, "N/A") else float(v)

    vdur = seconds(video)
    if vdur is None and args.video:
        vi = probe(Path(args.video).expanduser())
        vdur = seconds(next((s for s in vi.get("streams", []) if s["codec_type"] == "video"), None)) or float(vi["format"]["duration"])
    print(f"qa_audio {path}  (audio {dur:.3f}s, {audio.get('sample_rate')} Hz, {audio.get('channels')} ch" + (f", video {vdur:.3f}s" if vdur else "") + ")")
    ld = loudness(x)
    ff = ffmpeg_ebur128(path)
    note = "" if not ff or ff["lufs"] is None else f"   [ffmpeg ebur128: {ff['lufs']:.2f} LUFS, LRA {ff['lra']:.1f} LU, true peak {ff['true_peak']:.2f} dBTP]"
    if ld["lufs"] is None:
        check("loudness", "FAIL", "silent: no block above -70 LUFS")
    else:
        ok = abs(ld["lufs"] - args.lufs) <= args.lufs_tol
        check("loudness", "PASS" if ok else "FAIL", f"{ld['lufs']:.2f} LUFS integrated (target {args.lufs:g} +/- {args.lufs_tol:g}); LRA {ld['lra'] if ld['lra'] is None else round(ld['lra'], 1)} LU{note}")
        if ff and ff["lufs"] is not None and abs(ff["lufs"] - ld["lufs"]) > 0.3:
            print(f"      note: this tool and ffmpeg differ by {abs(ff['lufs'] - ld['lufs']):.2f} LU")
    tp = true_peak_db(x)
    check("true peak", "PASS" if tp <= args.tp else "FAIL", f"{tp:.2f} dBTP (limit {args.tp:g})")
    runs = clip_runs(x)
    check("clipping", "FAIL" if runs else "PASS", (f"{len(runs)} runs of more than 3 samples at >= 0.999 FS, first at {runs[0][1]:.2f}s" if runs else "no run of more than 3 samples at >= 0.999 FS"))
    sil, sil_at = longest_silence(x, args.silence_db)
    check("silence", "PASS" if sil <= args.max_silence else "FAIL", f"longest {sil:.2f}s" + (f" at {sil_at:.2f}s" if sil > 0 else "") + f" below {args.silence_db:g} dBFS (limit {args.max_silence:g}s; first 0.3s and last 1.0s left out)")

    music = None
    if stems and (stems / "voice.wav").exists() and (stems / "music.wav").exists():
        sv, sm = decode(stems / "voice.wav", 1), decode(stems / "music.wav", 2)
        music = music_policy.measure(sv, sm, SR)
        if music is None:
            check("voice>music", "SKIP", "the voice stem has no speech")
        else:
            pause = "no pauses" if music["pause"] is None else f"{music['pause']:.1f} dB under it in the pauses"
            P = music_policy.profile(ep_dir.name if ep_dir else None)
            check("voice>music", "PASS" if music_policy.ok(music, P) else "FAIL",
                  f"music is {music['median']:.1f} dB under the voice (median), {music['p10']:.1f} dB (10th percentile) over {music['windows']} speaking windows, "
                  f"{music['opening']:.1f} dB in the first {music_policy.OPENING_S:g} s, {pause} "
                  f"(need {P.SPEECH_MIN_DB:g}-{P.SPEECH_MAX_DB:g} median, >= {P.SPEECH_P10_DB:g} 10th percentile, "
                  f"<= {P.OPENING_MAX_DB:g} at the opening, "
                  f"{P.PAUSE_MIN_DB:g}-{P.PAUSE_MAX_DB:g} in pauses; analysis/sfx_mix.py levels and ducks it)")
        tail = end_card_db(sv, x)
        end_max = music_policy.profile(ep_dir.name if ep_dir else None).END_MAX_DB
        if tail is None:
            check("end card", "SKIP", "no stretch of 0.6 s or more after the last word")
        else:
            check("end card", "PASS" if tail[0] <= end_max else "FAIL", f"the {tail[1]:.1f} s after the last word sit {tail[0]:.1f} dB under the voice (at most {end_max:g}: "
                  "the music must carry the end card)")
    elif stems and (stems / "voice.wav").exists():
        check("voice>music", "SKIP", "no music stem: a voice-only mix")
    else:
        check("voice>music", "SKIP", "no stems (sfx_mix.py writes out/stems for a mix with a music bed, or pass --stems DIR)")

    # FEEDBACK-30DEC B: no percussion at all in the bed of a new episode (make_music writes "percussion": false; a licensed track's meta must say so too)
    meta_file = ep_dir / "audio" / "music_meta.json" if ep_dir else None
    if meta_file and music_policy.quiet(ep_dir.name) and (ep_dir / "out" / "stems" / "music.wav").exists():
        try:
            percussion = json.loads(meta_file.read_text(encoding="utf-8")).get("percussion")
        except (OSError, ValueError):
            percussion = None
        check("drum-free", "PASS" if percussion is False else "FAIL", "the music has no percussion (audio/music_meta.json)" if percussion is False
              else f'audio/music_meta.json must say "percussion": false (it says {percussion!r}): make the bed with ~/hermes-run/bin/music_pick.py (drum-free tracks)')

    # FEEDBACK-1JAN (owner): calm composed instrumentals under CC0 or CC BY, never generated loops, from LICENSED_SINCE on
    if meta_file and ep_dir.name[:10] >= LICENSED_SINCE and (ep_dir / "out" / "stems" / "music.wav").exists():
        try:
            meta = json.loads(meta_file.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            meta = {}
        licensed = bool(CC_LICENCE.search(str(meta.get("license") or ""))) and bool(meta.get("source"))
        check("licence", "PASS" if licensed else "FAIL", f"{meta.get('source')}: {meta.get('license')}" if licensed else
              "a generated or unlicensed bed: use ~/hermes-run/bin/music_pick.py <episode> (composed CC0 / CC BY tracks)")

    # S5 (RUNBOOK section 18): the effects stay under the voice (only the windows in which the voice speaks AND an effect is audible count)
    sfx_stem = next((stems / n for n in ("sfx_hits.wav", "sfx.wav") if stems and (stems / n).exists()), None)
    level = None
    if stems and (stems / "voice.wav").exists() and sfx_stem is not None:
        level = sfx_sparse.voice_over_sfx(decode(stems / "voice.wav", 1), decode(sfx_stem, 2), SR)
        if level is None:
            check("voice>sfx", "SKIP", "the voice stem has no speech")
        elif level["median"] is None:
            check("voice>sfx", "PASS", f"no effect is audible under the voice ({level['active']} of {level['windows']} speaking windows)")
        else:
            legacy = "" if sfx_stem.name == "sfx_hits.wav" else " [older stem sfx.wav, beds included]"
            check("voice>sfx", "PASS" if sfx_sparse.level_ok(level) else "FAIL",
                  f"effects are {level['median']:.1f} dB under the voice (median), {level['p10']:.1f} dB (10th percentile) over {level['active']} of {level['windows']} speaking windows "
                  f"(need {sfx_sparse.VOICE_OVER_SFX_MEDIAN_DB:g} / {sfx_sparse.VOICE_OVER_SFX_P10_DB:g}){legacy}")
    else:
        check("voice>sfx", "SKIP", "no stems with an effect stem (sfx_mix.py writes out/stems for a mix with a music bed, or pass --stems DIR)")

    # S1-S3 (RUNBOOK section 18): how many effects, measured on the cue list of the mix
    density = None
    cues_file = ep_dir / "out" / "sfx_cues.json" if ep_dir else None
    if cues_file is None:
        check("sfx_density", "SKIP", "no episode (the path is not in episodes/<id>/out/; pass --episode)")
    elif not cues_file.exists():
        check("sfx_density", "FAIL", f"{cues_file} does not exist: the effects of the mix cannot be counted (sfx_mix.py writes it)")
    else:
        sound_report = ep_dir / "out" / "sound_report.json"
        signature = None
        if sound_report.exists():
            try:
                signature = ((json.loads(sound_report.read_text(encoding="utf-8")).get("signature") or {}).get("name"))
            except ValueError:
                signature = None
        density = sfx_sparse.measure(json.loads(cues_file.read_text(encoding="utf-8")), dur, sfx_sparse.kind_of(ep_dir.name), signature=signature)
        lim = sfx_sparse.LIMITS[density["kind"]]
        check("sfx_density", "PASS" if density["ok"] else "FAIL",
              f"{density['hits']} hits = {density['hits_per_min']:g} a minute (limit {lim['per_min']:g}), at most {density['max_in_window']} in {lim['window_s']:g} s (limit {lim['window_hits']}), "
              f"{density['textures']} textures, micro sounds {100 * density['micro_share']:.0f} %" + ("" if density["ok"] else "; " + "; ".join(density["violations"])))

    # S8 (RUNBOOK section 18, MISTAKES M30): every hit is heard. sfx_mix.py measured the peak of each hit as rendered and put the result into out/sound_report.json (`audibility`)
    audible = None
    if ep_dir is not None and (ep_dir / "out" / "sound_report.json").exists():
        try:
            audible = json.loads((ep_dir / "out" / "sound_report.json").read_text(encoding="utf-8")).get("audibility")
        except ValueError:
            audible = None
    if not audible or "error" in audible:
        check("sfx_audible", "SKIP", "no audibility measured in out/sound_report.json" + (f" ({audible['error']})" if audible else " (a mix from before 22 Dec, or SFX_PROFILE=dense)"))
    else:
        dead, phone = audible.get("dead") or [], audible.get("phone_fail") or []
        check("sfx_audible", "FAIL" if dead or phone else "PASS",
              f"{audible['checked']} hits checked, " + (f"{len(dead)} SILENT (peak below {audible['dead_below_db']:g} dBFS): " + ", ".join(f"{d['name']}@{d['t']:.2f}s {d['peak_db']:.0f} dBFS" for d in dead[:6])
                                                       + ": a length= cut before its energy? fix or delete it" if dead else "none silent")
              + (f"; the opening or signature hit is bass only (a phone barely plays it): " + ", ".join(f"{d['name']}@{d['t']:.2f}s" for d in phone[:4]) + ": use a mid-range or composite sound" if phone else "")
              + f"; {len(audible.get('quiet') or [])} quieter than {audible['quiet_below_db']:g} dBFS (listed in sound_report.json)")

    if vdur is None:
        check("duration", "SKIP", "no video to compare with (pass --video)")
    else:
        d = abs(dur - vdur)
        check("duration", "PASS" if d <= 0.1 else "FAIL", f"audio {dur:.3f}s vs video {vdur:.3f}s (difference {d:.3f}s, limit 0.1s)")

    sim = None
    if args.no_whisper:
        check("whisper", "SKIP", "--no-whisper")
    elif not script_file or not script_file.exists():
        check("whisper", "SKIP", "no script (pass --script or --episode)")
    else:
        t0 = time.time()
        sim, diff, heard, sims = whisper_check(path, json.loads(script_file.read_text(encoding="utf-8")), args.threads, args.whisper_model)
        check("whisper", "PASS" if sim >= args.min_similarity else "FAIL",
              f"letters similarity {sim:.3f} (limit {args.min_similarity:g}) against {script_file.name}; said text {sims[0]:.3f}, displayed text {sims[1]:.3f} [{time.time() - t0:.0f}s]")
        if diff:
            print("      mismatches (script vs what whisper heard in the mix):")
            print("\n".join(diff))
    failed = [n for n, s in results if s == "FAIL"]
    print(("RESULT FAIL: " + ", ".join(failed)) if failed else "RESULT PASS", f"({time.time() - t_start:.0f}s)")
    r = lambda v, n=2: None if v is None else round(float(v), n)
    summary.update({"pass": not failed, "lufs": r(ld["lufs"]), "true_peak_db": r(tp), "lra": r(ld["lra"], 1), "silence_max_s": r(sil), "similarity": r(sim, 3),
                    "voice_over_music_db": r(music["median"], 1) if music else None, "checks": {n: s for n, s in results}, "elapsed_s": round(time.time() - t_start, 1),
                    "sound": {"voice_over_music": (None if not music else {k: (r(v, 1) if isinstance(v, float) else v) for k, v in music.items()}),
                              "voice_over_sfx": (None if level is None else {k: (r(v, 1) if isinstance(v, float) else v) for k, v in level.items()}),
                              "stem": sfx_stem.name if sfx_stem is not None else None,
                              "sfx_density": (None if density is None else {k: density[k] for k in ("kind", "hits", "hits_per_min", "max_in_window", "window_s", "textures", "micro_share", "violations")}),
                              "sfx_audible": (None if not audible or "error" in audible else {k: audible[k] for k in ("checked", "dead", "quiet", "dead_below_db", "quiet_below_db")})}})
    print(json.dumps(summary, separators=(",", ":")))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
