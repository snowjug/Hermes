"""Audition every Kokoro voice (and some blends) on one fixed test text and rank them for energetic explainer narration.

Each voice reads tts_kokoro.TEST (two sentences with a number and an acronym, one take per sentence as the pipeline makes
them) at speed 1.0 and 1.08. Per read: faster-whisper match (letters), median pitch and its spread in semitones (a liveliness
proxy), words per second, length, peak and speech level. Audio stays in memory: no wav is ever written. The scores are kept in
analysis/voices_scores.json (`tts_kokoro.py --list` reads them); the table is written to --out. A re-run continues where an
interrupted one stopped. One TTS job at a time, so run it niced:

    nice -n 10 <venv>/python analysis/voices_catalog.py --out ~/hermes-run/batch/voices.md
    <venv>/python analysis/voices_catalog.py --report-only        # rebuild the table from the scores, no synthesis

The suitability score (0-100) is: whisper match 40, pitch liveliness 25 (full marks from 3.5 semitones of spread), pace 15 (best at 3.5 words/s
at speed 1.08), hexgrad's training-data grade 15 (a prior, not a measurement), level sanity 5; a voice for another language is capped at 25.
Nothing here is a listening test. The eight picks are chosen by measured distance (select_set), from voices a producer can trust.
"""
import argparse, itertools, json, math, os, sys, time
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import tts_kokoro as T  # noqa: E402

SPEEDS = (1.0, 1.08)
GRADE_POINTS = {"A": 15, "A-": 14, "B-": 12, "B": 12, "C+": 10, "C": 8, "C-": 6, "D+": 5, "D": 4, "D-": 3, "F+": 1}


def key_of(spec: dict) -> str:
    return "+".join(f"{n}:{w:g}" for n, w in spec.items())


def run_audition(kokoro, wm, scores: dict, only=None, blends=True, singles=True, speeds=SPEEDS) -> None:
    """Measure what the scores file lacks, saving after every read."""
    entries = scores.setdefault("voices", {})
    names = sorted(kokoro.get_voices(), key=lambda n: (not T.voice_info(n)["english"], n))
    jobs = []
    if singles:
        jobs += [(n, "voice", None) for n in names if not only or n in only]
    if blends:
        jobs += [(key_of(s), "blend", s) for s in pick_blends(scores)]

    def done(kind, n, sp):
        pool = entries if kind == "voice" else scores.setdefault("blends", {})
        return ((pool.get(n) or {}).get("runs", {}).get(str(sp)) or {}).get("match") is not None

    todo = [(n, kind, spec, sp) for n, kind, spec in jobs for sp in speeds if not done(kind, n, sp)]
    print(f"{len(todo)} reads to make", flush=True)
    for i, (n, kind, spec, sp) in enumerate(todo, 1):
        t0 = time.time()
        if kind == "voice":
            voice, lang = n, T.lang_for(n)
            slot = entries.setdefault(n, {"kind": "voice"})
        else:
            voice, lang = T.blend_style(kokoro, spec), T.lang_for(max(spec, key=spec.get))
            slot = scores.setdefault("blends", {}).setdefault(n, {"kind": "blend", "spec": spec})
        r = T.audition(kokoro, wm, voice, lang, sp)
        slot.setdefault("runs", {})[str(sp)] = r
        T.save_scores(scores)
        print(f"[{i}/{len(todo)}] {n} @{sp}: match {r['match']:.2f}  f0 {r['f0_med']} Hz  sd {r['f0_sd']} st  {r['wps']} w/s  {r['dur']} s  [{time.time() - t0:.0f}s]", flush=True)


def stats(e: dict) -> dict | None:
    """One row of numbers for a voice or blend from its two reads (None when a read is missing)."""
    r = e.get("runs", {})
    a, b = r.get("1.0"), r.get("1.08")
    if not a or not b or a.get("match") is None or b.get("match") is None or a.get("f0_med") is None or b.get("f0_med") is None:
        return None
    return {"match": min(a["match"], b["match"]), "f0": (a["f0_med"] + b["f0_med"]) / 2, "sd": (a["f0_sd"] + b["f0_sd"]) / 2,
            "wps10": a["wps"], "wps108": b["wps"], "dur108": b["dur"], "peak": max(a["peak_db"], b["peak_db"]), "rms": (a["rms_db"] + b["rms_db"]) / 2}


def names_of(name: str, e: dict) -> list:
    return list(e["spec"]) if e.get("kind") == "blend" else [name]


def score_of(name: str, e: dict, s: dict) -> float:
    """Suitability for energetic explainer narration, 0-100 (see the module docstring)."""
    parts = names_of(name, e)
    weights = [e["spec"][n] for n in parts] if e.get("kind") == "blend" else [1.0]
    prior = sum(GRADE_POINTS.get(T.voice_info(n)["grade"], 0) * w for n, w in zip(parts, weights)) / sum(weights)
    sc = 40 * float(np.clip((s["match"] - 0.85) / 0.12, 0, 1))
    sc += 25 * float(np.clip(s["sd"] / 3.5, 0, 1)) - max(0.0, s["sd"] - 5.0) * 5
    sc += 15 * max(0.0, 1 - abs(s["wps108"] - 3.5) / 1.0)
    sc += prior
    sc += 5 - (3 if s["peak"] > -0.5 else 0) - (2 if s["rms"] < -30 else 0)
    if not all(T.voice_info(n)["english"] for n in parts):
        sc = min(sc, 25.0)
    return round(max(sc, 0.0), 1)


def sex_of(name: str, e: dict, f0: float | None = None) -> float:
    """+1 female ... -1 male. A voice has its label; a blend is judged by its measured pitch (the main gender cue), not by interpolating
    the weights: 180 Hz and up reads female, 120 Hz and down male, 150 Hz in between."""
    if e.get("kind") == "blend" and f0:
        return float(np.clip((f0 - 150.0) / 30.0, -1.0, 1.0))
    return 1.0 if T.voice_info(name)["sex"] == "F" else -1.0


def pick_blends(scores: dict) -> list:
    """Blends worth auditioning, from what the single voices measured: the lead's example, cross-gender mixes of the best voices
    (the mix lands between the two pitches), same-sex timbre mixes, cross-accent mixes and the deepest / brightest pairs."""
    singles = []
    for n, e in scores.get("voices", {}).items():
        s = stats(e)
        if s and T.voice_info(n)["english"] and s["match"] >= 0.95:
            singles.append((n, score_of(n, e, s), s["f0"], T.voice_info(n)))
    best = lambda sex, acc=None: [x for x in sorted(singles, key=lambda x: -x[1]) if x[3]["sex"] == sex and (acc is None or x[0][0] == acc)]
    F, M = best("F"), best("M")
    specs = [{"af_heart": 0.6, "am_adam": 0.4}]
    if len(F) >= 3 and len(M) >= 3:
        for i in range(3):
            specs.append({F[i][0]: 0.6, M[i][0]: 0.4})
            specs.append({M[i][0]: 0.6, F[(i + 1) % 3][0]: 0.4})
        specs += [{F[0][0]: 0.5, F[1][0]: 0.5}, {F[0][0]: 0.5, F[2][0]: 0.5}, {M[0][0]: 0.5, M[1][0]: 0.5}, {M[0][0]: 0.5, M[2][0]: 0.5}]
        for sex, pool in (("F", F), ("M", M)):
            br = best(sex, "b")
            if br and pool and br[0][0] != pool[0][0]:
                specs.append({pool[0][0]: 0.5, br[0][0]: 0.5})
        low = min(M, key=lambda x: x[2])
        high = max(F, key=lambda x: x[2])
        if low[0] != M[0][0]:
            specs.append({M[0][0]: 0.5, low[0]: 0.5})
        if high[0] != F[0][0]:
            specs.append({F[0][0]: 0.5, high[0]: 0.5})
    seen, out = set(), []
    for s in specs:
        k = key_of(s)
        if k not in seen and len(s) == 2:
            seen.add(k)
            out.append(s)
    return out


def describe(rows: list) -> dict:
    """A short use note per entry from its measured numbers: liveliness (pitch spread), pace at speed 1.08 and pitch for its sex.
    A heuristic that sorts voices by what the numbers show; it is not a listening verdict."""
    notes = {}
    for r in rows:
        s, fem = r["s"], r["sex"] > 0
        lively, flat = s["sd"] >= 3.5, s["sd"] < 2.6
        fast, slow = s["wps108"] >= 3.65, s["wps108"] < 3.35
        pitch = ("bright " if s["f0"] >= 190 else "low " if s["f0"] < 160 else "") if fem else ("deep " if s["f0"] < 110 else "light " if s["f0"] >= 145 else "")
        if not r["english"]:
            note = "accented English only: for a character cameo, not narration"
        elif s["match"] < 0.95:
            note = "whisper struggles with it: check every take by ear"
        elif lively and fast:
            note = pitch + "punchy hype"
        elif lively:
            note = pitch + "expressive storyteller"
        elif flat and slow:
            note = pitch + "calm documentary"
        elif flat:
            note = pitch + ("dry techie" if not fem else "soft, clean explainer")
        elif fem and not fast:
            note = pitch + "warm friendly"
        elif slow:
            note = pitch + "calm explainer"
        elif fast:
            note = pitch + "brisk explainer"
        else:
            note = pitch + "steady explainer"
        if r["english"] and weak(r):
            note += " (weak training data)"
        notes[r["name"]] = note.strip()
    return notes


def grade_points(r: dict) -> float:
    """A read's training-data grade as points (C = 8): a voice's own, a blend's weighted mean over its voices."""
    parts = names_of(r["name"], r["e"])
    weights = [r["e"]["spec"][p] for p in parts] if r["kind"] == "blend" else [1.0]
    return sum(GRADE_POINTS.get(T.voice_info(p)["grade"], 0) * w for p, w in zip(parts, weights)) / sum(weights)


def weak(r: dict) -> bool:
    return grade_points(r) < (8 if r["kind"] == "voice" else 7)  # a voice below C; a blend whose voices average below that


def sex_class(r: dict) -> int:
    return 1 if r["sex"] >= 0.5 else (-1 if r["sex"] <= -0.5 else 0)  # female-sounding, male-sounding, or in between


def feature(r: dict, speed: float = 1.08) -> np.ndarray:
    """Where a read sits in 'one unit = clearly different' coordinates: sex (1.5 per step), pitch (3 semitones), pace at `speed` (0.4 words/s),
    liveliness (0.8 st of pitch spread), accent (British = 1.2)."""
    s, parts = r["s"], names_of(r["name"], r["e"])
    weights = [r["e"]["spec"][p] for p in parts] if r["kind"] == "blend" else [1.0]
    british = sum((p[0] == "b") * w for p, w in zip(parts, weights)) / sum(weights)
    return np.array([r["sex"] * 1.5, 12 * math.log2(s["f0"] / 150.0) / 3.0, (wps_at(s, speed) - 3.4) / 0.4, (s["sd"] - 3.0) / 0.8, british * 1.2])


def select_set(rows: list, k: int = 8) -> list:
    """k reads that sound as different as possible. Pool: English, whisper match >= 0.97, >= 3.0 words/s at speed 1.08 (a slower read cannot carry an
    energetic script), no weak training data (voices graded C or better; blends averaging C-), score >= 80. The set maximises the distance of its closest
    pair in feature() space, with the tempo each read would get from speed_ladder(): greedy farthest-point sets from every seed, the best few improved
    by single swaps; at most k/2 of one kind (female, male, cross-sex blend)."""
    pool = [r for r in rows if r["english"] and r["s"]["match"] >= 0.97 and r["s"]["wps108"] >= 3.0 and not weak(r) and r["score"] >= 80]
    if len(pool) < k:
        pool = [r for r in rows if r["english"] and r["s"]["match"] >= 0.95]
    cap = math.ceil(k / 2)
    balanced = lambda ch: all(sum(sex_class(r) == c for r in ch) <= cap for c in (-1, 0, 1))

    def quality(ch):
        sp = speed_ladder(ch)
        F = {r["name"]: feature(r, sp[r["name"]]) for r in ch}
        d = sorted(float(np.linalg.norm(F[a["name"]] - F[b["name"]])) for a, b in itertools.combinations(ch, 2))
        return (round(d[0], 2), round(sum(d[:6]), 2), sum(r["score"] for r in ch))  # closest pair first, then the few closest, then quality

    starts = []
    for seed in pool:
        chosen = [seed]
        while len(chosen) < k:
            ok = [r for r in pool if r not in chosen and balanced(chosen + [r])]
            if not ok:
                break
            chosen.append(max(ok, key=lambda r: min(float(np.linalg.norm(feature(r) - feature(c))) for c in chosen)))
        if len(chosen) == k:
            starts.append(chosen)
    if not starts:
        return sorted(pool, key=lambda r: -r["score"])[:k]
    best = None
    for ch in sorted(starts, key=quality, reverse=True)[:5]:
        improved = True
        while improved:
            improved = False
            for i in range(k):
                for cand in pool:
                    trial = ch[:i] + [cand] + ch[i + 1:]
                    if cand not in ch and balanced(trial) and quality(trial) > quality(ch):
                        ch, improved = trial, True
        if best is None or quality(ch) > quality(best):
            best = ch
    return best


def speed_ladder(chosen: list) -> dict:
    """Spread the tempo too: the calmer a pick, the slower its speed (0.97 .. 1.14), so pieces differ in pace as well as pitch."""
    order = sorted(chosen, key=lambda r: r["s"]["sd"] + (r["s"]["wps10"] - 3.0))
    n = len(order)
    return {r["name"]: round(0.97 + 0.17 * i / max(1, n - 1), 2) for i, r in enumerate(order)}


def refine_speeds(chosen: list, speeds: dict, reach: float = 0.06) -> dict:
    """Nudge each pick's speed (within +/-reach of its ladder speed, 0.95 .. 1.15) where that pulls the closest pairs further apart:
    two picks that sit near each other in pitch and accent then differ in tempo."""
    def quality(sp):
        F = {r["name"]: feature(r, sp[r["name"]]) for r in chosen}
        d = sorted(float(np.linalg.norm(F[a["name"]] - F[b["name"]])) for a, b in itertools.combinations(chosen, 2))
        return (round(d[0], 2), round(sum(d[:6]), 2))

    base, sp = dict(speeds), dict(speeds)
    improved = True
    while improved:
        improved = False
        for r in chosen:
            for cand in np.arange(base[r["name"]] - reach, base[r["name"]] + reach + 1e-9, 0.01):
                cand = round(float(cand), 2)
                trial = {**sp, r["name"]: cand}
                if 0.95 <= cand <= 1.15 and quality(trial) > quality(sp):
                    sp, improved = trial, True
    return sp


def wps_at(s: dict, speed: float) -> float:
    return s["wps10"] + (s["wps108"] - s["wps10"]) * (speed - 1.0) / 0.08


def report(scores: dict, out: Path) -> str:
    rows = []
    for kind, pool in (("voice", scores.get("voices", {})), ("blend", scores.get("blends", {}))):
        for n, e in pool.items():
            s = stats(e)
            if not s:
                continue
            parts = names_of(n, e)
            rows.append({"name": n, "kind": kind, "e": e, "s": s, "score": score_of(n, e, s), "sex": sex_of(n, e, s["f0"]),
                         "english": all(T.voice_info(p)["english"] for p in parts),
                         "group": (T.voice_info(n)["accent"] + " " + ("female" if T.voice_info(n)["sex"] == "F" else "male")) if kind == "voice" else "blend",
                         "grade": T.voice_info(n)["grade"] if kind == "voice" else "-"})
    notes = describe(rows)
    L = []
    w = L.append
    w("KOKORO VOICE CATALOG - energetic explainer narration")
    w("=" * 60)
    w("Test text (one take per sentence, read at speed 1.0 and 1.08, whisper base.en):")
    for t in scores.get("text", T.TEST):
        w(f'  "{t}"')
    w("Measured on this machine by analysis/voices_catalog.py (nothing was listened to). Columns:")
    w("  grade  hexgrad's own training-data grade (VOICES.md of Kokoro-82M): a prior, not a measurement.")
    w("  f0     median pitch in Hz (YIN tracker); sd = spread in semitones, the liveliness proxy (flat read ~1.5, lively ~3.5+).")
    w("         YIN counts only the frames it is sure about (20-55% of a take). A looser variant tried on 7 voices moved medians by <= 3.5% and")
    w("         spreads by <= 0.25 st, except am_santa (5.7 -> 5.0); af_nicole is breathy and barely trackable, so read its sd as a rough figure.")
    w("  w/s    spoken words per second of speech (silences between sentences excluded) at speed 1.0 / 1.08.")
    w("  match  worst of the two whisper letters-only similarities; peak = loudest sample of the raw read (dBFS).")
    w("  score  0-100: match 40, liveliness 25 (full from 3.5 st), pace at 1.08 15 (best 3.5 w/s), grade 15, level 5. Other-language voices are capped at 25.")
    w("")

    def table(items, title):
        w(title)
        w(f"{'#':>3} {'voice':<34}{'group':<26}{'grade':<6}{'f0 Hz':>6}{'sd st':>6}{'w/s 1.0':>8}{'1.08':>6}{'sec':>5}{'peak':>6}{'match':>6}{'score':>6}  use")
        for i, r in enumerate(sorted(items, key=lambda r: -r["score"]), 1):
            s = r["s"]
            nm = r["name"] if r["kind"] == "voice" else " + ".join(f"{k} {v:g}" for k, v in r["e"]["spec"].items())
            w(f"{i:>3} {nm:<34}{r['group']:<26}{r['grade']:<6}{s['f0']:6.0f}{s['sd']:6.1f}{s['wps10']:8.2f}{s['wps108']:6.2f}{s['dur108']:5.1f}{s['peak']:6.1f}{s['match']:6.2f}{r['score']:6.1f}  {notes[r['name']]}")
        w("")

    table([r for r in rows if r["kind"] == "voice"], "ALL VOICES, best first (other-language voices read English with an accent and are capped at 25)")
    table([r for r in rows if r["kind"] == "blend"], "BLENDS (style vectors mixed by weight: episode.json voice.blend), best first")

    chosen = select_set(rows)
    speeds = refine_speeds(chosen, speed_ladder(chosen))
    w("EIGHT PICKS FOR EIGHT PIECES - chosen to sound as different as possible (sex, pitch, pace, liveliness, accent)")
    w("Pool: English, whisper match >= 0.97, >= 3.0 words/s at 1.08, no weak training data (voices graded C or better, blends averaging C-), score >= 80.")
    w("Speeds are starting points: calmer reads get slower speeds, then each is nudged by up to 0.06 to pull close pairs apart in tempo; tune by +/-0.05 to land the script's length.")
    order = sorted(chosen, key=lambda r: (-r["sex"], r["s"]["f0"]))
    at = lambda r: np.array([r["sex"], 12 * math.log2(r["s"]["f0"] / 150.0), wps_at(r["s"], speeds[r["name"]])])
    fv = {r["name"]: feature(r, speeds[r["name"]]) for r in chosen}
    w(f"{'slot':>4} {'voice':<34}{'speed':>6}{'f0 Hz':>7}{'sd st':>6}{'w/s':>6}  {'use':<32}{'closest other pick (pitch / pace apart)':<54}episode.json voice block")
    for i, r in enumerate(order, 1):
        s, sp = r["s"], speeds[r["name"]]
        spec = r["e"]["spec"] if r["kind"] == "blend" else None
        block = (f'{{"engine": "kokoro", "blend": {json.dumps(spec)}, "speed": {sp}}}' if spec else f'{{"engine": "kokoro", "voice": "{r["name"]}", "speed": {sp}}}')
        nm = r["name"] if not spec else " + ".join(f"{k} {v:g}" for k, v in spec.items())
        o = min((c for c in order if c is not r), key=lambda c: float(np.linalg.norm(fv[c["name"]] - fv[r["name"]])))
        near = f"slot {order.index(o) + 1} ({abs(at(r)[1] - at(o)[1]):.1f} st / {abs(at(r)[2] - at(o)[2]):.2f} w/s" + (", other sex)" if (r["sex"] > 0) != (o["sex"] > 0) else ")")
        w(f"{i:>4} {nm:<34}{sp:6.2f}{s['f0']:7.0f}{s['sd']:6.1f}{wps_at(s, sp):6.2f}  {notes[r['name']]:<32}{near:<54}{block}")
    w("")
    dmin = min(float(np.linalg.norm(fv[a["name"]] - fv[b["name"]])) for a, b in itertools.combinations(chosen, 2))
    w(f"{sum(sex_class(r) == 1 for r in chosen)} female, {sum(sex_class(r) == -1 for r in chosen)} male and {sum(sex_class(r) == 0 for r in chosen)} cross-sex blend picks; the closest pair is {dmin:.2f} units apart "
      "(1 unit = a clear difference: 3 semitones of pitch, 0.4 words/s, 0.8 st of liveliness, 2/3 of a sex step; British vs American = 1.2).")
    w("")
    w("Reading the table: pick by the use note, then check ONE take by ear; the numbers rule out the bad reads (low match, erratic pitch), not the dull ones.")
    text = "\n".join(L) + "\n"
    text = text.encode("ascii", "replace").decode("ascii")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(text, encoding="utf-8")
    return text


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(T.ROOT / "analysis" / "voices.md"), help="where the table goes")
    ap.add_argument("--only", default="", help="comma-separated voices to audition (default: every voice)")
    ap.add_argument("--no-blends", action="store_true")
    ap.add_argument("--blends-only", action="store_true")
    ap.add_argument("--report-only", action="store_true", help="rebuild the table from the saved scores")
    ap.add_argument("--threads", type=int, default=0)
    args = ap.parse_args()
    if not args.report_only:
        if os.nice(0) < 10:
            os.nice(10 - os.nice(0))  # one TTS job on a shared machine: never above nice 10
        scores = T.load_scores()
        scores["text"], scores["speeds"] = list(T.TEST), list(SPEEDS)
        kokoro, wm = T.load_kokoro(args.threads or None), T.load_whisper(args.threads or None)
        only = {x for x in args.only.split(",") if x}
        if not args.blends_only:
            run_audition(kokoro, wm, scores, only=only, blends=False)
        if not args.no_blends and not only:
            run_audition(kokoro, wm, scores, singles=False)
    scores = T.load_scores()
    print(report(scores, Path(args.out).expanduser()))
    return 0


if __name__ == "__main__":
    sys.exit(main())
