"""Voice bake-off: which Kokoro voice, blend and speed reads THIS script best, decided by numbers (nobody listens).

    ~/hermes-run/venv-media/bin/python analysis/bakeoff.py <script.json> [--lines 0-4] [--out ~/hermes-run/batch/voices/<pair>]
        [--candidates "af_kore@1.08,am_michael:0.5+am_onyx:0.5@1.03"] [--exclude af_heart,bm_fable] [--target 105]

It takes the sentences of the chosen lines (0-based, inclusive; at most --max-words words) and reads them with candidate voices (one take per sentence, as
tts_kokoro.py makes them), measures the reads and ranks the candidates. Three passes keep it near 10 minutes on a loaded machine: (1) every candidate reads the
first --screen-words (36) words; (2) the best --finalists (3) read the whole sample; (3) the best --refine (1) finalist is read again at speed -0.06 and
+0.06 (speeds stay in 0.95-1.10). It takes the machine-wide TTS lock itself (analysis/voicelock.py: it waits its turn behind other voice jobs, wrapping it
in flock is harmless, --no-lock skips it) and runs at nice 10 on cores 4-6 ($TTS_CORES), so call it plainly. Writes into --out: ranking.json (everything),
summary.md (the tables, the recommendation, the weights), cache/ (one file per read: a rerun with the same text costs nothing and needs no lock).

Candidates: --candidates "NAME[:WEIGHT][+NAME[:WEIGHT]][@SPEED],...", default the POOL below (eight well-separated voices and blends and two plain ones, best
catalogue score first), --exclude drops voices already given to another piece. --budget-min (9) stops starting new reads after that many minutes of work
(the lock wait does not count) and ranks what is done; the outputs are rewritten after every read, so an interrupted run still leaves a ranking.

Metrics per candidate (tts_kokoro.py's own measuring code, YIN pitch, faster-whisper base.en, BS.1770 loudness from qa_audio.py):
  match       whisper letters-only similarity of every take with its sentence (the script's "fix" map applied): mean and worst take
  f0          median / mean pitch (Hz), p10-p90 range and spread in semitones, over the voiced frames of all takes
  pace        words per second of take length (silences inside takes included), and its variation (std/mean) over the takes with >= 4 words
  pauses      silences >= 0.1 s inside takes (frames 30 dB under the take's level): count, median, longest, against the commas the text has
  crest, lra  raw peak above the speech level (dB: a peaky voice ends up quieter once normalised; any sample >= 0.999 is flagged clipped), loudness range (LU)
  centroid    median spectral centroid of the speech frames (brightness), Hz
  est_s       the whole script's length with this voice: words x seconds per word measured + lead, sentence/line gaps and tail (from the episode.json
              next to the script, else the defaults) - without the padding voice.snap adds (a few percent)
Score (0-100) = 100 x sum(weight x component), every component in 0..1 (WEIGHTS and the formulas are in score_parts(); summary.md repeats them).
With --target SEC a duration-fit component (est_s inside +-4% of SEC is full marks, zero beyond -15% / +15%) takes 10% and the others scale to 90%.
The training_prior component is hexgrad's own grade of each voice's training data (a prior, not a measurement): no naturalness predictor (UTMOS,
DNSMOS) is installed on this machine, so it is the only naturalness term and carries only 8%.
"""
import argparse, difflib, hashlib, json, math, os, re, sys, time
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

VERSION = 2
CORES = os.environ.get("TTS_CORES", "4-6")
SPEED_MIN, SPEED_MAX = 0.95, 1.10

WEIGHTS = {"intelligibility": 0.30, "liveliness": 0.20, "pace": 0.12, "pace_variation": 0.06, "pauses": 0.10, "crest": 0.04, "loudness_range": 0.05,
           "brightness": 0.05, "training_prior": 0.08}
DURATION_WEIGHT = 0.10
GRADE_SCORE = {"A": 1.0, "A-": 0.95, "B+": 0.88, "B": 0.85, "B-": 0.80, "C+": 0.68, "C": 0.60, "C-": 0.52, "D+": 0.45, "D": 0.40, "D-": 0.30, "F+": 0.20}

# the eight picks of ~/hermes-run/batch/voices.md (speeds clamped to 0.95-1.10) and two plain baselines; best catalogue score first, so a budget cut drops the weakest priors
POOL = ["af_heart@1.05", "af_kore@1.08", "am_michael@1.04", "am_fenrir@1.08", "bm_fable@1.03", "af_heart:0.5+bf_alice:0.5@1.08",
        "bf_emma@0.97", "am_michael:0.5+am_onyx:0.5@1.03", "bm_george:0.6+af_heart:0.4@0.97", "am_michael:0.5+bm_george:0.5@0.98"]


# ---------------------------------------------------------------- candidates
def parse_candidate(s: str, default_speed: float) -> dict:
    s = s.strip()
    speed = default_speed
    if "@" in s:
        s, sp = s.rsplit("@", 1)
        speed = float(sp)
    spec = {}
    for part in (p for p in s.split("+") if p.strip()):
        name, _, w = part.strip().partition(":")
        spec[name.strip()] = float(w) if w else 1.0
    if not spec:
        raise SystemExit(f"empty candidate {s!r}")
    return {"spec": spec, "speed": round(min(SPEED_MAX, max(SPEED_MIN, speed)), 3)}


def label(spec: dict) -> str:
    total = sum(spec.values())
    return next(iter(spec)) if len(spec) == 1 else " + ".join(f"{n} {w / total:g}" for n, w in spec.items())


def episode_voice(spec: dict) -> dict:
    """The episode.json `voice` keys (without speed) for a candidate."""
    if len(spec) == 1:
        return {"voice": next(iter(spec))}
    total = sum(spec.values())
    return {"blend": {n: round(w / total, 3) for n, w in spec.items()}}


def prior_of(spec: dict, T) -> float:
    total = sum(spec.values())
    return sum(GRADE_SCORE.get(T.voice_info(n)["grade"], 0.3) * w / total for n, w in spec.items())


def female_share(spec: dict, T) -> float:
    total = sum(spec.values())
    return sum((1.0 if T.voice_info(n)["sex"] == "F" else 0.0) * w / total for n, w in spec.items())


def key_of(c: dict, sents: list, extra: tuple) -> str:
    blob = json.dumps({"v": VERSION, "spec": c["spec"], "speed": c["speed"], "text": [s[2] for s in sents], "extra": extra}, sort_keys=True)
    return hashlib.sha1(blob.encode()).hexdigest()[:14]


# ---------------------------------------------------------------- measuring
def pause_runs(a: np.ndarray, sr: int, T, rel_db: float = 30.0, min_s: float = 0.10) -> list:
    """Lengths (s) of the silences inside a take: runs of 10 ms frames more than rel_db under the take's level, not touching its ends."""
    d = T.db10(a, sr)
    if len(d) < 10:
        return []
    quiet = d < T.ref_level(a, sr) - rel_db
    out, i, n = [], 0, len(quiet)
    while i < n:
        if quiet[i]:
            j = i
            while j < n and quiet[j]:
                j += 1
            if i > 0 and j < n and (j - i) * 0.01 >= min_s:
                out.append(round((j - i) * 0.01, 2))
            i = j
        else:
            i += 1
    return out


def f0_summary(tracks: list) -> dict:
    from scipy.signal import medfilt

    f0 = np.concatenate(tracks) if tracks else np.zeros(0)
    v = f0[~np.isnan(f0)]
    if len(v) < 30:
        return {"f0_med": None, "f0_mean": None, "f0_p10": None, "f0_p90": None, "f0_range_st": None, "f0_sd_st": None, "f0_var_st2": None, "voiced": int(len(v))}
    st = 12 * np.log2(v / np.median(v))
    v = v[np.abs(st - medfilt(st, 9)) < 4]  # one-frame glitches and octave jumps out, as tts_kokoro.f0_stats does
    st = 12 * np.log2(v / np.median(v))
    p10, p90 = np.percentile(v, 10), np.percentile(v, 90)
    return {"f0_med": round(float(np.median(v)), 1), "f0_mean": round(float(v.mean()), 1), "f0_p10": round(float(p10), 1), "f0_p90": round(float(p90), 1),
            "f0_range_st": round(float(12 * np.log2(p90 / p10)), 2), "f0_sd_st": round(float(st.std()), 2), "f0_var_st2": round(float(st.var()), 2), "voiced": int(len(v))}


def centroid_hz(y: np.ndarray, sr: int):
    n, hop = 512, sr // 100
    if len(y) < n + hop:
        return None
    fr = np.lib.stride_tricks.sliding_window_view(y.astype(np.float64), n)[::hop] * np.hanning(n)
    lvl = 10 * np.log10((fr ** 2).mean(1) + 1e-12)
    fr = fr[lvl > np.percentile(lvl, 99) - 30]
    if not len(fr):
        return None
    mag = np.abs(np.fft.rfft(fr, axis=1))
    f = np.fft.rfftfreq(n, 1.0 / sr)
    band = (f >= 100) & (f <= 8000)
    return round(float(np.median((mag[:, band] * f[band]).sum(1) / (mag[:, band].sum(1) + 1e-12))), 0)


def lra_of(joined: np.ndarray, sr: int):
    try:
        import qa_audio
        from scipy.signal import resample_poly

        x48 = resample_poly(joined.astype(np.float64), 48000 // math.gcd(48000, sr), sr // math.gcd(48000, sr))
        ld = qa_audio.loudness(x48[None, :])
        return None if ld["lra"] is None else round(float(ld["lra"]), 2), None if ld["lufs"] is None else round(float(ld["lufs"]), 2)
    except Exception:  # noqa: BLE001
        return None, None


def hear_chunks(wm, takes: list, sr: int, gap: float = 1.0, limit: float = 26.0) -> list:
    """What whisper hears in every take, with few whisper calls (each call costs a whole 30 s window): the takes go into chunks of up to `limit` seconds
    with `gap` seconds of silence in front of each, whisper writes the chunk with word times, and every word goes to the take whose span holds it."""
    from scipy.signal import resample_poly

    chunks, cur, t = [], [], 0.0
    for i, tk in enumerate(takes):
        d = len(tk["a"]) / sr + gap
        if cur and t + d > limit:
            chunks.append(cur)
            cur, t = [], 0.0
        cur.append(i)
        t += d
    if cur:
        chunks.append(cur)
    heard = [""] * len(takes)
    for idxs in chunks:
        pieces, spans, pos = [], {}, 0.0
        for i in idxs:
            n = len(takes[i]["a"]) / sr
            pieces += [np.zeros(int(gap * sr), np.float32), takes[i]["a"]]
            spans[i] = (pos + gap, pos + gap + n)
            pos += gap + n
        a16 = resample_poly(np.concatenate(pieces), 16000, sr).astype(np.float32)
        segs, _ = wm.transcribe(a16, language="en", beam_size=1, condition_on_previous_text=False, word_timestamps=True)
        for s in segs:
            for w in s.words or []:
                mid = (w.start + w.end) / 2
                i = min(spans, key=lambda k: max(spans[k][0] - mid, mid - spans[k][1], 0.0))
                heard[i] += w.word
    return [h.strip() for h in heard]


def read_candidate(kokoro, wm, c: dict, sents: list, extra: tuple, T, gaps: dict, all_words: int, n_all_sents: int, n_all_lines: int) -> dict:
    spec = c["spec"]
    voice = next(iter(spec)) if len(spec) == 1 else T.blend_style(kokoro, spec)
    lang = T.lang_for(max(spec, key=spec.get))
    takes, peak, clipped = [], 0.0, False
    t0 = time.time()
    for li, si, text in sents:
        raw, sr = kokoro.create(text, voice=voice, speed=c["speed"], lang=lang)
        raw = np.asarray(raw, np.float32)
        peak = max(peak, float(np.abs(raw).max()))
        clipped = clipped or bool((np.abs(raw) >= 0.999).any())
        a = T.trim(raw, sr)
        takes.append({"li": li, "si": si, "text": text, "a": a, "words": len(T.words(text)), "dur": len(a) / sr, "pauses": pause_runs(a, sr, T),
                      "punct": len(re.findall(r"[,;:\u2013\u2014]|\.\.\.", text.rstrip(".?! ")))})
    t_syn = time.time() - t0
    t0 = time.time()
    for tk, heard in zip(takes, hear_chunks(wm, takes, T.SR)):
        tk["heard"] = heard
        tk["match"] = difflib.SequenceMatcher(a=T.letters(tk["text"], extra), b=T.letters(heard, extra), autojunk=False).ratio()
    t_asr = time.time() - t0
    sr = T.SR
    dur = sum(t["dur"] for t in takes)
    words = sum(t["words"] for t in takes)
    long_takes = [t for t in takes if t["words"] >= 4]
    rates = [t["words"] / t["dur"] for t in long_takes if t["dur"] > 0]
    cv = float(np.std(rates) / np.mean(rates)) if len(rates) >= 3 else None
    pauses = [p for t in takes for p in t["pauses"]]
    joined = np.concatenate([np.concatenate([np.zeros(int(0.3 * sr), np.float32), t["a"]]) for t in takes])
    lra, lufs = lra_of(joined, sr)
    d = T.db10(joined, sr)
    speech = d[d > T.ref_level(joined, sr) - 34]
    rms_db = float(10 * np.log10(np.mean(10 ** (speech / 10)))) if len(speech) else -99.0
    peak_db = 20 * math.log10(peak + 1e-9)
    spw = dur / max(1, words)
    est = all_words * spw + gaps["lead"] + (n_all_sents - n_all_lines) * gaps["sentence_gap"] + max(0, n_all_lines - 1) * gaps["line_gap"] + gaps["tail"]
    m = {"match_mean": round(float(np.mean([t["match"] for t in takes])), 4), "match_min": round(float(min(t["match"] for t in takes)), 4),
         **f0_summary([T.f0_track(t["a"], sr) for t in takes]),
         "pace_wps": round(words / dur, 3), "pace_cv": None if cv is None else round(cv, 3),
         "pause_n": len(pauses), "pause_median": round(float(np.median(pauses)), 2) if pauses else 0.0, "pause_max": round(max(pauses), 2) if pauses else 0.0,
         "pause_expected": sum(t["punct"] for t in takes),
         "peak_db": round(peak_db, 1), "clipped": clipped, "rms_db": round(rms_db, 1), "crest_db": round(peak_db - rms_db, 1), "lra": lra, "lufs": lufs,
         "centroid_hz": centroid_hz(joined, sr), "dur_s": round(dur, 2), "est_s": round(est, 1), "synth_s": round(t_syn, 1), "asr_s": round(t_asr, 1),
         "rtf": round(t_syn / max(dur, 1e-6), 2)}
    m["takes"] = [{"line": t["li"], "sentence": t["si"], "words": t["words"], "dur": round(t["dur"], 2), "match": round(t["match"], 3), "pauses": t["pauses"],
                   **({"text": t["text"], "heard": t["heard"]} if t["match"] < 0.97 else {})} for t in takes]
    return m


# ---------------------------------------------------------------- scoring
def trap(x, a, b, c, d) -> float:
    """0 up to a, rising to 1 at b, 1 until c, falling to 0 at d; 0.5 when x was not measurable."""
    if x is None:
        return 0.5
    if x <= a or x >= d:
        return 0.0
    return (x - a) / (b - a) if x < b else (1.0 if x <= c else (d - x) / (d - c))


def clip01(x: float) -> float:
    return max(0.0, min(1.0, x))


def score_parts(m: dict, prior: float, target) -> dict:
    """The components of the score, each 0..1 (the weights are in WEIGHTS; the formulas are these lines)."""
    expected = m["pause_expected"]
    tol = 0.35 * expected + 1
    fit = clip01(1 - max(0.0, abs(m["pause_n"] - expected) - tol) / (expected + 3))
    parts = {
        "intelligibility": 0.7 * clip01((m["match_mean"] - 0.88) / 0.11) + 0.3 * clip01((m["match_min"] - 0.70) / 0.23),
        "liveliness": 0.5 * trap(m["f0_range_st"], 3.0, 7.0, 11.0, 15.0) + 0.5 * trap(m["f0_sd_st"], 1.5, 3.0, 4.5, 6.0),
        "pace": trap(m["pace_wps"], 2.3, 2.9, 3.5, 4.1),
        "pace_variation": trap(m["pace_cv"], 0.015, 0.05, 0.15, 0.30),
        "pauses": 0.6 * clip01((0.90 - m["pause_max"]) / 0.45) + 0.4 * fit,
        "crest": trap(m["crest_db"], 10, 13, 19, 25),
        "loudness_range": trap(m["lra"], 0.8, 2.0, 5.5, 9.0),
        "brightness": trap(m["centroid_hz"], 800, 1250, 2000, 2800),
        "training_prior": prior,
    }
    if target:
        parts["duration_fit"] = trap(m["est_s"], 0.85 * target, 0.96 * target, 1.04 * target, 1.15 * target)
    return {k: round(v, 3) for k, v in parts.items()}


def total_score(parts: dict) -> float:
    w = dict(WEIGHTS)
    if "duration_fit" in parts:
        w = {k: v * (1 - DURATION_WEIGHT) for k, v in w.items()}
        w["duration_fit"] = DURATION_WEIGHT
    return round(100 * sum(w[k] * parts[k] for k in w), 1)


def use_tag(m: dict) -> str:
    wps, rng, med = m["pace_wps"], m["f0_range_st"] or 0, m["f0_med"] or 0
    if wps >= 3.7 and rng >= 7.5:
        return "punchy hype"
    if wps <= 3.3 and (med <= 140 or rng < 6):
        return "calm documentary"
    if rng < 5.5:
        return "dry techie"
    if rng >= 6.5 and (m["centroid_hz"] or 0) <= 2300 or med >= 170:
        return "warm friendly"
    return "steady explainer"


def distance(a: dict, b: dict) -> float:
    """Units of 'clearly different': 3 semitones of pitch, 0.4 words/s, 0.8 st of liveliness, two thirds of a sex step."""
    st = abs(12 * math.log2((a["f0_med"] or 150) / (b["f0_med"] or 150)))
    return math.sqrt((st / 3) ** 2 + (abs(a["pace_wps"] - b["pace_wps"]) / 0.4) ** 2 + (abs((a["f0_sd_st"] or 0) - (b["f0_sd_st"] or 0)) / 0.8) ** 2
                     + (abs(a["female"] - b["female"]) * 1.5) ** 2)


# ---------------------------------------------------------------- reporting
def rank_rows(rows: list) -> list:
    rows.sort(key=lambda r: -r["score"])
    for i, r in enumerate(rows, 1):
        r["rank"] = i
    return rows


def table(L: list, rows: list) -> None:
    L += [f"{'#':>2} {'candidate':<32}{'spd':>5}{'score':>6}{'match':>7}{'worst':>6}{'f0':>5}{'rng':>5}{'sd':>5}{'w/s':>5}{'cv':>5}{'pz n/med/max':>13}{'lra':>5}{'cent':>6}{'est s':>6}  use",
          "-" * 140]
    for r in rows:
        m = r["metrics"]
        L.append(f"{r['rank']:>2} {r['label']:<32}{r['speed']:>5.2f}{r['score']:>6.1f}{m['match_mean']:>7.3f}{m['match_min']:>6.2f}{m['f0_med'] or 0:>5.0f}{m['f0_range_st'] or 0:>5.1f}"
                 f"{m['f0_sd_st'] or 0:>5.1f}{m['pace_wps']:>5.2f}{(m['pace_cv'] if m['pace_cv'] is not None else 0):>5.2f}"
                 f"{m['pause_n']:>5}/{m['pause_median']:.2f}/{m['pause_max']:.2f}{(m['lra'] if m['lra'] is not None else 0):>5.1f}{m['centroid_hz'] or 0:>6.0f}{m['est_s']:>6.0f}  {r['use']}")


def write_outputs(out: Path, ctx: dict, screen: list, final: list, skipped: list, elapsed: float) -> None:
    """ranking.json and summary.md from the first pass (`screen`: every candidate, a short sample) and the second (`final`: the best of them, the whole sample)."""
    rank_rows(screen)
    rank_rows(final)
    done = {(r["label"], r["speed"]) for r in final}
    field = final + [r for r in screen if (r["label"], r["speed"]) not in done]  # finalists first, then the candidates only the first pass saw
    alternates, chosen = [], field[:1]
    for r in field[1:]:
        if len(alternates) < 3 and all(distance(r["metrics"] | {"female": r["female"]}, x["metrics"] | {"female": x["female"]}) >= 1.0 for x in chosen):
            alternates.append(r)
            chosen.append(r)
    best = field[0] if field else None

    def rec(r):
        return {"candidate": r["label"], "speed": r["speed"], "score": r["score"], "use": r["use"], "episode_voice": r["episode_voice"],
                "pass": "full sample" if (r["label"], r["speed"]) in done else "first pass only"}

    strip = lambda rows: [{k: v for k, v in r.items() if k != "female"} for r in rows]
    doc = {**ctx, "elapsed_s": round(elapsed, 1), "weights": {**WEIGHTS, "duration_fit(--target)": DURATION_WEIGHT}, "skipped": skipped,
           "recommended": rec(best) if best else None, "alternates_distinct": [rec(r) for r in alternates], "final": strip(final), "screen": strip(screen)}
    (out / "ranking.json").write_text(json.dumps(doc, indent=1), encoding="utf-8")
    L = [f"VOICE BAKE-OFF  {ctx['script']}  lines {ctx['lines']}", "=" * 100,
         f"{len(screen)} candidates read on the first {ctx['screen_words']} words, {len(final)} reads of the full sample ({ctx['sample_words']} words, {len(ctx['sentences'])} sentences); "
         f"{elapsed / 60:.1f} min of reading" + (f"; not run (time budget): {', '.join(skipped)}" if skipped else "")]
    if final:
        L += ["", f"FINAL: the best of the first pass, and their speed variants, on the full sample", ""]
        table(L, final)
    if screen:
        L += ["", f"FIRST PASS: every candidate on the first {ctx['screen_words']} words (scores are comparable within this table only)", ""]
        table(L, screen)
    L += ["", "columns: match = mean whisper letters similarity of the takes, worst = the worst take; f0 = median Hz; rng = p10-p90 pitch range (st); sd = pitch spread (st);",
          "w/s = words per second of take; cv = pace variation over takes; pz = silences >= 0.1 s inside takes (count / median s / longest s); lra = loudness range (LU);",
          "cent = spectral centroid (Hz); est s = this voice's whole-script length before voice.snap padding."]
    if best:
        L += ["", "RECOMMENDED: " + f"{best['label']} at speed {best['speed']} (score {best['score']}, {best['use']}; {rec(best)['pass']})",
              "  episode.json voice: " + json.dumps({"engine": "kokoro", **best["episode_voice"], "speed": best["speed"]}),
              "  components: " + ", ".join(f"{k} {v:.2f}" for k, v in best["parts"].items())]
        if alternates:
            L += ["", "CLEARLY DIFFERENT ALTERNATES (pitch / pace / liveliness / sex at least one unit apart from the pick and each other), for when the pick is taken:"]
            for r in alternates:
                L.append(f"  {r['label']} at {r['speed']}  score {r['score']} ({rec(r)['pass']})  {r['use']}  " + json.dumps({"engine": "kokoro", **r["episode_voice"], "speed": r["speed"]}))
        per_voice = {}
        for r in final:
            per_voice.setdefault(r["label"], []).append(r)
        multi = {k: v for k, v in per_voice.items() if len(v) > 1}
        if multi:
            L += ["", "SPEED VARIANTS (score at each speed, full sample):"]
            for k, v in multi.items():
                L.append(f"  {k}: " + ", ".join(f"{r['speed']:.2f} -> {r['score']}" for r in sorted(v, key=lambda r: r["speed"])))
        bad = [(r, t) for r in field[:3] for t in r["metrics"]["takes"] if "heard" in t]
        if bad:
            L += ["", "TAKES THAT DID NOT MATCH (top three candidates):"]
            for r, t in bad[:8]:
                L.append(f"  {r['label']} @{r['speed']} line {t['line']}.{t['sentence']} match {t['match']}: said {t['text'][:70]!r} heard {t['heard'][:70]!r}")
    w = ", ".join(f"{k} {v:.2f}" for k, v in WEIGHTS.items())
    L += ["", f"SCORE = 100 x sum(weight x component), weights: {w}" + (f"; duration_fit {DURATION_WEIGHT} (others x {1 - DURATION_WEIGHT:.2f}) for --target {ctx['target']} s" if ctx["target"] else ""),
          "  intelligibility 0.7 x (match - 0.88)/0.11 + 0.3 x (worst take - 0.70)/0.23 | liveliness: half pitch range (full 7-11 st), half spread (full 3.0-4.5 st) |",
          "  pace: full 2.9-3.5 w/s (script words per second of take, pauses inside included) | pace_variation: full cv 0.05-0.15 | pauses: 0.6 x (0.90 - longest)/0.45 + 0.4 x fit to the commas the text has | crest: full 13-19 dB |",
          "  loudness_range: full 2-5.5 LU | brightness: full 1.25-2.0 kHz centroid | training_prior: hexgrad's grade of the voice's training data (A = 1 ... F+ = 0.2).",
          "No listening and no naturalness predictor: the numbers rule out the bad reads and rank the rest; check one take by ear when it matters."]
    (out / "summary.md").write_text("\n".join(L) + "\n", encoding="utf-8")


# ---------------------------------------------------------------- main
def parse_lines(sel: str, n: int) -> list:
    if sel.strip().lower() == "all":
        return list(range(n))
    out = []
    for part in sel.split(","):
        a, _, b = part.strip().partition("-")
        out += list(range(int(a), int(b or a) + 1))
    return [i for i in out if 0 <= i < n]


def take_the_lock(args) -> bool:
    """The machine-wide TTS lock (waits for another voice job; False when an ancestor holds it or --no-lock), nice 10 and the bake-off's cores."""
    if args.no_lock:
        return False
    import voicelock

    took = voicelock.acquire(args.lock_wait)
    if (os.cpu_count() or 1) >= 7:
        voicelock.pin(CORES)
    os.environ.setdefault("KOKORO_THREADS", "3")
    return took


def main() -> int:
    ap = argparse.ArgumentParser(description="voice bake-off for one script (see the module docstring)")
    ap.add_argument("script", nargs="?", help="script.json")
    ap.add_argument("--lines", default="0-4", help="0-based inclusive line range(s), e.g. 0-4 or 0-2,5 or all (default 0-4)")
    ap.add_argument("--out", help="output folder (default ~/hermes-run/batch/voices/<script's folder name>)")
    ap.add_argument("--candidates", help='comma-separated "NAME[:W][+NAME[:W]][@SPEED]" (default: the built-in pool)')
    ap.add_argument("--exclude", default="", help="comma-separated voice names to leave out (a candidate containing one is dropped)")
    ap.add_argument("--speed", type=float, default=1.04, help="speed of candidates written without @SPEED")
    ap.add_argument("--screen-words", type=int, default=36, help="first pass: every candidate reads only the first lines up to this many words (about 12 s of speech)")
    ap.add_argument("--finalists", type=int, default=3, help="second pass: the best N candidates of the first pass read the whole sample")
    ap.add_argument("--refine", type=int, default=1, help="third pass: the best N finalists read the whole sample again at speed -/+ --refine-step (0 = off)")
    ap.add_argument("--refine-step", type=float, default=0.06)
    ap.add_argument("--budget-min", type=float, default=9.0, help="start no new read after this many minutes of work (the lock wait does not count)")
    ap.add_argument("--max-words", type=int, default=100, help="stop adding lines to the sample after this many words (about 30 s of speech; keeps a run under ~10 min)")
    ap.add_argument("--target", type=float, help="the length (s) the finished voiceover should have: adds a duration-fit component")
    ap.add_argument("--threads", type=int, help="onnxruntime and whisper threads (default $KOKORO_THREADS or 3)")
    ap.add_argument("--fresh", action="store_true", help="ignore cached results")
    ap.add_argument("--cached-only", action="store_true", help="read nothing new: rank the cached reads again (after a change of weights; needs no lock)")
    ap.add_argument("--no-lock", action="store_true", help="do not wrap in flock / nice / taskset")
    ap.add_argument("--lock-wait", type=float, default=21600, help="seconds to wait for the voice lock")
    ap.add_argument("--list-pool", action="store_true", help="print the default candidates and exit")
    ap.add_argument("--dry-run", action="store_true", help="print the sample and the plan and exit")
    args = ap.parse_args()
    if args.list_pool:
        print("\n".join(POOL))
        return 0
    if not args.script:
        ap.error("script.json is required")
    script_path = Path(args.script).expanduser().resolve()
    spec = json.loads(script_path.read_text(encoding="utf-8"))
    lines = spec["lines"]
    chosen, words_so_far = [], 0
    import tts_kokoro as T

    for li in parse_lines(args.lines, len(lines)):
        n = sum(len(T.words(s)) for s in (lines[li].get("say") or [lines[li]["text"]]))
        if chosen and words_so_far + n > args.max_words:
            break
        chosen.append(li)
        words_so_far += n
    sents = [(li, si, text) for li in chosen for si, text in enumerate(lines[li].get("say") or [lines[li]["text"]])]
    screen_lines, n_screen = [], 0  # the first pass reads only the first lines of the sample
    for li in chosen:
        if screen_lines and n_screen >= args.screen_words:
            break
        screen_lines.append(li)
        n_screen += sum(len(T.words(s)) for s in (lines[li].get("say") or [lines[li]["text"]]))
    sents_screen = [s for s in sents if s[0] in screen_lines]
    extra = tuple((str(k).lower(), str(v).lower()) for k, v in (spec.get("fix") or {}).items())
    all_sents = [s for l in lines for s in (l.get("say") or [l["text"]])]
    ep_json = script_path.with_name("episode.json")
    v = (json.loads(ep_json.read_text(encoding="utf-8")).get("voice") or {}) if ep_json.exists() else {}
    gaps = {"lead": float(v.get("lead", 0.25)), "sentence_gap": float(v.get("sentence_gap", 0.26)), "line_gap": float(v.get("line_gap", 0.4)), "tail": float(v.get("tail", 0.9))}
    all_words = sum(len(T.words(s)) for s in all_sents)
    exclude = {x.strip() for x in args.exclude.split(",") if x.strip()}
    cands = [parse_candidate(s, args.speed) for s in (args.candidates.split(",") if args.candidates else POOL)]
    cands = [c for c in cands if not (set(c["spec"]) & exclude)]
    out = Path(args.out).expanduser() if args.out else Path("~/hermes-run/batch/voices").expanduser() / script_path.parent.name
    print(f"sample: lines {chosen[0]}-{chosen[-1]} = {len(sents)} sentences, {words_so_far} words (about {words_so_far / 3.3:.0f} s of speech); script has {all_words} words in {len(lines)} lines;"
          f" {len(cands)} candidates{f' (excluding {sorted(exclude)})' if exclude else ''}; output {out}", flush=True)
    if args.dry_run:
        for c in cands:
            print(f"  {label(c['spec'])} @{c['speed']}")
        return 0
    out.mkdir(parents=True, exist_ok=True)
    (out / "cache").mkdir(exist_ok=True)
    two_passes = len(sents_screen) < len(sents)
    ctx = {"script": str(script_path), "lines": f"{chosen[0]}-{chosen[-1]}", "sample_words": words_so_far, "screen_words": n_screen if two_passes else words_so_far,
           "target": args.target, "version": VERSION, "sentences": [{"line": li, "sentence": si, "text": t} for li, si, t in sents], "script_words": all_words, "gaps": gaps}
    t_start = time.time()
    work = 0.0  # seconds spent reading (holding the lock): the budget counts this, not the waiting
    kokoro, wm = None, None
    screen, final, skipped = [], [], []

    def run(c: dict, sample: list, into: list, cap: float = 1.0) -> bool:
        """One read (or a cached one); `cap` is the share of --budget-min after which this pass starts no new read."""
        nonlocal kokoro, wm, work
        name = f"{label(c['spec'])} @{c['speed']}"
        cache = out / "cache" / (key_of(c, sample, extra) + ".json")
        if cache.exists() and not args.fresh:
            r = json.loads(cache.read_text(encoding="utf-8"))
            note = "cached"
        else:
            if args.cached_only or work / 60 > args.budget_min * cap:
                skipped.append(name)
                return False
            took = take_the_lock(args)  # one read at a time under the lock: the other voice jobs of the machine get their turn between two reads
            try:
                t0 = time.time()
                if kokoro is None:
                    kokoro, wm = T.load_kokoro(args.threads), T.load_whisper(args.threads)
                m = read_candidate(kokoro, wm, c, sample, extra, T, gaps, all_words, len(all_sents), len(lines))
            finally:
                if took:
                    import voicelock

                    voicelock.release()
            work += time.time() - t0
            r = {"label": label(c["spec"]), "speed": c["speed"], "spec": c["spec"], "episode_voice": episode_voice(c["spec"]), "metrics": m,
                 "prior": round(prior_of(c["spec"], T), 3), "female": round(female_share(c["spec"], T), 2), "use": use_tag(m)}
            cache.write_text(json.dumps(r), encoding="utf-8")
            note = f"{time.time() - t0:.0f}s, rtf {m['rtf']}"
        r["parts"] = score_parts(r["metrics"], r["prior"], args.target)
        r["score"] = total_score(r["parts"])
        r["use"] = use_tag(r["metrics"])
        into[:] = [x for x in into if not (x["label"] == r["label"] and x["speed"] == r["speed"])] + [r]
        m = r["metrics"]
        print(f"[{'final' if into is final else 'screen'} {len(into)}] {name}: score {r['score']} match {m['match_mean']:.3f} (worst {m['match_min']:.2f}) f0 {m['f0_med']} Hz "
              f"range {m['f0_range_st']} st pace {m['pace_wps']} w/s pauses {m['pause_n']} (max {m['pause_max']}) est {m['est_s']:.0f}s  [{note}]", flush=True)
        write_outputs(out, ctx, screen, final, skipped, work)
        return True

    for c in cands:  # pass 1: every candidate on the first lines
        run(c, sents_screen, screen, cap=0.55 if two_passes else 1.0)  # the first pass keeps 45% of the budget for the finalists
    if two_passes and screen:  # pass 2: the best of them on the whole sample
        for r in sorted(screen, key=lambda r: -r["score"])[: args.finalists]:
            run({"spec": r["spec"], "speed": r["speed"]}, sents, final)
    elif screen:
        final[:] = [dict(r) for r in screen]
    if args.refine and final:  # pass 3: speed variants of the best finalists
        for r in sorted(final, key=lambda r: -r["score"])[: args.refine]:
            for dv in (-args.refine_step, args.refine_step):
                sp = round(min(SPEED_MAX, max(SPEED_MIN, r["speed"] + dv)), 3)
                if not any(x["label"] == r["label"] and abs(x["speed"] - sp) < 0.02 for x in final):
                    run({"spec": r["spec"], "speed": sp}, sents, final)
    write_outputs(out, ctx, screen, final, skipped, work)
    results = final or screen
    best = max(results, key=lambda r: r["score"]) if results else None
    print(f"\n{len(results)} reads in {work / 60:.1f} min of work ({(time.time() - t_start) / 60:.1f} min with the lock waits) -> {out}/summary.md, ranking.json"
          + (f"; not run: {', '.join(skipped)}" if skipped else ""))
    if best:
        print(f"RECOMMENDED: {best['label']} @ {best['speed']} (score {best['score']}, {best['use']}): "
              + json.dumps({"engine": "kokoro", **best["episode_voice"], "speed": best["speed"]}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
