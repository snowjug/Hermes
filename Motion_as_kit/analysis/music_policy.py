"""RUNBOOK section 18, S9-S12 (owner, Wed 23 Dec 2026, relaxing the rule of the evening before): the music is clearly audible and never distracts.

While the voice speaks the music sits about 15 dB under it (median; 13-18 passes) and at least 8 dB at the 10th percentile; in pauses about 9 dB under the
voice (7-12 passes). The ducking starts just before a sentence, holds through the gaps between words and sentences and opens slowly, so the bed never
pumps. No sharp lead under the voice (analysis/make_music.py keeps the lead stem out from under it). apply() takes the bed as it would play without any
duck and returns it levelled and ducked (raised if it is too quiet to be heard, lowered if it is too loud); measure() is what the voice>music gate of
analysis/qa_audio.py checks.

QUIET profile (owner, 30 Dec, daily/FEEDBACK-30DEC.md: "annoying"): episodes dated QUIET_SINCE or later get a bed felt more than heard, at least 22 dB
under the voice while it speaks and never lifted in the pauses; profile(episode folder name) picks it."""
import json
import re
from pathlib import Path
from types import SimpleNamespace

import numpy as np

SPEECH_TARGET_DB = 15.0
SPEECH_MIN_DB, SPEECH_MAX_DB = 13.0, 18.0  # the median while the voice speaks
SPEECH_P10_MAX_MEDIAN_DB = 17.5            # apply() may sit this low under a very dynamic voice to keep the 10th percentile
SPEECH_P10_DB = 8.0
OPENING_S, OPENING_MAX_DB = 8.0, 20.0  # the first seconds of speech on their own: a bass-only intro sat 22-24 dB under while the whole piece passed (M193)
PAUSE_TARGET_DB = 9.0
PAUSE_MIN_DB, PAUSE_MAX_DB = 7.0, 12.0
SPEAKING_DBFS = -45.0  # a 400 ms window of the voice above this is audible
SPEECH_RANGE_DB = 15.0 # and it counts as speech within this much of the voice's typical level
FADE_IN_S, FADE_OUT_S = 0.6, 1.8  # sfx_mix.py's default music fades: not pauses
ATTACK_S, HOLD_S, RELEASE_S = 0.25, 0.15, 0.6
BRIDGE_S = 0.8         # silences shorter than this inside the speech keep the music down
MIN_DUCK_DB, MAX_DUCK_DB = 3.0, 12.0
MAX_RAISE_DB = 18.0    # a bed this far below the target is silence or a mistake: it is not blown up further
END_MAX_DB = 18.0      # the end card is at most this far under the voice's typical level (qa_audio.py)

QUIET_SINCE = "2026-12-30"
QUIET = dict(SPEECH_TARGET_DB=24.0, SPEECH_MIN_DB=22.0, SPEECH_MAX_DB=30.0, SPEECH_P10_MAX_MEDIAN_DB=28.0, SPEECH_P10_DB=14.0, OPENING_MAX_DB=32.0,
             PAUSE_TARGET_DB=23.0, PAUSE_MIN_DB=21.0, PAUSE_MAX_DB=32.0, MIN_DUCK_DB=0.0, MAX_DUCK_DB=3.0, END_MAX_DB=32.0)
_PARAMS = ("SPEECH_TARGET_DB", "SPEECH_MIN_DB", "SPEECH_MAX_DB", "SPEECH_P10_MAX_MEDIAN_DB", "SPEECH_P10_DB", "OPENING_MAX_DB", "PAUSE_TARGET_DB",
           "PAUSE_MIN_DB", "PAUSE_MAX_DB", "MIN_DUCK_DB", "MAX_DUCK_DB", "MAX_RAISE_DB", "END_MAX_DB")


def quiet(name) -> bool:
    """is this episode (folder name or path) made under the QUIET profile? An older one opts in with episode.json "music": {"quiet": true} (a re-mix)."""
    n = str(name).rstrip("/").split("/")[-1]
    if re.match(r"\d{4}-\d{2}-\d{2}", n) and n[:10] >= QUIET_SINCE:
        return True
    try:
        cfg = json.loads((Path(__file__).resolve().parent.parent / "episodes" / n / "episode.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return False
    return bool((cfg.get("music") or {}).get("quiet"))


def profile(name=None):
    """the levels for an episode: the QUIET ones from QUIET_SINCE, else the older 15 dB / 9 dB ones"""
    p = {k: globals()[k] for k in _PARAMS}
    if name is not None and quiet(name):
        p.update(QUIET)
    return SimpleNamespace(**p)


def window_db(x, sr):
    """dB of the mean power of each 400 ms window, taken every 100 ms (channels averaged)."""
    x = np.atleast_2d(x)
    hop = sr // 10
    n = x.shape[1] // hop
    p = (x[:, : n * hop].astype(np.float64) ** 2).mean(axis=0).reshape(n, hop).mean(axis=1)
    c = np.concatenate([[0.0], np.cumsum(p)])
    return 10 * np.log10((c[4:] - c[:-4]) / 4 + 1e-20)


def speaking(V):
    """which 400 ms windows of the voice count as speech: audible and within SPEECH_RANGE_DB of its typical level (tails and breaths are not)"""
    on = V > SPEAKING_DBFS
    return V > max(SPEAKING_DBFS, float(np.median(V[on])) - SPEECH_RANGE_DB) if on.any() else on


def measure(voice, music, sr):
    """{"median", "p10": voice minus music in the windows where the voice speaks; "pause": the voice's typical level minus the loud end (95th percentile)
    of the music in the real pauses (outside every duck and outside the fade-in and fade-out: a breath between two sentences or a closing fade is not a
    pause), None without them; "voice_db", "windows"}, or None for a voice without speech."""
    V, M = window_db(voice, sr), window_db(music, sr)
    n = min(len(V), len(M))
    V, M = V[:n], M[:n]
    speak = speaking(V)
    if speak.sum() < 5:
        return None
    d = V[speak] - M[speak]
    ref = float(np.median(V[speak]))
    free = pause_windows(voice, sr, n)
    pause = ref - float(np.percentile(M[free], 95)) if free.any() else None
    idx = np.nonzero(speak)[0]
    opening = float(np.median(d[idx < idx[0] + int(OPENING_S * 10)]))
    return {"median": float(np.median(d)), "p10": float(np.percentile(d, 10)), "opening": opening, "pause": pause, "voice_db": ref, "windows": int(speak.sum())}


def pause_windows(voice, sr, n):
    """the first n 400 ms windows: True where no speech is near (the whole window lies outside the duck) and the bed is not fading in or out"""
    hop = sr // 10
    length = np.atleast_2d(voice).shape[1]
    ducked = duck_curve(length, sr, speech_spans(voice, sr)) > 0
    per_hop = ducked[: (length // hop) * hop].reshape(-1, hop).any(axis=1)
    near = np.lib.stride_tricks.sliding_window_view(per_hop, 4).any(axis=1)
    start = np.arange(n) / 10.0
    body = (start >= FADE_IN_S) & (start + 0.4 <= length / sr - FADE_OUT_S)
    return ~near[:n] & body & (window_db(voice, sr)[:n] <= SPEAKING_DBFS)


def ok(m, P=None):
    P = P or profile()
    return (P.SPEECH_MIN_DB <= m["median"] <= P.SPEECH_MAX_DB and m["p10"] >= P.SPEECH_P10_DB
            and (m.get("opening") is None or m["opening"] <= P.OPENING_MAX_DB)
            and (m["pause"] is None or P.PAUSE_MIN_DB <= m["pause"] <= P.PAUSE_MAX_DB))


DROP_MIN_S, DROP_MAX_S, DROP_FADE_S = 0.3, 0.7, 0.03


def drop_gain(n, sr, drop, name):
    """Gain for episode.json "music": {"drop": [start, end]}: the bed goes silent for that moment, just before the result (owner, reel 3).
    Shorts only, DROP_MIN_S to DROP_MAX_S long, with the fades inside the window."""
    a, b = float(drop[0]), float(drop[1])
    if not str(name).endswith("-short"):
        raise SystemExit("music.drop is only for Shorts")
    if not DROP_MIN_S - 1e-9 <= b - a <= DROP_MAX_S + 1e-9:
        raise SystemExit(f"music.drop must last {DROP_MIN_S:g}-{DROP_MAX_S:g} s, not {b - a:.2f} s")
    t = np.arange(n) / sr
    return (1.0 - np.clip(np.minimum(t - a, b - t) / DROP_FADE_S, 0.0, 1.0)).astype(np.float32)


def merge(spans, bridge=BRIDGE_S):
    out = []
    for a, b in sorted(spans):
        if out and a - out[-1][1] < bridge:
            out[-1][1] = max(out[-1][1], b)
        else:
            out.append([a, b])
    return out


def speech_spans(voice, sr):
    """[start, end] seconds of speech in the voice (10 ms frames above SPEAKING_DBFS, short silences bridged)."""
    x = np.atleast_2d(voice).astype(np.float64).mean(axis=0)
    hop = sr // 100
    n = len(x) // hop
    db = 10 * np.log10((x[: n * hop] ** 2).reshape(n, hop).mean(axis=1) + 1e-20)
    on = np.flatnonzero(db > SPEAKING_DBFS)
    return merge([(i * hop / sr, (i + 1) * hop / sr) for i in on])


def duck_curve(n, sr, spans):
    """0..1 per sample: 1 during speech, a ramp down of ATTACK_S before it, HOLD_S then RELEASE_S after it (linear in dB once multiplied by the duck)."""
    s = np.zeros(n, np.float32)
    for a, b in spans:
        a0, b0 = a - ATTACK_S, b + HOLD_S + RELEASE_S
        i0, i1 = max(0, int(a0 * sr)), min(n, int(b0 * sr) + 1)
        if i1 <= i0:
            continue
        t = np.arange(i0, i1) / sr
        ramp = np.minimum(np.clip((t - a0) / ATTACK_S, 0.0, 1.0), np.clip((b0 - t) / RELEASE_S, 0.0, 1.0)).astype(np.float32)
        s[i0:i1] = np.maximum(s[i0:i1], ramp)
    return s


def tame_pauses(voice, music, sr, ref, P=None):
    """a pause whose loud end is above the target (a drop that falls between two sentences) is turned down there, with soft edges; nothing is raised"""
    P = P or profile()
    V, M = window_db(voice, sr), window_db(music, sr)
    n = min(len(V), len(M))
    free = pause_windows(voice, sr, n)
    hop, total = sr // 10, music.shape[1]
    cut = np.zeros(total, np.float32)
    i = 0
    while i < n:
        if not free[i]:
            i += 1
            continue
        j = i
        while j + 1 < n and free[j + 1]:
            j += 1
        over = float(np.percentile(M[i:j + 1], 95)) - (ref - P.PAUSE_TARGET_DB)
        if over > 1.0:
            a, b, edge = i * hop, min(total, j * hop + 4 * hop), int(0.3 * sr)
            i0, i1 = max(0, a - edge), min(total, b + edge)
            t = np.arange(i0, i1)
            ramp = np.minimum(np.clip((t - i0) / edge, 0.0, 1.0), np.clip((i1 - t) / edge, 0.0, 1.0)).astype(np.float32)
            cut[i0:i1] = np.maximum(cut[i0:i1], ramp * over)
        i = j + 1
    return music * (10 ** (-cut / 20)).astype(np.float32)[None, :]


def apply(voice, music, sr, P=None):
    """(music levelled and ducked so that the gate passes, info). music: (channels, samples), the bed without any duck. P: profile() of the episode."""
    P = P or profile()
    music = np.atleast_2d(music)
    before = measure(voice, music, sr)
    if before is None:
        return music, {"note": "no speech in the voice: the bed is left as it was"}
    V, M = window_db(voice, sr), window_db(music, sr)
    k = min(len(V), len(M))
    V, M = V[:k], M[:k]
    speak = speaking(V)
    diff = V[speak] - M[speak]
    spread = float(np.median(diff) - np.percentile(diff, 10))
    # two levels (dB of gain on the bed): while the voice speaks and in the pauses; their difference is the duck
    target = min(P.SPEECH_P10_MAX_MEDIAN_DB, max(P.SPEECH_TARGET_DB, P.SPEECH_P10_DB + 0.3 + spread))  # a very dynamic voice needs more room
    speech_gain = float(np.median(diff)) - target
    pause_gain = None if before["pause"] is None else before["pause"] - P.PAUSE_TARGET_DB
    spans = speech_spans(voice, sr)
    s = duck_curve(music.shape[1], sr, spans)
    for _ in range(8):
        speech_gain = min(speech_gain, P.MAX_RAISE_DB)
        duck = P.MIN_DUCK_DB if pause_gain is None else float(np.clip(min(pause_gain, P.MAX_RAISE_DB) - speech_gain, P.MIN_DUCK_DB, P.MAX_DUCK_DB))
        applied = speech_gain  # the bed gets applied + duck in the pauses and applied while the voice speaks
        out = tame_pauses(voice, music * (10 ** ((applied + duck * (1 - s)) / 20)).astype(np.float32)[None, :], sr, before["voice_db"], P)
        res = measure(voice, out, sr)
        if abs(res["median"] - target) <= 0.5 and res["p10"] >= P.SPEECH_P10_DB and (res["pause"] is None or abs(res["pause"] - P.PAUSE_TARGET_DB) <= 1.5):
            break
        if res["p10"] < P.SPEECH_P10_DB:
            target = min(P.SPEECH_P10_MAX_MEDIAN_DB, target + P.SPEECH_P10_DB + 0.2 - res["p10"])
        speech_gain += res["median"] - target
        if res["pause"] is not None:
            pause_gain = applied + duck + res["pause"] - P.PAUSE_TARGET_DB
    info = {"speech_gain_db": round(float(applied), 2), "duck_db": round(float(duck), 2), "spans": len(spans)}
    info.update({key: (round(v, 1) if isinstance(v, float) else v) for key, v in res.items()})
    return out, info
