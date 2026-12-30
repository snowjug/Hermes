"""Sound design for the voiceover video.

The cue sheet below is derived from data/lyrics.json — the same word times the plates animate on —
so every effect lands on its visual event. The sounds are the ElevenLabs library in audio/sfx/
(name_1.mp3, name_2.mp3 … alternate takes). Each sound is placed by its transient ('onset'), by its
loudest point ('peak', whooshes), by its end ('end', reverse sucks and risers) or as recorded
('raw', beds). Effects are ducked under the voice, then the whole mix is loudness-normalised.

    python -m uv run --no-project --with numpy python analysis/sfx_mix.py [--dry] [--stems | --no-stems]
Writes out/mix.wav (48 kHz stereo) and out/sfx_cues.json; mux with:
    ffmpeg -i out/motion-as-code.mp4 -i out/mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 320k -shortest out/…
--dry checks the cue sheet and stops (cues per sound, cues outside the programme, sounds missing from audio/sfx/). A mix with a music bed also
writes out/stems/{voice,sfx,music}.wav (as mixed, before loudness normalisation) for analysis/qa_audio.py's voice-above-music check, and out/stems/sfx_hits.wav (the effects without the beds,
for its voice-above-effects check);
--stems writes them for a voice-only mix too, --no-stems writes none. analysis/cues_lib.py builds cue sheets from the word timings and the beat grid.
SPARSE SOUND (RUNBOOK section 18): after the sheet ran, analysis/sfx_sparse.py thins the cues to the policy (one hit per burst, micro sounds first, about 21 a minute at most in a video and 28 in a Short,
transitions > impacts > risers > hook > end card), makes the micro sounds quieter than the accents, and writes out/sound_report.json (before/after counts, every dropped cue with its reason, the voice-over-effects
margin and the trim that was needed). The effects stay at least 12 dB under the voice (median) and 6 dB at the 10th percentile: if a mix is louder than that the whole effect stem is trimmed (never raised).
SFX_PROFILE=dense in the environment switches all of that off (and brings the old one-cue-per-word helpers back): for diffs and tests, never for an upload. The sheet may declare
SIGNATURE = "<sound name>" (the one sound allowed more than 6 times a minute).
S8 (RUNBOOK section 18): audit_cues() measures the peak of every hit exactly as it is rendered; out/sound_report.json carries the result as `audibility` (a hit below -55 dBFS is SILENT and fails the
`sfx_audible` gate of qa_audio.py, --dry prints it; hits below -45 dBFS are listed as quiet). The usual cause of a silent hit is a length= cut before the energy of a riser or a reverse whoosh.
"""
import argparse, json, os, re, subprocess, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
from ep import EP, CONFIG  # noqa: E402
import sfx_sparse  # noqa: E402
import music_policy  # noqa: E402
SFX = ROOT / "audio" / "sfx"
SR = 48000
DENSE = os.environ.get("SFX_PROFILE", "sparse").strip().lower() == "dense"  # the old behaviour: every helper cue kept, no profile
DUR = json.loads((EP / "data" / "audio.json").read_text(encoding="utf-8"))["duration"]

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
MODE = {  # how a sound is placed relative to its cue time
    "whoosh_fast": "peak", "whoosh_soft": "peak", "reverse_suck": "end", "riser": "end",
    "spark_sizzle": "raw", "projector_run": "raw", "tape_rewind": "raw", "tape_ff": "raw", "scan_sweep": "raw", "spark_zip": "raw",
    "falling_pieces": "onset", "paper_slide": "onset",
}
# the catalogue (analysis/sfx_catalog.json) declares each sound's placement (peak / end / raw / onset): use it for every sound the table above does not name
# (risers 'end' = they build INTO the cue time, whooshes 'peak' = their loudest point lands on it, beds 'raw'). An explicit mode= on a cue still wins.
try:
    for _k, _v in json.load(open(Path(__file__).with_name("sfx_catalog.json")))["sounds"].items():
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
    """Start of the main transient: the first sample above half the peak, less 8 ms of attack
    (a soft pre-noise before the hit must not shift the hit off its frame)."""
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


# ------------------------------------------------------------------ is every hit heard? (RUNBOOK section 18, S8; MISTAKES M30)
DEAD_DB = -55.0   # a hit whose own peak is lower than this cannot be heard at any level a -14 LUFS mix is made for (a length= cut before the energy of a riser or a reverse whoosh)
QUIET_DB = -45.0  # informational: a hit this quiet is only heard in a silent stretch
PHONE_MIN = 0.10  # a hit with less than this share of its energy above 315 Hz is bass only: a phone speaker barely plays it (MISTAKES M112, M125)
OPEN_S = 0.75  # the opening sound of a piece: the first hit in this time


def cue_peak_db(c):
    """The peak (dBFS) of one cue exactly as main() renders it: take, rate, placement, length cut, the part before 0 s or after the end of the piece dropped, fade and the cue's gain; before the
    voice ducking and the S5 trim. -120 when nothing of the cue lands inside the piece. Works on copies: the take cache (which main() fades in place) is never touched."""
    tk = takes(c["name"])
    x = resample(tk[(c["take"] - 1) % len(tk)] if c["take"] else tk[c["k"] % len(tk)], c["rate"]).copy()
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
    if c.get("length") and mode != "bed":
        x = x[: int(c["length"] * SR)].copy()
    fo = min(len(x), int(c["fade"] * SR))
    if fo > 1:
        x[-fo:] *= np.linspace(1, 0, fo)
    i0 = int(round(start * SR))
    seg = x[max(0, -i0):]
    m = min(len(seg), int(DUR * SR) - max(0, i0))
    if m <= 0:
        return -120.0
    return float(20 * np.log10(max(float(np.abs(seg[:m]).max()), 1e-9)) + c["db"])


def phone_share(c):
    """the share of one cue's energy above 315 Hz (take, rate and length cut as main() renders it)"""
    tk = takes(c["name"])
    x = resample(tk[(c["take"] - 1) % len(tk)] if c["take"] else tk[c["k"] % len(tk)], c["rate"])
    if c.get("length"):
        x = x[: int(c["length"] * SR)]
    e = np.abs(np.fft.rfft(x.astype(np.float64))) ** 2
    return float(e[np.fft.rfftfreq(len(x), 1 / SR) >= 315].sum() / max(e.sum(), 1e-12))


def audit_cues(cues, signature=None):
    """S8: every hit (not a bed, not a texture) is heard. {"checked", "dead": hits below DEAD_DB, "quiet": hits below QUIET_DB (informational), "bass_only": hits a phone barely plays,
    "phone_fail": the ones among them that open the piece (the first transition or accent in the first OPEN_S seconds) or are the signature sound, the two floors}; each entry {t, name, peak_db}.
    Cues that cannot be rendered (a sound the library lacks) are left to main() and --dry, which say so."""
    cat = sfx_sparse.load_catalog()
    out = {"checked": 0, "dead_below_db": DEAD_DB, "quiet_below_db": QUIET_DB, "dead": [], "quiet": [], "bass_only": [], "phone_fail": []}
    heard = []  # (t, bass only) of the transition and accent hits
    for c in cues:
        role = sfx_sparse.role_of(c["name"], cat)
        if c.get("mode") == "bed" or role == "texture":
            continue
        try:
            pk = cue_peak_db(c)
            bass = phone_share(c) < PHONE_MIN
        except (FileNotFoundError, ValueError, IndexError):
            continue
        out["checked"] += 1
        item = {"t": round(float(c["t"]), 3), "name": c["name"], "peak_db": round(pk, 1)}
        if pk < DEAD_DB:
            out["dead"].append(item)
        elif pk < QUIET_DB:
            out["quiet"].append(item)
        if role in ("transition", "accent"):
            heard.append((float(c["t"]), bass, item))
        if bass:
            out["bass_only"].append(item)
    opening = sorted((h for h in heard if h[0] <= OPEN_S), key=lambda h: h[0])
    if opening and opening[0][1] and not any(not b and abs(t - opening[0][0]) <= 0.35 for t, b, _ in opening[1:]):
        out["phone_fail"].append(opening[0][2])
    out["phone_fail"] += [i for i in out["bass_only"] if i["name"] == signature and i not in out["phone_fail"]]
    return out


# ------------------------------------------------------------------ cues
CUES = []
_n = {}


def cue(t, name, db, pan=0.0, rate=1.0, take=None, length=None, fade=0.03, mode=None):
    """Place `name` at time t (seconds). take: 1-based take index (default: alternate)."""
    k = _n.get(name, 0)
    _n[name] = k + 1
    CUES.append(dict(t=float(t), name=name, db=float(db), pan=float(pan), rate=float(rate), take=take if take else None, k=k, length=length, fade=fade, mode=mode or MODE.get(name, "onset")))


def bed(name, t0, t1, db, pan=0.0, rate=1.0, fin=0.06, fout=0.12):
    CUES.append(dict(t=float(t0), name=name, db=float(db), pan=float(pan), rate=float(rate), take=1, k=0, length=float(t1 - t0), fade=fout, fin=fin, mode="bed"))


def jitter(i, a=0.05):
    """Deterministic ±a pitch jitter for repeated sounds."""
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
    """Key clicks for words typed as they are said: ~one strike per `per` chars, over frac of each word. A burst is ONE hit (RUNBOOK section 18): by default
    a single strike at the first word; each=True (or SFX_PROFILE=dense) clicks for every character group as before."""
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


# ------------------------------------------------------------------ the episode's cue sheet
_cues = EP / "sfx_cues.py"
exec(compile(_cues.read_text(encoding="utf-8"), str(_cues), "exec"))

# ------------------------------------------------------------------ the sparse profile (RUNBOOK section 18)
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
    try:  # S8: is every hit that is left heard? (listed in out/sound_report.json, the `sfx_audible` gate of qa_audio.py fails a silent one)
        SPARSE_REPORT["audibility"] = audit_cues(CUES, (SPARSE_REPORT.get("signature") or {}).get("name"))
    except Exception as _exc:  # noqa: BLE001 - an audit that cannot run must never stop a mix: the gate then says SKIP
        SPARSE_REPORT["audibility"] = {"error": f"{type(_exc).__name__}: {_exc}"}


# ------------------------------------------------------------------ render the mix
def dry_run():
    """--dry: check what the cue sheet asks for without rendering: cues per sound, cues outside the programme, sounds the library lacks."""
    counts, outside = {}, []
    for c in CUES:
        counts[c["name"]] = counts.get(c["name"], 0) + 1
        if not -0.05 <= c["t"] <= DUR + 0.05:
            outside.append(c)
    missing = [k for k in counts if not list(SFX.glob(f"{'tape_rewind' if k == 'tape_ff' else k}_*.mp3"))]
    secs = {}
    for c in CUES:
        secs[int(c["t"])] = secs.get(int(c["t"]), 0) + 1
    print(f"{EP.name}: {len(CUES)} cues over {DUR:.2f}s, {len(counts)} sounds")
    print("  " + ", ".join(f"{k} {v}" for k, v in sorted(counts.items(), key=lambda kv: -kv[1])))
    if SPARSE_REPORT:
        b, a = SPARSE_REPORT["before"], SPARSE_REPORT["after"]
        print(f"  sparse profile: {b['hits']} hits ({b['hits_per_min']}/min) -> {a['hits']} ({a['hits_per_min']}/min), {len(SPARSE_REPORT['dropped'])} cues dropped, "
              f"{len(SPARSE_REPORT['level_changes'])} made quieter; signature {SPARSE_REPORT['signature']['name']}" + ("" if a["ok"] else "; STILL FAILS: " + "; ".join(a["violations"])))
    else:
        print("  SFX_PROFILE=dense: no sparse profile (never for an upload)")
    aud = (SPARSE_REPORT or {}).get("audibility")
    dead = []
    if aud and "error" not in aud:
        dead = aud["dead"]
        print(f"  audibility (S8): {aud['checked']} hits checked, {len(dead)} silent (peak below {aud['dead_below_db']:g} dBFS), {len(aud['quiet'])} quieter than {aud['quiet_below_db']:g} dBFS")
        for d in dead[:8]:
            print(f"    SILENT {d['name']} at {d['t']:.2f}s: peak {d['peak_db']:.0f} dBFS (a length= cut before its energy? db far too low? outside the piece?): fix or delete it")
        for d in aud.get("phone_fail", [])[:8]:
            print(f"    PHONE {d['name']} at {d['t']:.2f}s: the opening or signature hit is bass only, a phone barely plays it: use a mid-range or composite sound")
        if aud.get("bass_only"):
            print(f"    a phone barely plays {len(aud['bass_only'])} hit(s): " + ", ".join(f"{d['name']}@{d['t']:.2f}s" for d in aud["bass_only"][:8]) + " (give key reveals a mid-range sound)")
    elif aud:
        print(f"  audibility (S8): not measured ({aud['error']})")
    if secs:
        busy = max(secs, key=secs.get)
        print(f"  busiest second: {busy}s with {secs[busy]} cues")
    if outside:
        print(f"  {len(outside)} cues outside 0..{DUR:.2f}s: " + ", ".join(f"{c['name']}@{c['t']:.2f}" for c in outside[:8]))
    if missing:
        print("  NOT IN THE LIBRARY (audio/sfx/<name>_N.mp3): " + ", ".join(missing))
    return 1 if (missing or dead or (aud or {}).get("phone_fail")) else 0


def wav16(path, x):
    """x: (channels, samples) floats in -1..1 -> 16-bit wav."""
    import wave
    pcm = (np.clip(x.T, -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as f:
        f.setnchannels(x.shape[0]); f.setsampwidth(2); f.setframerate(SR); f.writeframes(np.ascontiguousarray(pcm).tobytes())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry", action="store_true", help="check the cue sheet (counts, range, library) and exit without rendering")
    ap.add_argument("--stems", action="store_true", help="write out/stems/voice.wav, sfx.wav, music.wav even for a voice-only mix (a mix with a music bed writes them anyway)")
    ap.add_argument("--no-stems", action="store_true", help="do not write out/stems")
    args = ap.parse_args()
    if args.dry:
        return dry_run()
    n = int(DUR * SR)
    bus = np.zeros((2, n), np.float32)  # the effects (every cue that is not a bed)
    bed_bus = np.zeros((2, n), np.float32)  # the beds (room tone, crackle, hiss): not effects, not trimmed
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
        a = (c["pan"] + 1) * np.pi / 4
        i0 = int(round(start * SR))
        j0 = max(0, -i0)
        i0 = max(0, i0)
        seg = x[j0:]
        m = min(len(seg), n - i0)
        if m <= 0:
            continue
        tgt = bed_bus if mode == "bed" else bus
        tgt[0, i0:i0 + m] += seg[:m] * g * np.cos(a)
        tgt[1, i0:i0 + m] += seg[:m] * g * np.sin(a)
        report.append({**{k: c[k] for k in ("t", "name", "db", "pan", "rate", "mode")}, "start": round(start, 3), **({"length": c["length"]} if c.get("length") else {})})
    # the voice
    vo = decode(EP / "audio" / "voiceover.mp3")[:n]
    vo = np.pad(vo, (0, n - len(vo)))
    # ducking: effects dip up to 7 dB while the voice is speaking (10 ms attack, 180 ms release)
    hop = int(0.005 * SR)
    env = np.sqrt(np.convolve(vo ** 2, np.ones(hop * 4) / (hop * 4), mode="same"))
    env = env / (np.percentile(env, 99) + 1e-9)
    sm = np.zeros_like(env)
    a_att, a_rel = np.exp(-1 / (0.010 * SR)), np.exp(-1 / (0.180 * SR))
    prev = 0.0
    for i in range(0, n, hop):  # one-pole follower at 5 ms steps
        e = float(env[i])
        coef = a_att if e > prev else a_rel
        coef = coef ** hop
        prev = coef * prev + (1 - coef) * e
        sm[i:i + hop] = prev
    duck = 10 ** (-7 * np.clip(sm, 0, 1) / 20)
    # S5 (RUNBOOK section 18): where the voice speaks the effects sit >= 12 dB under it (median) and >= 6 dB at the 10th percentile. A louder mix is trimmed as a whole, never raised.
    level = {"median_min_db": sfx_sparse.VOICE_OVER_SFX_MEDIAN_DB, "p10_min_db": sfx_sparse.VOICE_OVER_SFX_P10_DB, "trim_db": 0.0}
    m_before = sfx_sparse.voice_over_sfx(vo[None, :], bus * duck[None, :], SR)
    level["voice_over_sfx_before"] = m_before
    if not DENSE:
        need = min(sfx_sparse.trim_needed_db(m_before), 12.0)
        if need > 0:
            bus *= 10 ** (-need / 20)
            level["trim_db"] = round(-need, 2)
            print(f"effects trimmed by {need:.1f} dB: voice over effects was {m_before['median']:.1f} dB (median) / {m_before['p10']:.1f} dB (10th percentile)")
        level["voice_over_sfx_after"] = sfx_sparse.voice_over_sfx(vo[None, :], bus * duck[None, :], SR)
    hits_stem = bus * duck[None, :]
    bus = bus + bed_bus
    mix = bus * duck[None, :] + vo[None, :]
    # an optional music bed (episode.json "music": {"file", "db" below the voice's RMS, "duck" dB under speech})
    mus = CONFIG.get("music")
    music_stem, music_info = None, None
    if mus and mus.get("file"):  # (a "music" block with only bpm / downbeat_offset just declares the grid for tts_kokoro.py's voice.snap)
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(EP / "audio" / mus["file"]), "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
        m = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).T.copy()[:, :n]
        m = np.pad(m, ((0, 0), (0, n - m.shape[1])))
        vo_db = 20 * np.log10(np.sqrt((vo[np.abs(vo) > 1e-4] ** 2).mean()) + 1e-9)
        m_db = 20 * np.log10(np.sqrt((m ** 2).mean()) + 1e-9)
        g = 10 ** ((vo_db + mus.get("db", -17) - m_db) / 20)
        fi, fo = int(mus.get("fade_in", 0.6) * SR), int(mus.get("fade_out", 1.8) * SR)
        ramp = np.ones(n, np.float32); ramp[:fi] = np.linspace(0, 1, fi); ramp[n - fo:] = np.linspace(1, 0, fo)
        # RUNBOOK section 18 (S9-S12): music about 15 dB under the voice while it speaks, about 9 dB in pauses, one smooth duck per stretch of speech (analysis/music_policy.py; it replaces episode.json's "duck")
        music_stem, music_info = music_policy.apply(vo, m * (g * ramp)[None, :], SR, music_policy.profile(EP.name))
        if mus.get("drop"):  # Shorts only: the one short silence just before the result
            music_stem = music_stem * music_policy.drop_gain(n, SR, mus["drop"], EP.name)[None, :]
        mix = mix + music_stem
        print(f"music {mus['file']}: {m_db:.1f} dB RMS, gain {20*np.log10(g):.1f} dB; policy: {music_info}")
    peak = np.abs(mix).max()
    if peak > 0.99:
        mix *= 0.99 / peak
    stems_dir = EP / "out" / "stems"
    if (args.stems or music_stem is not None) and not args.no_stems:  # the parts as they sit in mix_raw.wav, for qa_audio.py's voice-above-music check
        stems_dir.mkdir(exist_ok=True)
        k = 0.99 / peak if peak > 0.99 else 1.0
        for name, x in (("voice", vo[None, :]), ("sfx", bus * duck[None, :]), ("sfx_hits", hits_stem), ("music", music_stem)):
            if x is not None:
                wav16(stems_dir / f"{name}.wav", x * k)
            else:
                (stems_dir / f"{name}.wav").unlink(missing_ok=True)
    else:
        for old in stems_dir.glob("*.wav"):  # stems of an older mix would mislead qa_audio.py
            old.unlink()
    out = EP / "out" / "mix_raw.wav"
    import wave
    pcm = (np.clip(mix.T, -1, 1) * 32767).astype("<i2")
    with wave.open(str(out), "wb") as f:
        f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR); f.writeframes(pcm.tobytes())
    (EP / "out" / "sfx_cues.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
    sound_report = {**(SPARSE_REPORT or {"profile": "dense"}), "episode": EP.name, "level": level, **({"music": music_info} if music_info else {})}
    (EP / "out" / "sound_report.json").write_text(json.dumps(sound_report, indent=1), encoding="utf-8")
    sfx_rms = float(np.sqrt((bus ** 2).mean())); vo_rms = float(np.sqrt((vo ** 2).mean()))
    print(f"{len(report)} cues; SFX bus {20*np.log10(sfx_rms+1e-9):.1f} dB RMS vs voice {20*np.log10(vo_rms+1e-9):.1f} dB RMS; mix peak {20*np.log10(peak+1e-9):.1f} dBFS")
    # loudness: two-pass loudnorm to -14 LUFS, true peak -1.5
    meas = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(out), "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"], capture_output=True, text=True).stderr
    j = json.loads(meas[meas.rindex("{"): meas.rindex("}") + 1])
    af = (f"loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}:"
          f"measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true")
    second = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-y", "-i", str(out), "-af", af + ":print_format=summary", "-ar", str(SR), str(EP / "out" / "mix.wav")],
                            capture_output=True, text=True, check=True).stderr
    mode = re.search(r"Normalization Type:\s*(\w+)", second)
    sound_report["loudnorm"] = mode.group(1).lower() if mode else "unknown"
    (EP / "out" / "sound_report.json").write_text(json.dumps(sound_report, indent=1), encoding="utf-8")
    if sound_report["loudnorm"] == "dynamic":
        print("WARNING: loudnorm fell back to DYNAMIC mode (a peak too high for a plain gain): it compresses the mix and can swell the quiet parts; "
              "turn down the loudest hit or lower voice.master.ceiling (MISTAKES M64)")
    print(f"input {j['input_i']} LUFS -> -14 LUFS ({sound_report['loudnorm']}); wrote out/mix.wav")
    return 0


if __name__ == "__main__":
    sys.exit(main())
