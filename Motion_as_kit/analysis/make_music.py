"""An original music bed for an episode, synthesised from scratch with numpy/scipy (seeded and deterministic; no samples, no downloads,
so no licence or Content ID question). Version 3: composed pieces. A form (sections with a bar count, an intensity and element switches)
decides the arrangement; the hook of the mood is played in full in the drops and teased in the intro and build; risers, reverse cymbals,
impacts, drum fills and a breath land exactly on bar lines of the grid; the piece ends on a button with a ring-out, not a fade.

DRUM-FREE by default (owner, 30 Dec, daily/FEEDBACK-30DEC.md): whatever mood is asked for, the bed is one of the soft, percussion-free moods of
analysis/synth_soft.py (warm-pad unless soft-keys is asked for) and music_meta.json says "percussion": false, which the audio gate requires.

Reads episode.json "music" (everything optional, see analysis/SOUND.md; the keys of version 1 and 2 still work):
  {"mood": "synthwave", "bpm": 104, "key": "A minor", "seed": 7, "downbeat_offset": 0.3,
   "form": [{"name": "intro", "bars": 4, "intensity": 0.25}, {"name": "build", "bars": 2, "intensity": [0.4, 0.9]}, {"name": "drop", "bars": 8}, ...],
   "voice_dip": 3, "tail": 2.4, "file": "music_raw.wav", "db": -17, "duck": 8, "fade_in": 0.3, "fade_out": 1.6, "source": "..."}
and the target length from data/audio.json "duration" (or --seconds). Writes
  audio/music_raw.wav      48 kHz stereo 24-bit, exactly the target length, -14 LUFS integrated, true peak <= -2 dBTP, 8 ms fade-in
  audio/music_meta.json    bpm, key, mood, beats, downbeats, sections (with intensity), drop_at, events (risers, impacts, fills ...), all in the FINAL timeline
  audio/music_events.json  kick, snare and melody-note times, for visuals that follow the music
  audio/stems/*.wav        with --stems: drums, bass, harmony, lead, fx

    EPISODE=<id> python analysis/make_music.py [--seconds N] [--bpm B] [--mood M] [--stems] [--list-moods] [--plan]
    EPISODE=<id> python analysis/make_music.py --snap 7.3,14.2,22.8        # the bar lines nearest to the reveals (times in seconds)
    EPISODE=<id> python analysis/make_music.py --suggest-form --snap 7.3,14.2,22.8   # a form with its drops on those bars (paste into "music")
"""
import argparse, json, sys, time, zlib
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import synth_lib as L  # noqa: E402
from synth_lib import SR  # noqa: E402
from synth_theory import Piece, TRACKS  # noqa: E402
import synth_moods  # noqa: E402
import synth_moods2  # noqa: E402,F401  (registers the remaining moods)
import synth_form as F  # noqa: E402
import synth_space as SP  # noqa: E402
import music_policy  # noqa: E402

MOODS_V1 = dict(synth_moods.MOODS)  # the first generation of each mood (episode.json "engine": 1 renders with these)
import synth_styles  # noqa: E402,F401  (the composed versions of eight moods replace their entries in synth_moods.MOODS)
import synth_soft  # noqa: E402  (registers the drum-free moods)

MOODS = synth_moods.MOODS
DEFAULT_MOOD = "warm-pad"


def drum_free(mood: str, percussion: bool) -> str:
    """The mood that is rendered: without percussion only the soft moods of synth_soft qualify."""
    return mood if percussion or mood in synth_soft.SOFT else DEFAULT_MOOD


TP_LIMIT = -2.0  # dBTP
BED_HP = 150.0  # Hz, the master high-pass of a bed under a voice


def arc_curve(P: Piece, floor_db: float = -7.5, power: float = 1.4) -> np.ndarray:
    """Per-sample gain from the form's intensity: 0 dB at intensity 1, `floor_db` at 0 (a power curve), ramped bar by bar inside a section and changing
    within 30 ms at a boundary, so a drop lands hard."""
    pts = []
    for b in range(P.N):
        db = floor_db * (1 - P.lv(b)) ** power
        a = 0.0 if b == 0 else P.tb(b)
        e = P.T if b == P.N - 1 else P.tb(b + 1)
        pts += [(a, db), (max(a + 0.01, e - 0.03), db)]
    t = np.arange(P.n) / SR
    return 10 ** (np.interp(t, [p[0] for p in pts], [p[1] for p in pts]) / 20)


def breath_curve(P: Piece, depth: float = 0.3, beats: float = 0.5) -> np.ndarray:
    """A short dip (to `depth` of the level, for `beats` beats) just before every hit on a bar line (the drops and the button), so the hit lands harder."""
    g = np.ones(P.n)
    if depth >= 1.0 or beats <= 0:
        return g
    for te in sorted(set(round(t, 6) for t in P.stops)):
        a, b = int((te - beats * P.beat) * SR), int((te - 0.002) * SR)
        if b - a < L.ns(0.05) or a < 0:
            continue
        seg = np.full(b - a, depth)
        r_in, r_out = L.ns(0.015), L.ns(0.01)
        seg[:r_in] = np.linspace(1.0, depth, r_in)
        seg[-r_out:] = np.linspace(depth, 1.0, r_out)  # back to full level before the hit: a gain step on a loud signal would click
        g[a:b] = seg
    return g


def wobble(x: np.ndarray, depth_ms: float, rate: float) -> np.ndarray:
    """Tape-style pitch wobble: a slowly modulated read position (linear interpolation)."""
    n = x.shape[-1]
    t = np.arange(n) / SR
    d = depth_ms * 1e-3 * SR * (np.sin(L.TAU * rate * t) + 0.35 * np.sin(L.TAU * rate * 2.7 * t + 1.3)) + depth_ms * 1e-3 * SR * 1.5
    idx = np.clip(np.arange(n) - d, 0, n - 1)
    return np.stack([np.interp(idx, np.arange(n), ch) for ch in x])


def resolve_tempo(bpm: float, d0: float, T: float, tail: float, drop_at, lock_drop: bool, fit_end: bool) -> float:
    """Optionally nudge the tempo (at most 8%) so that a bar line falls exactly on drop_at, or the last bar line leaves exactly `tail`."""
    if lock_drop and drop_at and drop_at > d0 + 1.0:
        k = max(1, round((drop_at - d0) * bpm / 240.0))
        b2 = 240.0 * k / (drop_at - d0)
        if abs(b2 / bpm - 1) <= 0.08:
            return b2
    elif fit_end:
        N = int(np.floor((T - d0 - tail) * bpm / 240.0 + 1e-9))
        if N >= 4:
            b2 = 240.0 * N / (T - d0 - tail)
            if abs(b2 / bpm - 1) <= 0.08:
                return b2
    return bpm


def _reverb(x, spec, seed):
    rt, wet, pre, damp = spec[:4]
    kind = spec[4] if len(spec) > 4 else ("room" if rt <= 1.0 else ("plate" if rt <= 2.4 else "hall"))
    return SP.reverb(x, kind, rt, wet, pre, seed, float(np.clip(damp / 6000.0, 0.5, 1.5)))


def mixdown(P: Piece, fx: dict, target: float = -14.0, carve=None, windows=None, dip_db: float = 3.0, tp_limit: float = TP_LIMIT):
    """Bus processing (EQ, side-chain pump, delay and plate/hall returns, balance by loudness), the form's arc, the voice pocket, the master chain
    (glue compressor, soft clip, look-ahead limiter at a true-peak ceiling). Returns (master, stems, gain)."""
    n = P.n
    st = {k: P.tracks[k].astype(np.float64) for k in TRACKS}
    st["harmony"] = L.hp(st["harmony"], 130, 2)
    st["lead"] = L.hp(st["lead"], 220, 2)
    st["fx"] = L.hp(st["fx"], 60, 1)
    st["bass"] = L.mono_below(st["bass"], 160)
    cv = fx["carve"] if carve is None else carve
    if cv:
        for k in ("harmony", "lead"):  # keep the 200 Hz - 4 kHz voice band clear
            st[k] = L.filt(st[k], "peak", 1300, 0.7, -cv)
            st[k] = L.filt(st[k], "peak", 2800, 0.9, -cv * 0.6)
    for k, drive in fx["satbus"].items():
        pk = np.abs(st[k]).max() + 1e-9
        st[k] = L.sat(st[k] / pk * 0.8, drive) * pk / 0.8
    if fx["sweep"]:  # the filter sweep of every build: harmony and lead close down, then open up exponentially into the drop
        f0, f1, which = fx["sweep"]
        for s in P.secs:
            if s["kind"] != "build" and not (s["lv1"] - s["lv0"] >= 0.3 and s["bars"] >= 2):
                continue
            a, b = int(round(P.tb(s["bar0"]) * SR)), int(round(P.tb(s["bar0"] + s["bars"]) * SR))
            b2 = min(P.n, b + L.ns(0.05))  # the sweep carries on for 50 ms past the drop and is cross-faded out: no step where it stops
            m = b - a
            cl = min(m // 6, L.ns(0.4))
            curve = np.concatenate([np.linspace(18000, f0, cl), L.expcurve(m - cl, f0, f1, 1.3), np.full(b2 - b, f1)])
            w = np.ones(b2 - a)
            w[: L.ns(0.02)] = np.linspace(0, 1, L.ns(0.02))
            w[m:] = np.linspace(1, 0, b2 - b)
            for k in which:
                raw = st[k][:, a:b2].copy()
                st[k][:, a:b2] = raw * (1 - w) + L.sweep(raw, curve, 0.9, "lp", 128) * w
    if fx["pump"] and P.kicks:  # side-chain pump from the kick: bass and harmony duck (the lead a little), the reverb tails below keep ringing
        g = L.pump_curve(n, sorted(P.kicks), *fx["pump"])
        st["bass"] *= g
        st["harmony"] *= g
        st["lead"] *= 1 - 0.4 * (1 - g)
    if fx["wobble"]:
        depth, rate, which = fx["wobble"]
        for k in which:
            st[k] = wobble(st[k], depth, rate)
    for k, (time_s, fb, wet, lpf) in fx["echo"].items():
        st[k] = st[k] + L.echo(st[k], time_s, fb, 6, lpf, wet=wet)
    for j, (k, spec) in enumerate(fx["rev"].items()):
        st[k] = _reverb(st[k], spec, 11 + j)
    if fx.get("chorus"):  # stereo chorus on the pads (folds to mono within about 0.5 dB)
        for k, (depth, rate, mixv) in fx["chorus"].items():
            st[k] = SP.chorus(st[k], depth, rate, mixv)
    for k in TRACKS:  # balance: every stem's loudness (while it plays) relative to the others
        if np.abs(st[k]).max() < 1e-6:
            continue
        m = L.lufs(st[k])
        if m > -65:
            st[k] *= L.dbg(target + fx["lvl"].get(k, -6) - m)
    arc = arc_curve(P, **fx["arc"]) * breath_curve(P, *fx["breath"])  # the shape of the piece: quiet intro, rising build, breath, full drop, dip in the break, easing outro
    for k in ("drums", "bass", "harmony", "lead"):
        st[k] *= arc
    if windows:  # RUNBOOK section 18, S11: no sharp lead under the voice, so the lead stem plays in the intro, the pauses and the outro only
        st["lead"] *= 1 - music_policy.duck_curve(n, SR, music_policy.merge(windows))
    mix = sum(st.values())
    mix *= 0.7 / (np.abs(mix).max() + 1e-9)
    # a bed under a voice is cut below 150 Hz: phones cannot play it, and sub-bass let it pass the flat 15 dB gate while it was 20 dB+ under the voice (MISTAKES M112)
    mix = L.hp(mix, max(fx["hp"], BED_HP) if windows else fx["hp"], 2)
    if fx["hshelf"]:
        mix = L.filt(mix, "hs", 7000, 0.7, fx["hshelf"])
    if fx["lshelf"]:
        mix = L.filt(mix, "ls", 120, 0.7, fx["lshelf"])
    mix = L.glue(mix, fx["glue"][0], fx["glue"][1], 12.0, 140.0)
    if fx["width"] != 1.0:
        mix = SP.widen_ms(mix, 20 * np.log10(max(fx["width"], 0.05)), 250.0)  # side signal only, above 250 Hz: the mono fold is the same signal
    mix = L.sat(mix / (np.abs(mix).max() + 1e-9) * 0.9, fx["sat"]) * 0.9  # soft clip
    if fx["lp"]:  # also keeps near-Nyquist content (aliasing of crushed pulses) from creating inter-sample peaks
        mix = L.lp(mix, fx["lp"], 4 if fx["lp"] >= 14000 else 2)
    if windows and dip_db:  # the voice pocket: a dynamic dip around 3 kHz on the music while the voice speaks, held through short gaps like the duck (MISTAKES M69)
        mix = SP.voice_dip(mix, SP.voice_mask(music_policy.merge(windows), n), dip_db)
    # a clean end: the button rings out and the last samples are exactly zero; an 8 ms fade-in at the start (applied before the limiter, so the
    # loudness and true-peak measurements see the file as it will be written)
    fo = float(np.clip(P.tail * 0.35, 0.25, 0.8))
    n_fo = L.ns(fo)
    env = np.ones(n)
    env[n - n_fo:] = np.cos(np.linspace(0, np.pi / 2, n_fo)) ** 2
    env[-1] = 0.0
    n_fi = L.ns(0.008)
    env[:n_fi] *= np.sin(np.linspace(0, np.pi / 2, n_fi)) ** 2
    mix = mix * env
    g = 1.0
    ceiling = tp_limit - 0.4
    for _ in range(5):  # reach the target loudness with the limiter in the loop
        out = L.limiter(mix * g, ceiling, 5.0)
        m = L.lufs(out)
        if abs(m - target) < 0.1:
            break
        g *= L.dbg(target - m)
    for _ in range(4):  # inter-sample peaks: lower the ceiling until the true peak is at most the limit (the loudness moves by tenths of a LU)
        tp = L.true_peak_db(out)
        if tp <= tp_limit:
            break
        ceiling -= (tp - tp_limit) + 0.05
        out = L.limiter(mix * g, ceiling, 5.0)
    out[..., -1] = 0.0
    stems = {k: st[k] * g * env for k in TRACKS}
    return out, stems, g


def render(mood: str, T: float, bpm=None, key=None, seed=None, d0=0.2, drop_at=None, sections=None, breakdown="auto", tail=2.4, target=-14.0,
           lock_drop=False, fit_end=False, swing=None, carve=None, verbose=False, form=None, engine=3, voice_windows=None, voice_dip_db=3.0, tp_limit=TP_LIMIT,
           percussion=False) -> dict:
    """Render a piece; returns {"audio": (2, n) float64, "stems": {...}, "meta": {...}, "piece": Piece}. Drum-free unless percussion=True."""
    if mood not in MOODS:
        raise SystemExit(f"unknown mood {mood!r}; choose from: {', '.join(MOODS)}")
    requested, mood = mood, drum_free(mood, percussion)
    reg = MOODS_V1 if engine == 1 and mood not in synth_soft.SOFT else MOODS
    if T < 8:
        raise SystemExit("a piece needs at least 8 s")
    spec = reg[mood]
    bpm = float(bpm or spec["bpm"][2])
    key = key or spec["key"]
    seed = int(seed if seed is not None else zlib.crc32(mood.encode()) & 0xFFFF)
    bpm = resolve_tempo(bpm, d0, T, tail, drop_at, lock_drop, fit_end)
    sw, lvl = spec["swing"] if swing is None else (swing, spec["swing"][1])
    bar = 240.0 / bpm
    drop_bar = None
    if drop_at is not None:
        drop_bar = int(round((float(drop_at) - d0) / bar))
    P = Piece(T, bpm, key, mood, seed, d0, tail, sw, lvl, drop_bar, sections, breakdown, form)
    t0 = time.time()
    fx = spec["fn"](P)
    fx = {**synth_moods.mixset(), **fx}
    t1 = time.time()
    audio, stems, g = mixdown(P, fx, target, carve, voice_windows, voice_dip_db, tp_limit)
    if not np.isfinite(audio).all():
        raise RuntimeError("NaN in the render")
    meta = build_meta(P, audio)
    meta["engine"] = engine
    meta["percussion"] = bool(percussion)
    if requested != mood:
        meta["requested_mood"] = requested
    meta["voice_dip_db"] = voice_dip_db if voice_windows else 0
    if verbose:
        print(f"  {mood}: arrange {t1 - t0:.1f}s, mix {time.time() - t1:.1f}s")
    return {"audio": audio, "stems": stems, "meta": meta, "piece": P}


def build_meta(P: Piece, audio: np.ndarray) -> dict:
    k0 = int(np.ceil((0 - P.d0) / P.beat - 1e-9))
    k1 = int(np.floor((P.T - P.d0) / P.beat + 1e-9))
    beats = [round(P.d0 + k * P.beat, 6) for k in range(k0, k1 + 1)]
    downs = [round(P.d0 + k * P.beat, 6) for k in range(k0, k1 + 1) if k % 4 == 0]
    secs = []
    for j, s in enumerate(P.secs):
        a = 0.0 if j == 0 else P.tb(s["bar0"])
        b = P.T if j == len(P.secs) - 1 else P.tb(s["bar0"] + s["bars"])
        secs.append(dict(name=s["name"], start=round(a, 6), end=round(b, 6), kind=s["kind"], bars=s["bars"], bar0=s["bar0"], bar_start=round(P.tb(s["bar0"]), 6),
                         intensity=[round(s["lv0"], 3), round(s["lv1"], 3)], elements={k: v for k, v in s["elements"].items()}))
    drops = P.start_of("drop")
    return dict(schema=3, bpm=round(P.bpm, 6), key=P.key_name, mood=P.mood, time_signature=4, downbeat_offset=round(P.d0, 6), beats=beats, downbeats=downs,
                sections=secs, drop_at=round(P.tb(drops[0]), 6) if drops else None, seed=P.seed, bars=P.N, bar_len=round(P.bar, 6), beat_len=round(P.beat, 6),
                swing=P.swing, swing_level=P.swing_level, duration=round(P.T, 6), last_bar_line=round(P.end_t(), 6), tail=round(P.tail, 3),
                events=P.events, lufs=round(L.lufs(audio), 2), true_peak_db=round(L.true_peak_db(audio), 2))


def write_outputs(res: dict, folder: Path, name: str = "music_raw.wav", stems: bool = False) -> Path:
    folder.mkdir(parents=True, exist_ok=True)
    out = folder / name
    L.write_wav(out, res["audio"], "PCM_24")
    (folder / "music_meta.json").write_text(json.dumps(res["meta"], indent=1), encoding="utf-8")
    P = res["piece"]
    ev = dict(kicks=[round(t, 5) for t in sorted(P.kicks)], snares=[round(t, 5) for t in sorted(P.snares)], melody=[list(n) for n in P.lead_notes], events=P.events)
    (folder / "music_events.json").write_text(json.dumps(ev), encoding="utf-8")
    if stems:
        for k, v in res["stems"].items():
            L.write_wav(folder / "stems" / f"{k}.wav", v, "FLOAT")
    return out


def list_moods() -> None:
    print(f"{'mood':<18} {'bpm range (default)':<20} {'default key':<14} best for")
    for k, v in MOODS.items():
        print(f"{k:<18} {str(v['bpm'][0]) + '-' + str(v['bpm'][1]) + ' (' + str(v['bpm'][2]) + ')':<20} {v['key']:<14} {v['style']}")


def main() -> int:
    ap = argparse.ArgumentParser(description="original music bed for an episode (see analysis/SOUND.md)")
    ap.add_argument("--seconds", type=float, default=None, help="target length (default: data/audio.json duration, else 40)")
    ap.add_argument("--bpm", type=float, default=None)
    ap.add_argument("--mood", default=None)
    ap.add_argument("--key", default=None)
    ap.add_argument("--seed", type=int, default=None)
    ap.add_argument("--stems", action="store_true", help="also write audio/stems/{drums,bass,harmony,lead,fx}.wav")
    ap.add_argument("--out", default=None, help="write into this folder instead of the episode's audio/ (no episode needed)")
    ap.add_argument("--plan", action="store_true", help="print the section plan and exit")
    ap.add_argument("--snap", default=None, help="comma-separated times in seconds (reveals): print the bar lines nearest to them and exit")
    ap.add_argument("--suggest-form", action="store_true", help="with --snap: print a form whose drops sit on those bars")
    ap.add_argument("--list-moods", action="store_true")
    args = ap.parse_args()
    if args.list_moods:
        list_moods()
        return 0
    CONFIG, EP = {}, None
    if args.out is None or args.snap or args.suggest_form:
        try:
            from ep import EP, CONFIG  # noqa: E402,F811
        except SystemExit:
            if args.out is None:
                raise
    mus = dict(CONFIG.get("music") or {})
    T = args.seconds if args.seconds is not None else mus.get("duration")
    if T is None and EP is not None and (EP / "data" / "audio.json").exists():
        T = float(json.loads((EP / "data" / "audio.json").read_text(encoding="utf-8"))["duration"])
    T = float(T or 40.0)
    voice = CONFIG.get("voice") or {}
    d0 = mus.get("downbeat_offset")
    d0 = float(d0 if d0 is not None else (voice.get("lead") if voice.get("lead") is not None else 0.2))
    asked = args.mood or mus.get("mood") or DEFAULT_MOOD
    if asked not in MOODS:
        raise SystemExit(f"unknown mood {asked!r}; choose from: {', '.join(MOODS)}")
    percussion = bool(mus.get("percussion", False))
    mood = drum_free(asked, percussion)
    if mood != asked:
        print(f"drum-free: {asked} has percussion, rendering {mood} (FEEDBACK-30DEC)")
    engine = int(mus.get("engine", 3))
    spec = (MOODS_V1 if engine == 1 and mood not in synth_soft.SOFT else MOODS)[mood]
    bpm_use = float(args.bpm or mus.get("bpm") or spec["bpm"][2])
    tail = float(mus.get("tail", max(2.0, float(voice.get("tail", 2.4)))))
    if args.snap:
        times = [float(v) for v in args.snap.split(",") if v.strip()]
        snaps = F.snap_to_bars(times, bpm_use, d0)
        print(f"grid: {bpm_use:g} bpm, bar 1 at {d0:g} s, bar {240 / bpm_use:.3f} s")
        for s in snaps:
            print(f"  reveal {s['t']:8.3f} s -> bar {s['bar']:>3} at {s['bar_t']:8.3f} s ({s['err_ms']:+7.1f} ms; it falls on beat {s['beat_in_bar'] + 1:.2f} of its bar)  previous bar {s['prev_t']:.3f}  next {s['next_t']:.3f}")
        if args.suggest_form:
            print(json.dumps({"form": F.suggest_form(T, bpm_use, d0, times, tail)}, indent=1))
        return 0
    seed = args.seed if args.seed is not None else mus.get("seed", zlib.crc32((EP.name if EP else mood).encode()) & 0xFFFF)
    kw = dict(bpm=args.bpm or mus.get("bpm"), key=args.key or mus.get("key"), seed=seed, d0=d0, drop_at=mus.get("drop_at"), sections=mus.get("sections"), form=mus.get("form"),
              breakdown=mus.get("breakdown", "auto"), tail=tail, target=float(mus.get("lufs", -14.0)), lock_drop=bool(mus.get("lock_drop", False)),
              fit_end=bool(mus.get("fit_end", False)), swing=mus.get("swing"), carve=mus.get("carve"), engine=engine, tp_limit=float(mus.get("true_peak", TP_LIMIT)),
              percussion=percussion)
    vd = mus.get("voice_dip", True)
    dip_db = float(vd.get("db", 3.0) if isinstance(vd, dict) else (3.0 if vd is True else (vd or 0)))
    windows = None
    if EP is not None:  # the voice: the mid-range dip (if on) and no lead under it
        lyr, vf = EP / "data" / "lyrics.json", EP / "audio" / "voiceover.mp3"
        if lyr.exists():
            windows = SP.speech_windows_from_lyrics(json.loads(lyr.read_text(encoding="utf-8")).get("lines", []))
        elif vf.exists():
            windows = SP.speech_windows_from_audio(vf)
    kw.update(voice_windows=windows, voice_dip_db=dip_db)
    if args.plan:
        bpm = resolve_tempo(float(kw["bpm"] or spec["bpm"][2]), d0, T, kw["tail"], kw["drop_at"], kw["lock_drop"], kw["fit_end"])
        bar = 240 / bpm
        db = None if kw["drop_at"] is None else int(round((float(kw["drop_at"]) - d0) / bar))
        N = max(4, int(np.floor((T - d0 - kw["tail"]) / bar + 1e-9)))
        for s in F.plan_form(N, kw["form"], db, kw["sections"], kw["breakdown"], bar):
            print(f"{s['name']:<10} bars {s['bar0']:>3}-{s['bar0'] + s['bars'] - 1:<3} {d0 + s['bar0'] * bar:7.2f}s  ({s['bars']} bars, intensity {s['lv0']:.2f}->{s['lv1']:.2f})")
        return 0
    t0 = time.time()
    res = render(asked, T, verbose=True, **kw)  # render swaps in the drum-free mood and records the one asked for
    folder = (Path(args.out) if args.out else EP / "audio")
    out = write_outputs(res, folder, mus.get("file", "music_raw.wav"), args.stems)
    m = res["meta"]
    print(f"wrote {out} ({m['duration']:.1f}s, {mood}, {m['bpm']:g} bpm, {m['key']}, {m['bars']} bars, {m['lufs']} LUFS, TP {m['true_peak_db']} dBTP, drop {m['drop_at']}, "
          f"voice dip {m['voice_dip_db']} dB over {len(windows or [])} spoken phrases) in {time.time() - t0:.1f}s")
    print(f"wrote {folder / 'music_meta.json'} and music_events.json")
    return 0


if __name__ == "__main__":
    sys.exit(main())
