"""synth_form: the form of a piece (sections with an intensity and element switches) and the helpers that put it on the bar grid.

episode.json "music": {"form": [{"name": "intro", "bars": 4, "intensity": 0.25},
                                {"name": "build", "bars": 2, "intensity": [0.4, 0.9]},
                                {"name": "drop",  "bars": 8, "intensity": 1.0, "elements": {"lead": false}},
                                {"name": "break", "bars": 4, "intensity": 0.35, "stop": true},
                                {"name": "drop",  "bars": 8},
                                {"name": "outro", "bars": 4, "intensity": [0.5, 0.15]}]}

Per section: name (the words intro/build/drop/break/outro pick the role, or give "kind"), bars (int, or "rest" for the last one), intensity (0..1, or
[start, end] ramped over the bars), elements ({drums, bass, harmony, lead, fx, or a finer layer: pad arp stab texture kick snare hat perc fill lead
counter: false switches it off, true forces it on at any intensity}), and optional riser (bars of riser before the section, 0 = none), hit (false: no
impact on the section's first downbeat), fill (false: no drum fill in the bar before it), stop (true: a beat of silence before the section).
Every boundary event is placed on a bar line computed from the grid (bpm, downbeat_offset), never in between.
"""
from __future__ import annotations

import math

import numpy as np

# intensity a section gets when the form does not say: (start, end)
DEFAULT_LEVEL = {"intro": (0.25, 0.3), "build": (0.4, 0.9), "drop": (1.0, 1.0), "breakdown": (0.35, 0.45), "drop2": (1.0, 1.0), "outro": (0.5, 0.15)}

# which stem an element belongs to, and the intensity from which a layer plays (unless forced by the form)
LAYER_STEM = {"pad": "harmony", "arp": "harmony", "stab": "harmony", "texture": "harmony", "kick": "drums", "snare": "drums", "hat": "drums", "perc": "drums",
              "fill": "drums", "bass": "bass", "lead": "lead", "counter": "lead", "fx": "fx", "drums": "drums", "harmony": "harmony"}
LAYER_MIN = {"pad": 0.0, "texture": 0.0, "arp": 0.2, "hat": 0.3, "bass": 0.35, "perc": 0.4, "kick": 0.5, "stab": 0.5, "snare": 0.55, "fill": 0.5,
             "lead": 0.6, "counter": 0.85, "fx": 0.0, "drums": 0.0, "harmony": 0.0}


def kind_of(name: str) -> str:
    n = name.lower()
    for k, keys in (("breakdown", ("break", "interlude", "bridge", "stripped")), ("build", ("build", "rise", "pre", "lift")), ("outro", ("outro", "end", "coda", "tag")),
                    ("intro", ("intro", "start", "open", "hook")), ("drop2", ("drop2", "drop 2", "final", "last", "payoff")), ("drop", ("drop", "main", "chorus", "verse", "groove", "reveal"))):
        if any(w in n for w in keys):
            return k
    return "drop"


def _level(v, kind):
    if v is None:
        return DEFAULT_LEVEL[kind]
    if isinstance(v, (list, tuple)):
        return float(v[0]), float(v[-1])
    return float(v), float(v)


def plan_form(N: int, form: list | None = None, drop_bar: int | None = None, sections: list | None = None, breakdown="auto", bar: float | None = None) -> list[dict]:
    """The section list [{name, kind, bar0, bars, lv0, lv1, elements, riser, hit, fill, stop}] covering exactly N bars.
    `form` is the full description; `sections` ([{name, bars}]) the older short one; with neither, an automatic intro / build / drop / break / outro."""
    src = form or sections
    secs: list[dict] = []
    if src:
        b = 0
        for s in src:
            bars = s.get("bars", "rest")
            bars = N - b if bars in ("rest", None) else int(bars)
            bars = min(bars, N - b)
            if bars <= 0:
                break
            kind = s.get("kind") or kind_of(s["name"])
            lv0, lv1 = _level(s.get("intensity"), kind)
            secs.append(dict(name=s["name"], kind=kind, bar0=b, bars=bars, lv0=lv0, lv1=lv1, elements=dict(s.get("elements") or {}), riser=s.get("riser"),
                             hit=s.get("hit"), fill=s.get("fill"), stop=bool(s.get("stop", False))))
            b += bars
        if b < N:
            if secs and secs[-1]["kind"] == "outro":
                secs[-1]["bars"] += N - b
            else:
                lv0, lv1 = DEFAULT_LEVEL["outro"]
                secs.append(dict(name="outro", kind="outro", bar0=b, bars=N - b, lv0=lv0, lv1=lv1, elements={}, riser=None, hit=None, fill=None, stop=False))
        return secs
    if drop_bar is None:  # about 30% in, but no earlier than 8 s and no later than 24 s: the hook is spoken over a sparse intro
        bs = bar or 2.2
        D = int(round(float(np.clip(0.30 * N * bs, 8.0, 24.0)) / bs))
        D = D // 2 * 2 if D >= 6 else max(2, D)
    else:
        D = drop_bar
    D = int(np.clip(D, 2, max(2, N - 2)))
    build = 1 if D < 3 else (2 if D <= 8 else 4)
    intro = D - build
    R = N - D
    outro = 2 if R < 14 else 4
    outro = min(outro, max(1, R - 1))
    M = R - outro
    use_break = (M >= 14) if breakdown == "auto" else bool(breakdown)
    parts = [("intro", intro), ("build", build)]
    if use_break and M >= 8:
        br = 4 if M >= 20 else 2
        d1 = max(2, ((M - br) // 2) // 2 * 2)
        parts += [("drop", d1), ("breakdown", br), ("drop2", M - br - d1)]
    else:
        parts += [("drop", M)]
    parts += [("outro", outro)]
    b = 0
    for name, bars in parts:
        if bars > 0:
            lv0, lv1 = DEFAULT_LEVEL[name]
            secs.append(dict(name=name, kind=name, bar0=b, bars=bars, lv0=lv0, lv1=lv1, elements={}, riser=None, hit=None, fill=None, stop=False))
            b += bars
    return secs


# ------------------------------------------------------------------ the grid
def snap_to_bars(times, bpm: float, downbeat_offset: float = 0.2, mode: str = "nearest", beats: bool = False) -> list[dict]:
    """For each time (a reveal in the script): the bar line it falls on, nearest by default (mode "before" / "after": the bar line at or
    before / at or after it). beats=True snaps to beats instead. Each result: t, bar (1-based bar number), index (0-based), bar_t (seconds),
    err_ms (bar_t - t: negative when the bar line is early), beat_in_bar (where the time sits in the bar, in beats), prev_t / next_t."""
    beat = 60.0 / bpm
    unit = beat if beats else 4 * beat
    out = []
    for t in times:
        k = (float(t) - downbeat_offset) / unit
        kk = {"nearest": round, "before": math.floor, "after": math.ceil}[mode](k + 1e-9)
        bt = downbeat_offset + kk * unit
        bar_index = int(kk // 4) if beats else int(kk)
        out.append(dict(t=round(float(t), 6), bar=bar_index + 1, index=int(kk), bar_t=round(bt, 6), err_ms=round((bt - float(t)) * 1000, 2),
                        beat_in_bar=round(((float(t) - downbeat_offset) / beat) % 4, 3), prev_t=round(bt - unit, 6), next_t=round(bt + unit, 6)))
    return out


def suggest_form(duration: float, bpm: float, downbeat_offset: float = 0.2, reveals=(), tail: float = 2.4, build_bars: int = 2, min_bars: int = 2,
                 outro_bars: int = 4, break_gap_bars: int = 12) -> list[dict]:
    """A form with its drops on the bars nearest to the reveals: intro (sparse) / build (riser) / drop at the first reveal; every further reveal starts a
    new drop (an impact on the bar line, a riser into it), with a break first when the gap to it is long; then the outro. Edit the result as you like."""
    bar = 240.0 / bpm
    N = max(4, int(math.floor((duration - downbeat_offset - tail) / bar + 1e-9)))
    snaps = sorted({s["index"] for s in snap_to_bars(sorted(reveals), bpm, downbeat_offset)})
    snaps = [b for b in snaps if min_bars + 1 <= b <= N - outro_bars - min_bars]
    form: list[dict] = []
    if not snaps:
        return [dict(name=s["name"], bars=s["bars"], intensity=[round(s["lv0"], 2), round(s["lv1"], 2)]) for s in plan_form(N, None, None, None, "auto", bar)]
    first = snaps[0]
    bb = min(build_bars, max(1, first - 1))
    form.append(dict(name="intro", bars=first - bb, intensity=0.25))
    form.append(dict(name="build", bars=bb, intensity=[0.4, 0.9]))
    for j, b in enumerate(snaps):
        end = snaps[j + 1] if j + 1 < len(snaps) else N - outro_bars
        gap = end - b
        if j + 1 < len(snaps) and gap >= break_gap_bars:
            form.append(dict(name="drop" if j == 0 else "drop2", bars=gap - 4 - 1, intensity=1.0))
            form.append(dict(name="break", bars=4, intensity=0.35, stop=True))
            form.append(dict(name="build", bars=1, intensity=[0.5, 0.9]))
        else:
            form.append(dict(name="drop" if j == 0 else "drop2", bars=gap, intensity=1.0))
    form.append(dict(name="outro", bars="rest", intensity=[0.5, 0.15]))
    return form


def boundary_table(secs: list[dict], d0: float, bar: float) -> list[dict]:
    """Every section boundary with its bar line time: [{bar, t, from, to, lv_from, lv_to}]."""
    out = []
    for a, b in zip(secs[:-1], secs[1:]):
        out.append(dict(bar=b["bar0"], t=round(d0 + b["bar0"] * bar, 6), from_=a["name"], to=b["name"], lv_from=a["lv1"], lv_to=b["lv0"]))
    return out
