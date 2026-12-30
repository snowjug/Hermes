#!/usr/bin/env python3
"""sfx_sparse.py - the SPARSE sound profile: fewer, better effects (RUNBOOK section 18, S1-S7).

A viewer must never notice an effect that does not mark a change they need to notice. This module holds the policy as code:

  measure(cues, dur, kind)      the cue-level numbers and violations of S1-S3 (the `sfx_density` gate of analysis/qa_audio.py reads out/sfx_cues.json with it)
  sparsify(cues, dur, kind)     the profile sfx_mix.py applies by default: (kept cues, report). Deterministic and idempotent; it only ever REMOVES cues or makes them QUIETER
  voice_over_sfx(voice, sfx)    S5: how far the effect stem sits under the voice, in the windows where the voice speaks and an effect is audible (the `voice>sfx` gate)

A "hit" is every cue that is not a bed and not a sustained texture (role `texture`). Roles come from analysis/sfx_catalog.json (`role_by_category` + `role_overrides`:
transition / accent / micro / texture); a sound an episode made itself (not in the catalogue) gets its role from its name (see infer_role).
Limits (the gate): hits per minute video <= 30 (<= 45 in any 90 s), Short <= 40 (<= 20 in any 30 s); textures <= 6 a minute; micro sounds <= 25 % of the hits, never 3 within 1.5 s,
never the same micro sound twice within 0.9 s; one sound name at most 6 a minute (rounded to a whole number for the piece: 3 in a 30 s Short, 9 in a 90 s video) except ONE signature sound; bursts (a counter, typing, a list) are ONE hit at their start.
The profile aims at 70 % of the count limits (about 21 hits a minute in a video, 28 in a Short) so that the gate passes with room to spare. When something has to go, it keeps in this order (S4): a transition at a scene change,
an impact on a reveal / stamp / key number, a riser into a reveal, the hook hit (first 2 s), the end-card sound, everything else; micro sounds go first.
Episodes from music_policy.QUIET_SINCE (owner, 30 Dec, daily/FEEDBACK-30DEC.md: "annoying") use the soft kinds: only a few soft effects tied to something on screen (at most 3 a
minute in a video, 8 in a Short; a mouse click may be most of them) and nothing drum-like (hits, impacts, risers, ticks, stamps, crackle ...), which is dropped and fails the gate.
In a Short, soft pops on numbers and contrasts may run up to 13 a minute in all (owner, reel 3); everything that is not a pop stays at 8.

    python analysis/sfx_sparse.py check <episode-id | episode-dir | sfx_cues.json> [--kind video|short|video-soft|short-soft] [--duration S]   measure (exit 1 on a violation)
    python analysis/sfx_sparse.py plan  <episode-id | ...>                                                            what the profile would keep and drop (writes nothing)
Pure Python (numpy only for voice_over_sfx). SFX_PROFILE=dense in the environment switches the profile off in sfx_mix.py (tests and diffs, never for an upload).
"""
from __future__ import annotations

import bisect
import json
import math
import re
import sys
from collections import Counter
from pathlib import Path

from music_policy import quiet

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
CATALOG_FILE = HERE / "sfx_catalog.json"
ROLES = ("transition", "accent", "micro", "texture")

LIMITS = {
    "video": {"per_min": 30.0, "window_s": 90.0, "window_hits": 45},
    "short": {"per_min": 40.0, "window_s": 30.0, "window_hits": 20},
    "video-soft": {"per_min": 3.0, "window_s": 90.0, "window_hits": 5},
    # Shorts (owner, reel 3): soft pops on numbers and contrasts up to 13 a minute (one name may be all of them); every other effect stays at 8
    "short-soft": {"per_min": 13.0, "window_s": 30.0, "window_hits": 8, "other_per_min": 8.0, "pop_per_min": 13.0, "target": 1.0},
}
POP = re.compile(r"pop", re.I)
DRUM_CATEGORIES = {"hit", "impact", "riser", "downlifter", "zap", "glitch", "electric", "power", "arcade", "body", "clock", "mechanical", "tape", "splitflap", "counter"}
DRUM_NAMES = re.compile(r"(kick|snare|drum|clap|rim|thump|stamp|knock|boom|hit|impact|tick|crackle|hiss)", re.I)
TEXTURES_PER_MIN = 6.0
MICRO_SHARE = 0.25
MICRO_RUN_N, MICRO_RUN_S = 3, 1.5
MICRO_SAME_S = 0.9
NAME_PER_MIN = 6.0
MICRO_UNDER_ACCENT_DB = 6.0
VOICE_OVER_SFX_MEDIAN_DB = 12.0
VOICE_OVER_SFX_P10_DB = 6.0
TARGET = 0.7  # the profile aims at this share of every count limit
BURST_GAP_S = 0.8  # same sound (or any micro sound) within 0.8 s of the previous one = the same burst
LAYER_S = 0.35  # two cues of one role this close are layers of ONE event
TRANSITION_CLUSTER_S = 1.5  # one transition per cut: transitions this close are one scene change
HOOK_S = 2.0
END_CARD_S = 4.0
IMPACT_CATEGORIES = {"impact", "hit", "zap", "glitch", "power", "camera", "tape", "mechanical", "electric"}
SPEAK_DB = -45.0  # a 400 ms window with the voice above this speaks (as qa_audio.voice_margin)
AUDIBLE_WITHIN_DB = 40.0  # an effect more than 40 dB under the voice is not counted as "audible under speech"

_CATALOGS: dict = {}


def load_catalog(path=None) -> dict:
    p = Path(path or CATALOG_FILE)
    key = str(p)
    if key not in _CATALOGS:
        _CATALOGS[key] = json.loads(p.read_text(encoding="utf-8"))
    return _CATALOGS[key]


def catalog_role(name: str, cat: dict):
    """The role the catalogue declares for a sound (its override, else its category's); None when the sound is not in the catalogue."""
    s = cat.get("sounds", {}).get(name)
    if s is None:
        return None
    return cat.get("role_overrides", {}).get(name) or cat.get("role_by_category", {}).get(s.get("category"))


_INFER = (  # (role, pattern): the first match wins; for sounds an episode made itself (rtfeed07, chalk_tap, board_slide ...)
    ("texture", re.compile(r"(bed|loop|hum|drone|hiss|room|crackle|rumble|noise|stream|roll)", re.I)),
    ("transition", re.compile(r"(whoosh|swoosh|swipe|slide|sweep|wipe)", re.I)),
    ("micro", re.compile(r"(tick|click|tap|blip|pop|key|rustle|squeak|scratch|snip|chirp|knock|clink|flap|feed|marker|crinkle|pickup|type|write)", re.I)),
)


def infer_role(name: str) -> str:
    for role, rx in _INFER:
        if rx.search(name):
            return role
    return "accent"


def role_of(name: str, cat: dict | None = None) -> str:
    cat = cat or load_catalog()
    return catalog_role(name, cat) or infer_role(name)


def kind_of(episode_name: str) -> str:
    name = str(episode_name).rstrip("/")
    kind = "short" if name.endswith("-short") else "video"
    return f"{kind}-soft" if quiet(name) else kind


def drum_like(name: str, category) -> bool:
    return category in DRUM_CATEGORIES or bool(DRUM_NAMES.search(name))


def eff_dur(c: dict, cat: dict) -> float:
    s = cat.get("sounds", {}).get(c.get("name"))
    base = max(s["durations"]) if s and s.get("durations") else None
    rate = max(float(c.get("rate") or 1.0), 0.1)
    d = base / rate if base else 0.4
    if c.get("length") and c.get("mode") != "bed":
        d = min(d, float(c["length"]))
    return d


def describe(i: int, c: dict, cat: dict) -> dict:
    role = role_of(c["name"], cat)
    s = cat.get("sounds", {}).get(c["name"], {})
    return {"i": i, "cue": c, "t": float(c["t"]), "name": c["name"], "db": float(c.get("db", 0.0)), "role": role, "category": s.get("category"),
            "bed": c.get("mode") == "bed", "texture": role == "texture" and c.get("mode") != "bed", "dur": eff_dur(c, cat), "alive": True}


# ------------------------------------------------------------------ measuring (the sfx_density gate)
def max_in_window(times, w: float) -> int:
    best, j = 0, 0
    for i, t in enumerate(times):
        while times[j] <= t - w:
            j += 1
        best = max(best, i - j + 1)
    return best


def per_minute_limit(per_min: float, dur: float) -> int:
    """'6 a minute' as a whole number for a piece of `dur` seconds: rounded to the nearest, never below 1 (a 30 s Short: 3, a 90 s video: 9)."""
    return max(1, int(per_min * dur / 60.0 + 0.5))


def name_limit(dur: float, name: str = "", lim: dict | None = None) -> int:
    per_min = (lim or {}).get("pop_per_min") if POP.search(name) else None
    return per_minute_limit(per_min or NAME_PER_MIN, dur)


def _by_role(items) -> dict:
    return dict(Counter(it["role"] for it in items))


def measure(cues, dur: float, kind: str, cat: dict | None = None, signature: str | None = None) -> dict:
    """The numbers of S1-S3 for a cue list and the list of violations. kind: a key of LIMITS."""
    cat = cat or load_catalog()
    lim = LIMITS[kind]
    soft = kind.endswith("-soft")
    items = [describe(i, c, cat) for i, c in enumerate(cues)]
    effects = sorted((it for it in items if not it["bed"]), key=lambda it: (it["t"], it["i"]))
    hits = [it for it in effects if not it["texture"]]
    textures = [it for it in effects if it["texture"]]
    minutes = max(dur, 1e-6) / 60.0
    times = [it["t"] for it in hits]
    micro = [it for it in hits if it["role"] == "micro"]
    names = Counter(it["name"] for it in effects)
    allowed = name_limit(dur)
    out = {"kind": kind, "duration_s": round(dur, 2), "cues": len(items), "beds": len(items) - len(effects), "hits": len(hits), "textures": len(textures),
           "hits_per_min": round(len(hits) / minutes, 1), "window_s": lim["window_s"], "max_in_window": max_in_window(times, lim["window_s"]),
           "textures_per_min": round(len(textures) / minutes, 1), "micro_hits": len(micro), "micro_share": round(len(micro) / len(hits), 3) if hits else 0.0,
           "by_role": _by_role(hits), "name_limit": allowed, "signature": signature, "top_names": names.most_common(5)}
    v = []
    if len(hits) / minutes > lim["per_min"] + 1e-9:
        v.append(f"S1 {len(hits)} hits in {dur:.0f} s = {len(hits) / minutes:.0f} a minute (limit {lim['per_min']:.0f})")
    other = [it for it in hits if not POP.search(it["name"])]
    if "other_per_min" in lim and len(other) / minutes > lim["other_per_min"] + 1e-9:
        v.append(f"S1 {len(other)} effects that are not soft pops = {len(other) / minutes:.0f} a minute (limit {lim['other_per_min']:.0f})")
    if out["max_in_window"] > lim["window_hits"]:
        v.append(f"S1 {out['max_in_window']} hits within {lim['window_s']:.0f} s (limit {lim['window_hits']})")
    if len(textures) > per_minute_limit(TEXTURES_PER_MIN, dur):
        v.append(f"S1 {len(textures)} sustained textures = {len(textures) / minutes:.1f} a minute (limit {TEXTURES_PER_MIN:.0f}, {per_minute_limit(TEXTURES_PER_MIN, dur)} in this piece)")
    if len(hits) >= 4 and not soft and len(micro) / len(hits) > MICRO_SHARE + 1e-9:
        v.append(f"S2 micro sounds are {100 * len(micro) / len(hits):.0f} % of the hits (limit {100 * MICRO_SHARE:.0f} %)")
    drums = Counter(it["name"] for it in items if soft and drum_like(it["name"], it["category"]))
    if drums:
        v.append("drum-like sounds (FEEDBACK-30DEC B): " + ", ".join(f"{nm} {n}" for nm, n in drums.most_common(5)))
    runs = sum(1 for k in range(len(micro) - MICRO_RUN_N + 1) if micro[k + MICRO_RUN_N - 1]["t"] - micro[k]["t"] < MICRO_RUN_S)
    if runs:
        v.append(f"S2 {runs} stretch(es) with {MICRO_RUN_N} micro sounds within {MICRO_RUN_S:g} s")
    same = 0
    last: dict = {}
    for it in micro:
        if it["name"] in last and it["t"] - last[it["name"]] < MICRO_SAME_S:
            same += 1
        last[it["name"]] = it["t"]
    if same:
        v.append(f"S2 the same micro sound twice within {MICRO_SAME_S:g} s, {same} time(s)")
    bursts, seq = 0, {}
    for it in hits:
        seq.setdefault(it["name"], []).append(it["t"])
    for nm, ts in seq.items():
        run = 1
        for a, b in zip(ts, ts[1:]):
            run = run + 1 if b - a <= BURST_GAP_S else 1
            if run == 3:
                bursts += 1
    if bursts:
        v.append(f"S2 {bursts} burst(s) of 3 or more of one sound (a burst is ONE hit at its start)")
    over = [(nm, n) for nm, n in names.most_common() if n > name_limit(dur, nm, lim) and nm != signature]
    if over:
        v.append("S3 too many of one sound besides the signature (limit 6 a minute, soft pops in a Short 13): %s" % ", ".join(f"{nm} {n} (limit {name_limit(dur, nm, lim)})" for nm, n in over[:5]))
    out["violations"] = v
    out["ok"] = not v
    return out


# ------------------------------------------------------------------ the profile
def _rank(it: dict, hook_i, end_i) -> int:
    role, cat = it["role"], it["category"]
    if role == "transition":
        r = 100
    elif role == "accent":
        r = 90 if cat in IMPACT_CATEGORIES else (80 if cat == "riser" else 40)
    elif role == "texture":
        r = 30
    else:
        r = 10
    if it["i"] == hook_i:
        r = max(r, 70)
    if it["i"] == end_i:
        r = max(r, 60)
    return r


def sparsify(cues, dur: float, kind: str, cat: dict | None = None, beats=None, signature: str | None = None, target: float = TARGET):
    """The sparse profile. cues: dicts with t, name, db, mode (as sfx_mix.py builds them or as out/sfx_cues.json lists them). Returns (kept cues, report)."""
    cat = cat or load_catalog()
    lim = LIMITS[kind]
    soft = kind.endswith("-soft")
    items = [describe(i, c, cat) for i, c in enumerate(cues)]
    effects = sorted((it for it in items if not it["bed"]), key=lambda it: (it["t"], it["i"]))
    beats = sorted(float(b) for b in (beats or []))
    dropped = []

    def beat_dist(it):
        if not beats:
            return 0.0
        j = bisect.bisect_left(beats, it["t"])
        return min(abs(beats[k] - it["t"]) for k in (max(0, j - 1), min(len(beats) - 1, j)))

    hooks = [it for it in effects if it["role"] in ("transition", "accent") and it["t"] <= HOOK_S]
    ends = [it for it in effects if it["role"] in ("transition", "accent") and not it["texture"] and it["t"] >= dur - END_CARD_S]
    hook_i = hooks[0]["i"] if hooks else None
    end_i = ends[-1]["i"] if ends else None

    def keep_key(it):  # larger = keep longer
        rank = _rank(it, hook_i, end_i)
        if soft and ("click" in it["name"] or POP.search(it["name"])):  # FEEDBACK-30DEC B and reel 3: first the clicks and pops on screen
            rank = 110
        return (rank, it["db"], -round(beat_dist(it), 3), -it["t"], -it["i"])

    def drop(it, reason):
        it["alive"] = False
        dropped.append({"t": round(it["t"], 3), "name": it["name"], "role": it["role"], "db": round(it["db"], 2), "reason": reason})

    def alive(pred=lambda it: True):
        return [it for it in effects if it["alive"] and pred(it)]

    if soft:  # nothing drum-like, beds (crackle, hiss) included
        for it in items:
            if drum_like(it["name"], it["category"]):
                drop(it, "drum-like (FEEDBACK-30DEC B)")
    # A. bursts: ONE hit at the start of a burst (a counter, typing, a list); every micro sound joins the same chain
    last: dict = {}
    for it in alive():
        k = "micro" if it["role"] == "micro" else it["name"]
        if k in last and it["t"] - last[k] <= BURST_GAP_S:
            drop(it, "burst: one hit at the start")
        last[k] = it["t"]
    # B. layers: two cues of one role within 0.35 s are layers of one event (transitions: within a second, one transition per cut)
    for role, gap in (("transition", TRANSITION_CLUSTER_S), ("accent", LAYER_S)):
        prev = None
        for it in alive(lambda it: it["role"] == role and not it["texture"]):
            if prev is not None and it["t"] - prev["t"] < gap:
                worse = it if keep_key(it) < keep_key(prev) else prev
                drop(worse, "one transition per cut" if role == "transition" else "layer of the same event")
                prev = prev if worse is it else it
            else:
                prev = it
    # C. micro spacing
    kept_micro = []
    for it in alive(lambda it: it["role"] == "micro" and not it["texture"]):
        if any(m["name"] == it["name"] and it["t"] - m["t"] < MICRO_SAME_S for m in kept_micro):
            drop(it, "micro: the same sound twice within 0.9 s")
        elif sum(1 for m in kept_micro if it["t"] - m["t"] < MICRO_RUN_S) >= MICRO_RUN_N - 1:
            drop(it, "micro: 3 within 1.5 s")
        else:
            kept_micro.append(it)
    # D. sustained textures: at most 6 a minute
    tex_allowed = per_minute_limit(TEXTURES_PER_MIN, dur)
    while len(alive(lambda it: it["texture"])) > tex_allowed:
        drop(min(alive(lambda it: it["texture"]), key=keep_key), "texture limit: 6 a minute")
    # E. one sound name at most 6 a minute, except ONE signature sound
    allowed = name_limit(dur)
    sig = {"name": signature, "declared": bool(signature)}
    if not signature:
        cnt = Counter(it["name"] for it in alive(lambda it: it["role"] in ("transition", "accent") and not it["texture"]))
        if cnt:
            top, n = sorted(cnt.items(), key=lambda kv: (-kv[1], kv[0]))[0]
            if n > allowed:
                sig = {"name": top, "declared": False}
    for nm in sorted({it["name"] for it in alive()}):
        if nm == sig["name"]:
            continue
        while len(alive(lambda it: it["name"] == nm)) > name_limit(dur, nm, lim):
            drop(min(alive(lambda it: it["name"] == nm), key=keep_key), "one sound at most 6 a minute (S3)")
    # F. the count limits, at 70 % of them (all of them in a soft Short): the whole piece, then every window; the lowest priority goes first (S4)
    if "other_per_min" in lim:  # soft pops may run higher in a Short; every other effect keeps the old soft budget
        cap_other = max(1, int(lim["other_per_min"] * target * dur / 60.0))
        other = lambda it: not it["texture"] and not POP.search(it["name"])
        while len(alive(other)) > cap_other:
            drop(min(alive(other), key=keep_key), "over the budget of effects that are not soft pops")
    share = lim.get("target", target)
    cap_total = max(1, int(lim["per_min"] * share * dur / 60.0))
    cap_window = max(1, int(lim["window_hits"] * share))
    while True:
        hits = alive(lambda it: not it["texture"])
        if len(hits) > cap_total:
            drop(min(hits, key=keep_key), "over the hit budget of the piece (S1/S4)")
            continue
        times = [it["t"] for it in hits]
        j, bad = 0, None
        for i, t in enumerate(times):
            while times[j] <= t - lim["window_s"]:
                j += 1
            if i - j + 1 > cap_window:
                bad = hits[j:i + 1]
                break
        if bad is None:
            break
        drop(min(bad, key=keep_key), "over the hit budget of a %d s window (S1/S4)" % lim["window_s"])
    # G. micro sounds are at most a quarter of the hits (not in the soft kinds, where the clicks on screen are what is left)
    while not soft:
        micro = alive(lambda it: it["role"] == "micro" and not it["texture"])
        others = alive(lambda it: it["role"] != "micro" and not it["texture"])
        if not micro or len(micro) <= len(others) // 3:
            break
        drop(min(micro, key=keep_key), "micro sounds are at most 25 % of the hits (S2)")
    # H. levels: a micro sound sits at least 6 dB under the accents; nothing is made louder
    out_cues, changes = [], []
    acc = sorted(it["db"] for it in alive(lambda it: it["role"] in ("transition", "accent") and not it["texture"]))
    ref = (acc[len(acc) // 2] if len(acc) % 2 else (acc[len(acc) // 2 - 1] + acc[len(acc) // 2]) / 2) if acc else None
    for it in items:
        if not it["alive"]:
            continue
        c = dict(it["cue"])
        if ref is not None and it["role"] == "micro" and not it["bed"] and it["db"] > ref - MICRO_UNDER_ACCENT_DB + 1e-9:
            changes.append({"t": round(it["t"], 3), "name": it["name"], "from": round(it["db"], 2), "to": round(ref - MICRO_UNDER_ACCENT_DB, 2), "why": "micro sounds sit 6 dB under the accents"})
            c["db"] = ref - MICRO_UNDER_ACCENT_DB
        out_cues.append(c)
    report = {"profile": "sparse", "kind": kind, "duration_s": round(dur, 2), "targets": {"hits_total": cap_total, "hits_window": cap_window, "window_s": lim["window_s"], "share_of_limit": share},
              "signature": sig, "before": measure(cues, dur, kind, cat), "after": measure(out_cues, dur, kind, cat, sig["name"]), "dropped": dropped, "level_changes": changes,
              "by_sound": {"before": dict(Counter(it["name"] for it in effects)), "after": dict(Counter(c["name"] for c in out_cues if c.get("mode") != "bed"))}}
    return out_cues, report


# ------------------------------------------------------------------ S5: the voice over the effects
def voice_over_sfx(voice, sfx, sr: int = 48000):
    """(median dB, 10th percentile dB, speaking windows, audible-effect windows) of voice minus effects over the 400 ms windows (every 100 ms) in which the voice speaks
    and an effect is within 40 dB of it. None when the voice has no speech; median/p10 are None when no effect is audible under the speech (nothing to mask)."""
    import numpy as np

    hop = sr // 10
    n = min(voice.shape[-1], sfx.shape[-1]) // hop

    def win_power(x):
        x = np.atleast_2d(x)
        p = (x[:, : n * hop].astype(np.float64) ** 2).mean(axis=0).reshape(n, hop).mean(axis=1)
        c = np.concatenate([[0.0], np.cumsum(p)])
        return (c[4:] - c[:-4]) / 4

    v, s = 10 * np.log10(win_power(voice) + 1e-20), 10 * np.log10(win_power(sfx) + 1e-20)
    speaking = v > SPEAK_DB
    if speaking.sum() < 5:
        return None
    active = speaking & (s > v - AUDIBLE_WITHIN_DB)
    if active.sum() < 3:
        return {"median": None, "p10": None, "windows": int(speaking.sum()), "active": int(active.sum())}
    d = v[active] - s[active]
    return {"median": float(np.median(d)), "p10": float(np.percentile(d, 10)), "windows": int(speaking.sum()), "active": int(active.sum())}


def level_ok(m) -> bool:
    return m is None or m["median"] is None or (m["median"] >= VOICE_OVER_SFX_MEDIAN_DB and m["p10"] >= VOICE_OVER_SFX_P10_DB)


def trim_needed_db(m) -> float:
    """How many dB the effects must come down so that `m` passes S5 (0 when it already does); 0.5 dB of room is added."""
    if m is None or m["median"] is None:
        return 0.0
    need = max(0.0, VOICE_OVER_SFX_MEDIAN_DB - m["median"], VOICE_OVER_SFX_P10_DB - m["p10"])
    return need + 0.5 if need > 0 else 0.0


# ------------------------------------------------------------------ command line
def _resolve(arg: str):
    p = Path(arg).expanduser()
    if p.is_file():
        cues_file, ep = p, (p.parent.parent if p.parent.name == "out" else p.parent)
    else:
        ep = p if p.is_dir() else ROOT / "episodes" / arg
        cues_file = ep / "out" / "sfx_cues.json"
    return ep, cues_file


def main(argv=None) -> int:
    import argparse

    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["check", "plan"])
    ap.add_argument("target")
    ap.add_argument("--kind", choices=list(LIMITS))
    ap.add_argument("--duration", type=float)
    a = ap.parse_args(argv)
    ep, cues_file = _resolve(a.target)
    cues = json.loads(cues_file.read_text(encoding="utf-8"))
    audio = ep / "data" / "audio.json"
    dur = a.duration or (json.loads(audio.read_text(encoding="utf-8")).get("duration") if audio.exists() else None) or (max(c["t"] for c in cues) + 1.0)
    kind = a.kind or kind_of(ep.name)
    beats = json.loads(audio.read_text(encoding="utf-8")).get("beats") if audio.exists() else None
    if a.cmd == "check":
        sig = None
        rep = ep / "out" / "sound_report.json"
        if rep.exists():
            sig = (json.loads(rep.read_text(encoding="utf-8")).get("signature") or {}).get("name")
        m = measure(cues, dur, kind, signature=sig)
        print(f"{ep.name}: {m['hits']} hits in {dur:.1f} s = {m['hits_per_min']}/min ({m['kind']}: limit {LIMITS[kind]['per_min']:.0f}), max {m['max_in_window']} in {m['window_s']:.0f} s, "
              f"{m['textures']} textures, micro {100 * m['micro_share']:.0f} %, top {m['top_names'][:3]}")
        for x in m["violations"]:
            print("  FAIL " + x)
        print("PASS" if m["ok"] else "FAIL")
        return 0 if m["ok"] else 1
    kept, rep = sparsify(cues, dur, kind, beats=beats)
    b, af = rep["before"], rep["after"]
    print(f"{ep.name}: {b['hits']} hits ({b['hits_per_min']}/min) -> {af['hits']} ({af['hits_per_min']}/min), signature {rep['signature']['name']}, {len(rep['dropped'])} dropped, {len(rep['level_changes'])} made quieter")
    for k, v in sorted(Counter(d["reason"] for d in rep["dropped"]).items(), key=lambda kv: -kv[1]):
        print(f"  {v:4d}  {k}")
    for x in af["violations"]:
        print("  STILL FAIL " + x)
    return 0 if af["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
