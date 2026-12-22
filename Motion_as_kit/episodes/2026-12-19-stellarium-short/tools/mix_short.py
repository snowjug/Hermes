#!/usr/bin/env python3
"""mix_short.py: the re-mix of the Stellarium SHORT. A copy of the pair builder's audio_v2/mix_v2.py (the VIDEO's re-mix, from the round-2 sound review r2-video-sound_engineer.md),
re-tuned for the Short: its voice is already mastered (voiceover.master.json: crest 14.5 dB, peak -2 dBFS), so no extra voice dynamics; the loop (frame 0 = last frame) keeps its hit on the first
beat and its riser into it, so fades are 4 ms / 30 ms; the master limiter only catches coincident voice+hit peaks.
Reads the REAL episode (lyrics, voice, music, SFX library) read-only; writes only into --out (mix_raw.wav, mix.wav, stems/*.wav, sfx_cues.json).

What is new against analysis/sfx_mix.py:
  SE1  the bed: MUSIC['db'] and a section gain curve in dB (MUSIC['curve'])
  SE2  the duck is keyed on data/lyrics.json (gate of the word spans, slow release) with a bypass after the reveals
  SE3  SFX bus high-passed at 35 Hz; cues are layered/boosted in sfx_cues.py
  SE6  a stereo hall send (synthetic IR) for the cues that ask for `send=` dB and a small voice send; pan can move: pan=(p0, p1)
SPARSE SOUND (RUNBOOK section 18, re-sound of 21 Dec 2026): this chain has its own copy of the cue placing, so it applies analysis/sfx_sparse.py itself, exactly as analysis/sfx_mix.py does:
after the sheet ran (its v3 block included), sfx_sparse.sparsify() thins the cues (one hit per burst, micro sounds first, a transition per cut > impacts > risers > hook > end card, about 28 hits a minute
in a Short), the effects are trimmed as a whole when the voice is not 12 dB (median) / 6 dB (10th percentile) above them (never raised), and out/sound_report.json + stems/sfx_hits.wav (the effects
without the beds) are written. Voice, music (bed, duck, vacuum), hall, limiter and loudnorm are the same code as before: only the effect layer changes. The gaps the effects used to fill belong to
the music bed. SFX_PROFILE=dense runs the original behaviour (the shipped dense mix: mix_short.dense.py). The sheet may declare SIGNATURE = "<sound name>" (the one sound allowed more than 6 times a minute).
usage: ~/hermes-run/venv-media/bin/python tools/mix_short.py [--cues sfx_cues.py] [--out DIR] [--no-hall] [--dry]     (default: the episode's sfx_cues.py -> out/mix_raw.wav, out/mix.wav, out/stems/, out/sfx_cues.json: pass --out to keep the shipped files)
This replaces analysis/sfx_mix.py for this episode (episode.json's music db / duck belong to that older follower-ducked mix: do not re-run it, it would bury the bed again).
Check with the audio gate before the mux: analysis/qa_audio.py on a picture file muxed with out/mix.wav (voice over music median >= 10 dB and 10th percentile >= 6 dB, -14 LUFS +-0.7, TP <= -1.0, Whisper >= 0.95)."""
import argparse, json, os, re, subprocess, sys, wave
from pathlib import Path
import numpy as np
from scipy import signal

HERE = Path(__file__).resolve().parent
KIT = Path.home() / "hermes-run/Hermes/Motion_as_kit"
os.environ.setdefault("EPISODE", "2026-12-19-stellarium-short")
sys.path.insert(0, str(KIT / "analysis"))
from ep import EP, CONFIG  # noqa: E402
import sfx_sparse  # noqa: E402
import music_policy  # noqa: E402
ROOT = KIT
SFX = ROOT / "audio" / "sfx"
SR = 48000
DENSE = os.environ.get("SFX_PROFILE", "sparse").strip().lower() == "dense"  # the old behaviour: every helper cue kept, no profile
DUR = json.loads((EP / "data" / "audio.json").read_text(encoding="utf-8"))["duration"]
OUT = EP / "out"
OUT.mkdir(exist_ok=True)

# ------------------------------------------------------------------ the knobs (the review's numbers; tune with measure.py)
MUSIC = dict(file="music_eq_v3.wav", db=-6.5, duck=8.0, fade_in=0.02, fade_out=0.03,   # music_eq_v3 = the bed with the lead muted under the voice (RUNBOOK section 18, S11), same phone EQ; duck and curve are not used any more
             # (t, dB) breakpoints, linear in dB: the bed is lifted in the pad bar of the hook (0-2.4 s) and in the breakdown bars of the catch (20.2-24.6 s), where its intensity is 0.3 and it sits 23 dB under the voice
             curve=[(0, 4), (0.7, 4), (0.85, 2), (1.3, 2), (1.45, 4), (2.30, 4), (2.55, 2), (4.50, 2), (4.74, 0), (8.6, 0), (8.7, -2), (9.1, -2), (9.2, 0), (10.8, 0), (10.9, -2), (11.3, -2), (11.4, 0), (20.2, 0), (20.55, 2.5), (23.9, 2.5), (24.0, 0.5), (29.95, 0.5)])   # dips under 'won't', 'years.', 'pole', 'wobble.' (round-2 SS7)
SFX_DUCK = 2.5           # dB the effects dip under speech (v1: up to 7 with a syllable follower)
SFX_MID_DUCK = 4.0       # extra dB the effects lose in the speech band (1-6 kHz) while a word is spoken: the hits keep their body and their air, the voice stays clear
# a hall send for every cue that does not name one (dB relative to the dry cue; None = no send)
DEFAULT_SEND = [(r"^(glass_chime|station_chime|ui_ping|confirm_chime|glass_cascade)", -8.0), (r"^(whoosh|descent|rise|reverse)", -11.0), (r"^(impact|boom_hit|heavy_stamp|thunk_stamp|hull_knock|sub_drop|thump|stamp)", -13.0),
                (r"^(camera_shutter|block_break|glitch_burst|spark_zip|lens_clink|ui_swipe|power_up)", -10.0)]
GATE_PRE, GATE_MERGE = 0.10, 0.60      # the Short's pauses between its lines are 0.37-0.53 s: the bed stays down across them (a bed that pumps at every line also fails the gate's 400 ms 10th percentile)
GATE_ATT, GATE_REL = 0.060, 0.450
REVEALS = [15.756, 17.978, 29.089]   # the bar lines of the 14,000 landing, the 47-degree slam and home: the duck depth shrinks to BYPASS_KEEP for 0.8 s after each (not the stamp at 20.2 nor the title at 24.644: their hits land on the words "The catch" / "Full video")
BYPASS_KEEP, BYPASS_LEN = 0.5, 0.8
VACUUM = [4.644, 15.756, 17.978, 24.644]   # the bar lines the music's risers run into (first drop, 14,000, 47, the final drop): the bed breathes out for VAC_LEN s just before each
VAC_LEN, VAC_DB, VAC_FALL, VAC_RISE = 0.090, -18.0, 0.008, 0.006
HALL = dict(rt60=1.6, pre=0.020, length=2.4, ret_db=3.0, voice_send_db=-30.0, hp=250, lp=7000)
VOICE = None             # the Short's voice file is already mastered (HP, presence, de-ess, compressor 3:1, ceiling -1.5 dBTP; crest 14.5 dB): no extra dynamics, no EQ
SFX_HP = 35
FADE_IN = 0.004          # anti-click only: the loop's thump sits at 0.02 s
FADE_OUT = 0.030         # the last samples of the loop must meet the first ones
MASTER_CEIL_DB = -1.5
LUFS = -14.1             # the gate allows -14 +-0.7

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


def decode(path, ch=1):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", str(ch), "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def takes(name):
    if name == "tape_ff":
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
            out.append(x / pk * 10 ** (-1 / 20))
        _cache[name] = out
    return _cache[name]


def onset(x):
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


def default_send(name):
    for pat, v in DEFAULT_SEND:
        if re.match(pat, name):
            return v
    return None


def cue(t, name, db, pan=0.0, rate=1.0, take=None, length=None, fade=0.03, mode=None, send=None):
    """Place `name` at time t. pan: -1..1 or a (p0, p1) pair (moves over the sound). send: hall send in dB relative to the dry cue (None = the class default, False = none)."""
    k = _n.get(name, 0)
    _n[name] = k + 1
    send = default_send(name) if send is None else (None if send is False else send)
    CUES.append(dict(t=float(t), name=name, db=float(db), pan=pan, rate=float(rate), take=take if take else None, k=k, length=length, fade=fade, mode=mode or MODE.get(name, "onset"), send=send))


def bed(name, t0, t1, db, pan=0.0, rate=1.0, fin=0.06, fout=0.12, send=None):
    CUES.append(dict(t=float(t0), name=name, db=float(db), pan=pan, rate=float(rate), take=1, k=0, length=float(t1 - t0), fade=fout, fin=fin, mode="bed", send=send))


def jitter(i, a=0.05):
    return 1.0 + a * (((i * 7919) % 101) / 50.0 - 1.0)


def typing(name, t0, t1, db, pan=0.0, step=0.075, start=0, each=None):
    """Key strikes from t0 to t1 at ~step intervals (with a little swing). A burst is ONE hit (RUNBOOK section 18): by default a single strike at t0;
    each=True (or SFX_PROFILE=dense) strikes at every step as before. Returns the next strike index."""
    each = DENSE if each is None else each
    if not each:
        cue(t0, name, db, pan=pan, rate=jitter(start))
        return start + 1
    t, i = t0, start
    while t < t1 - 0.01:
        cue(t, name, db + (((i * 37) % 7) - 3) * 0.6, pan=pan, rate=jitter(i))
        t += step * (0.8 + 0.4 * (((i * 53) % 11) / 10.0))
        i += 1
    return i


def type_words(name, words, db, pan=0.0, frac=0.75, per=2.6, each=None):
    """Key clicks for words typed as they are said. A burst is ONE hit (RUNBOOK section 18): by default a single strike at the first word; each=True (or SFX_PROFILE=dense) as before."""
    each = DENSE if each is None else each
    if not each:
        for w in words[:1]:
            cue(w["start"], name, db, pan=pan, rate=jitter(0))
        return
    i = 0
    for w in words:
        n = max(1, round(len(w["w"]) / per))
        d = max(0.08, (w["end"] - w["start"]) * frac)
        for j in range(n):
            cue(w["start"] + d * j / n, name, db + (((i * 37) % 7) - 3) * 0.5, pan=pan, rate=jitter(i))
            i += 1


def wav16(path, x):
    pcm = (np.clip(x.T, -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as f:
        f.setnchannels(x.shape[0]); f.setsampwidth(2); f.setframerate(SR); f.writeframes(np.ascontiguousarray(pcm).tobytes())


# ------------------------------------------------------------------ DSP helpers
def smooth_gate(gate, att, rel):
    """One-pole follower at 5 ms steps (attack when the gate opens, release when it closes) on a 0/1 (or 0..1) control signal."""
    n = len(gate)
    hop = int(0.005 * SR)
    a_att, a_rel = np.exp(-hop / (att * SR)), np.exp(-hop / (rel * SR))
    out = np.zeros(n)
    prev = 0.0
    for i in range(0, n, hop):
        e = float(gate[i])
        c = a_att if e > prev else a_rel
        prev = c * prev + (1 - c) * e
        out[i:i + hop] = prev
    return out


def lyric_gate(n):
    spans = []
    for l in LY:
        for w in l["words"]:
            spans.append([w["start"] - GATE_PRE, w["end"]])
    spans.sort()
    merged = [spans[0]]
    for a, b in spans[1:]:
        if a - merged[-1][1] < GATE_MERGE:
            merged[-1][1] = max(merged[-1][1], b)
        else:
            merged.append([a, b])
    g = np.zeros(n)
    for a, b in merged:
        g[max(0, int(a * SR)):min(n, int(b * SR))] = 1.0
    return smooth_gate(g, GATE_ATT, GATE_REL), merged


def bypass_env(n):
    """1 inside the 0.8 s after a reveal (rises in 10 ms, falls over 0.25 s), else 0."""
    e = np.zeros(n)
    for r in REVEALS:
        i0 = int((r - 0.02) * SR)
        up = int(0.012 * SR)
        hold = int((BYPASS_LEN - 0.25) * SR)
        dn = int(0.25 * SR)
        env = np.concatenate([np.linspace(0, 1, up), np.ones(hold), np.linspace(1, 0, dn)])
        a, b = max(0, i0), min(n, i0 + len(env))
        if b > a:
            e[a:b] = np.maximum(e[a:b], env[a - i0:b - i0])
    return e


def curve_gain(n, pts):
    ts = np.arange(n) / SR
    db = np.interp(ts, [p[0] for p in pts], [p[1] for p in pts])
    return 10 ** (db / 20)


def vacuum_gain(n):
    """The pre-hit vacuum: the bed drops VAC_DB for the last VAC_LEN s before each bar-line impact (it falls in VAC_FALL, comes back in VAC_RISE), so the hit lands on a breath of air."""
    xs, ys = [0.0], [0.0]
    for t0 in VACUUM:
        a, b = t0 - VAC_LEN, t0
        xs += [a, a + VAC_FALL, b - VAC_RISE, b]
        ys += [0.0, VAC_DB, VAC_DB, 0.0]
    xs.append(n / SR)
    ys.append(0.0)
    return 10 ** (np.interp(np.arange(n) / SR, xs, ys) / 20)


def limit(x, ceil_db, look):
    """Look-ahead peak limiter (min-filter of the required gain, then a moving average of the same length: the gain is already down when the peak arrives).
    x: (n,) or (ch, n); the gain follows the loudest channel. Returns (limited, deepest gain reduction in dB)."""
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    N = max(3, int(look * SR))
    ceil = 10 ** (ceil_db / 20)
    pk = np.abs(x) if x.ndim == 1 else np.abs(x).max(axis=0)
    req = np.minimum(1.0, ceil / (pk + 1e-12))
    g = uniform_filter1d(minimum_filter1d(req, size=N, mode="nearest"), size=N, mode="nearest")
    return x * g, -20 * np.log10(max(g.min(), 1e-6))


def compress_voice(vo, cfg):
    """Optional feed-forward compressor, then the look-ahead limiter (crest reduction so the final loudnorm stays linear), a high shelf and a touch of parallel 'air'. Returns the voice at the SAME rms as the input."""
    x = vo.astype(np.float64)
    rms_in = np.sqrt((x[np.abs(x) > 1e-4] ** 2).mean())
    y = x
    if cfg.get("comp"):
        # detector: 2 ms rms-ish envelope, then attack/release smoothing in the dB domain
        det = np.sqrt(np.convolve(x ** 2, np.ones(int(0.002 * SR)) / (0.002 * SR), mode="same")) + 1e-9
        lvl = 20 * np.log10(det)
        thr, ratio, knee = cfg["thr_db"], cfg["ratio"], cfg["knee"]
        over = lvl - thr
        gr = np.where(over <= -knee / 2, 0.0, np.where(over >= knee / 2, over * (1 - 1 / ratio), (over + knee / 2) ** 2 / (2 * knee) * (1 - 1 / ratio)))
        hop = int(0.001 * SR)
        a_att, a_rel = np.exp(-hop / (cfg["att"] * SR)), np.exp(-hop / (cfg["rel"] * SR))
        sm = np.zeros_like(gr)
        prev = 0.0
        for i in range(0, len(gr), hop):
            e = float(gr[i:i + hop].max())
            c = a_att if e > prev else a_rel
            prev = c * prev + (1 - c) * e
            sm[i:i + hop] = prev
        y = x * 10 ** (-sm / 20)
    # high shelf (RBJ) +shelf_db at shelf_hz
    A, w0 = 10 ** (cfg["shelf_db"] / 40), 2 * np.pi * cfg["shelf_hz"] / SR
    cw, sw = np.cos(w0), np.sin(w0)
    alpha = sw / 2 * np.sqrt(2)
    b0 = A * ((A + 1) + (A - 1) * cw + 2 * np.sqrt(A) * alpha)
    b1 = -2 * A * ((A - 1) + (A + 1) * cw)
    b2 = A * ((A + 1) + (A - 1) * cw - 2 * np.sqrt(A) * alpha)
    a0 = (A + 1) - (A - 1) * cw + 2 * np.sqrt(A) * alpha
    a1 = 2 * ((A - 1) - (A + 1) * cw)
    a2 = (A + 1) - (A - 1) * cw - 2 * np.sqrt(A) * alpha
    y = signal.lfilter([b0 / a0, b1 / a0, b2 / a0], [1, a1 / a0, a2 / a0], y)
    # air: tanh on the 6-11 kHz band, high-passed at 12 kHz, mixed in very low (the voice has nothing above 12 kHz)
    if cfg.get("air_db") is not None:
        band = signal.sosfilt(signal.butter(2, [6000, 11000], "bp", fs=SR, output="sos"), y)
        ex = np.tanh(6 * band / (np.abs(band).max() + 1e-9))
        ex = signal.sosfilt(signal.butter(2, 12000, "hp", fs=SR, output="sos"), ex)
        y = y + ex * (np.abs(band).max() + 1e-9) * 10 ** (cfg["air_db"] / 20)
    rms_out = np.sqrt((y[np.abs(y) > 1e-4] ** 2).mean())
    y = y * (rms_in / rms_out)
    if cfg.get("ceil_db") is not None:
        y, _ = limit(y, cfg["ceil_db"], cfg["lookahead"])
    return y.astype(np.float32)


def make_ir(cfg, seed=11):
    rng = np.random.default_rng(seed)
    n = int(cfg["length"] * SR)
    t = np.arange(n) / SR
    pre = int(cfg["pre"] * SR)
    ir = np.zeros((2, n))
    lp = signal.butter(2, 3200, "lp", fs=SR, output="sos")
    for ch in range(2):
        noise = rng.standard_normal(n)
        hi = noise * np.exp(-6.9 * t / (cfg["rt60"] * 0.55))        # the highs die first
        lo = signal.sosfilt(lp, noise) * np.exp(-6.9 * t / cfg["rt60"])
        x = hi * 0.5 + lo
        x[:pre] = 0
        x = np.roll(x, pre)
        x[:pre] = 0
        # a few early reflections
        for d, a in ((0.011, 0.5), (0.019, -0.4), (0.031, 0.35), (0.047, -0.3)):
            i = pre + int(d * SR * (1 + 0.13 * ch))
            x[i] += a * np.abs(x).max() * 0.6
        ir[ch] = x
    ir /= np.sqrt((ir ** 2).sum(axis=1).mean())
    return ir


def hall(send, cfg):
    """send: (2, n) -> the wet return (2, n): convolution with a stereo IR, then HP/LP on the return."""
    ir = make_ir(cfg)
    wet = np.stack([signal.fftconvolve(send[c], ir[c])[: send.shape[1]] for c in range(2)])
    sos_hp = signal.butter(2, cfg["hp"], "hp", fs=SR, output="sos")
    sos_lp = signal.butter(2, cfg["lp"], "lp", fs=SR, output="sos")
    wet = signal.sosfilt(sos_lp, signal.sosfilt(sos_hp, wet, axis=1), axis=1)
    return wet * 10 ** (cfg["ret_db"] / 20)


# ------------------------------------------------------------------ render
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cues", default=str(EP / "sfx_cues.py"))
    ap.add_argument("--no-hall", action="store_true")
    ap.add_argument("--out", default=str(OUT))
    ap.add_argument("--dry", action="store_true", help="run the sheet and the sparse profile, print the cues that are kept and stop (renders and writes nothing)")
    args = ap.parse_args()
    out_dir = Path(args.out)
    cf = Path(args.cues)
    exec(compile(cf.read_text(encoding="utf-8"), str(cf), "exec"), globals())

    # the sparse profile (RUNBOOK section 18): the same call analysis/sfx_sparse.py makes in analysis/sfx_mix.py
    sparse_report = None
    if not DENSE:
        beats = json.loads((EP / "data" / "audio.json").read_text(encoding="utf-8")).get("beats")
        kept, sparse_report = sfx_sparse.sparsify(CUES, DUR, sfx_sparse.kind_of(EP.name), beats=beats, signature=globals().get("SIGNATURE"))
        CUES[:] = kept
        kk = {}
        for c in CUES:  # the take alternation counts the cues that are left, so a sound's takes still alternate
            c["k"] = kk.get(c["name"], 0)
            kk[c["name"]] = c["k"] + 1
    if args.dry:
        if sparse_report:
            b, a = sparse_report["before"], sparse_report["after"]
            print(f"{EP.name}: sparse profile {b['hits']} hits ({b['hits_per_min']}/min) -> {a['hits']} ({a['hits_per_min']}/min), signature {sparse_report['signature']['name']}, "
                  f"{len(sparse_report['dropped'])} dropped" + ("" if a["ok"] else "; STILL FAILS: " + "; ".join(a["violations"])))
        for c in sorted(CUES, key=lambda c: c["t"]):
            print(f"{c['t']:8.3f}  {c['name']:18s} {c['db']:6.1f} dB  {c['mode']}")
        return 0
    (out_dir / "stems").mkdir(parents=True, exist_ok=True)

    n = int(DUR * SR)
    bus = np.zeros((2, n), np.float32)
    send_bus = np.zeros((2, n), np.float32)
    hits_bus = np.zeros((2, n), np.float32)       # the same without the beds (room tone, rolls, sweeps, rumble ...): S5 and stems/sfx_hits.wav
    hits_send_bus = np.zeros((2, n), np.float32)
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
        g = 10 ** (c["db"] / 20)
        p = c["pan"]
        if isinstance(p, (list, tuple)):
            pv = np.linspace(p[0], p[1], len(x))
        else:
            pv = np.full(len(x), float(p))
        a = (pv + 1) * np.pi / 4
        i0 = int(round(start * SR))
        j0 = max(0, -i0)
        i0 = max(0, i0)
        seg = x[j0:]
        m = min(len(seg), n - i0)
        if m <= 0:
            continue
        l_, r_ = seg[:m] * g * np.cos(a[j0:j0 + m]), seg[:m] * g * np.sin(a[j0:j0 + m])
        bus[0, i0:i0 + m] += l_
        bus[1, i0:i0 + m] += r_
        if mode != "bed":
            hits_bus[0, i0:i0 + m] += l_
            hits_bus[1, i0:i0 + m] += r_
        if c.get("send") is not None:
            sg = 10 ** (c["send"] / 20)
            send_bus[0, i0:i0 + m] += l_ * sg
            send_bus[1, i0:i0 + m] += r_ * sg
            if mode != "bed":
                hits_send_bus[0, i0:i0 + m] += l_ * sg
                hits_send_bus[1, i0:i0 + m] += r_ * sg
        report.append({**{k: c[k] for k in ("t", "name", "db", "rate", "mode")}, "pan": c["pan"], "send": c.get("send"), "start": round(start, 3), **({"length": c["length"]} if c.get("length") else {})})

    # the voice (processed)
    vo_raw = decode(EP / "audio" / "voiceover.mp3")[:n]
    vo_raw = np.pad(vo_raw, (0, n - len(vo_raw)))
    vo = compress_voice(vo_raw, VOICE) if VOICE else vo_raw

    # SFX bus: high-pass
    sos = signal.butter(2, SFX_HP, "hp", fs=SR, output="sos")
    bus = signal.sosfilt(sos, bus, axis=1).astype(np.float32)
    send_bus = signal.sosfilt(sos, send_bus, axis=1).astype(np.float32)

    # the duck, keyed on the words
    gate, spans = lyric_gate(n)
    byp = bypass_env(n)
    keep = 1 - (1 - BYPASS_KEEP) * byp                       # 1 normally, 0.4 inside the bypass windows
    sfx_duck = 10 ** (-SFX_DUCK * gate * keep / 20)
    mus_duck_db = MUSIC["duck"] * gate * keep
    # the speech band of the effects gets its own, extra duck (complementary split, so nothing is lost when the duck is open)
    sos_mid = signal.butter(2, [1000, 6000], "bp", fs=SR, output="sos")
    def midduck(x):
        mid = signal.sosfilt(sos_mid, x, axis=1)
        return (x - mid) + mid * (10 ** (-SFX_MID_DUCK * gate * keep / 20))[None, :]
    bus = midduck(bus).astype(np.float32)
    send_bus = midduck(send_bus).astype(np.float32)

    # S5 (RUNBOOK section 18): where the voice speaks the effects (without the beds) sit >= 12 dB under it (median) and >= 6 dB at the 10th percentile. The same filters, duck and hall as the mix below,
    # so this is the effect stem as it is heard; a louder mix is trimmed as a whole (the hits and their hall send, never the beds, never the voice or the music), never raised.
    hits_bus = midduck(signal.sosfilt(sos, hits_bus, axis=1)).astype(np.float32)
    hits_send = midduck(signal.sosfilt(sos, hits_send_bus, axis=1)).astype(np.float32)
    hits_wet = np.zeros((2, n), np.float32)
    if not args.no_hall and np.abs(hits_send).max() > 0:
        hits_wet = hall(hits_send, HALL).astype(np.float32)
    hits_stem = hits_bus * sfx_duck[None, :] + hits_wet
    level = {"median_min_db": sfx_sparse.VOICE_OVER_SFX_MEDIAN_DB, "p10_min_db": sfx_sparse.VOICE_OVER_SFX_P10_DB, "trim_db": 0.0}
    m_before = sfx_sparse.voice_over_sfx(vo[None, :], hits_stem, SR)
    level["voice_over_sfx_before"] = m_before
    if not DENSE:
        need = min(sfx_sparse.trim_needed_db(m_before), 12.0)
        if need > 0:
            gt = 10 ** (-need / 20)
            bus = (bus - (1 - gt) * hits_bus).astype(np.float32)
            send_bus = (send_bus - (1 - gt) * hits_send).astype(np.float32)
            hits_stem = (hits_stem * gt).astype(np.float32)
            level["trim_db"] = round(-need, 2)
            print(f"effects trimmed by {need:.1f} dB: voice over effects was {m_before['median']:.1f} dB (median) / {m_before['p10']:.1f} dB (10th percentile)")
        level["voice_over_sfx_after"] = sfx_sparse.voice_over_sfx(vo[None, :], hits_stem, SR)

    wet = np.zeros((2, n), np.float32)
    if not args.no_hall:
        sendv = send_bus.copy()
        sendv += np.stack([vo, vo]) * 10 ** (HALL["voice_send_db"] / 20)
        wet = hall(sendv, HALL).astype(np.float32)
    sfx_mix = bus * sfx_duck[None, :] + wet

    # the music bed
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(EP / "audio" / MUSIC["file"]), "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    mraw = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).T.copy()[:, :n]
    mraw = np.pad(mraw, ((0, 0), (0, n - mraw.shape[1])))
    vo_db = 20 * np.log10(np.sqrt((vo[np.abs(vo) > 1e-4] ** 2).mean()) + 1e-9)
    m_db = 20 * np.log10(np.sqrt((mraw ** 2).mean()) + 1e-9)
    gm = 10 ** ((vo_db + MUSIC["db"] - m_db) / 20)
    fi, fo = int(MUSIC["fade_in"] * SR), int(MUSIC["fade_out"] * SR)
    ramp = np.ones(n, np.float32)
    ramp[:fi] = np.linspace(0, 1, fi)
    t_ = np.linspace(0, 1, fo)
    ramp[n - fo:] = np.cos(t_ * np.pi / 2) ** 2
    # no volume curve and no word-keyed duck any more (RUNBOOK section 18, S9-S12, owner 22 Dec): music_policy levels and ducks the bed under the voice
    music, music_info = music_policy.apply(vo, mraw * (gm * ramp * vacuum_gain(n))[None, :], SR)

    mix = np.stack([vo, vo]) + sfx_mix + music
    mix, gr = limit(mix, MASTER_CEIL_DB, 0.012)       # catches the few coherent voice+hit peaks so the final loudnorm pass stays linear
    print(f"master limiter ceiling {MASTER_CEIL_DB} dBFS: deepest gain reduction {gr:.2f} dB")
    fadein = np.ones(n, np.float32)
    fn = int(FADE_IN * SR)
    fadein[:fn] = np.sin(np.linspace(0, np.pi / 2, fn)) ** 2
    fe = int(FADE_OUT * SR)                                  # the hall tail and the room tone end in digital silence, not in a cut
    fadein[n - fe:] *= np.cos(np.linspace(0, np.pi / 2, fe)) ** 2
    mix *= fadein[None, :]
    peak = np.abs(mix).max()
    k = 0.99 / peak if peak > 0.99 else 1.0
    mix *= k
    for name, x in (("voice", vo[None, :] * fadein[None, :]), ("sfx", sfx_mix * fadein[None, :]), ("sfx_hits", hits_stem * fadein[None, :]), ("music", music * fadein[None, :])):   # the voice stem is MONO as in sfx_mix.py (qa_audio folds a 2-channel stem with +3 dB); sfx_hits = the effects without the beds and without the voice's hall send (the voice>sfx gate reads it)
        wav16(out_dir / "stems" / f"{name}.wav", x * k)
    mr = out_dir / "mix_raw.wav"
    wav16(mr, mix)
    (out_dir / "sfx_cues.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
    (out_dir / "sound_report.json").write_text(json.dumps({**(sparse_report or {"profile": "dense"}), "episode": EP.name, "level": level, "music": music_info,
                                                           **({"resound_cut": RESOUND_STATS} if "RESOUND_STATS" in globals() else {})}, indent=1), encoding="utf-8")   # resound_cut: what the sheet's RESOUND_KEEP block cut before the profile ran
    print(f"{len(report)} cues; music gain {20*np.log10(gm):.1f} dB vs voice RMS {vo_db:.1f} dBFS; mix peak {20*np.log10(peak+1e-9):.1f} dBFS (scaled by {20*np.log10(k):.1f} dB)")
    meas = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(mr), "-af", f"loudnorm=I={LUFS}:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"], capture_output=True, text=True).stderr
    j = json.loads(meas[meas.rindex("{"): meas.rindex("}") + 1])
    # linear second pass: loudnorm falls back to its (dynamic) limiter when the gain it needs would push the true peak over -1.5, so aim at the loudest target the headroom allows
    i_in, tp_in = float(j["input_i"]), float(j["input_tp"])
    i_t = min(LUFS, i_in + (-1.5 - tp_in) - 0.05)
    af = (f"loudnorm=I={i_t:.2f}:TP=-1.5:LRA=11:measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}:"
          f"measured_thresh={j['input_thresh']}:offset={i_t - i_in:.2f}:linear=true:print_format=json")
    r2 = subprocess.run(["ffmpeg", "-hide_banner", "-y", "-i", str(mr), "-af", af, "-ar", str(SR), str(out_dir / "mix.wav")], capture_output=True, text=True)
    j2 = json.loads(r2.stderr[r2.stderr.rindex("{"): r2.stderr.rindex("}") + 1])
    print(f"input {j['input_i']} LUFS TP {j['input_tp']} -> {i_t:.2f} LUFS; second pass normalization_type={j2.get('normalization_type')} output {j2.get('output_i')} LUFS TP {j2.get('output_tp')}; wrote {out_dir/'mix.wav'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
