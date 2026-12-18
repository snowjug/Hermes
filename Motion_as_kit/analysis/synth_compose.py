"""synth_compose: what turns a mood into a composed piece.

* Hook: a hand-composed melodic identity (cells A, A2, B, B2 in scale steps relative to the chord root) that is snapped to chord tones on the strong
  beats, so it fits any progression; it is played whole in the drops, teased as a fragment in the intro and build, and developed (octave, harmony a third
  below, answer) in later sections. play_hook() places it on the lead stem and logs every note.
* boundaries(): what happens at every section boundary of the form: a riser that ends on the bar line, a reverse cymbal, an impact on the downbeat, a
  drum fill in the bar before, a breath (a beat of silence) before the hit, a downlifter into breaks and the outro, the button on the last bar line.
  Everything lands on bar lines computed from the grid and is logged in Piece.events.
"""
from __future__ import annotations

import numpy as np

import synth_lib as L
from synth_lib import ns, mtof
from synth_theory import Motif, degree_note

TRIAD = (0, 2, 4)  # scale steps (mod 7) above a chord root that are chord tones; a 7th chord adds 6


class Hook:
    """cells: dict name -> [(step16, len16, degree)]. Chord-relative hooks (absolute=False): degrees are scale steps above the chord root, so the same
    cell follows any progression. Absolute hooks: degrees are scale steps above the tonic (a tune written against a known progression); every note on a
    strong beat (a downbeat or a note of 4+ steps) is still moved to the nearest chord tone, unless its degree is in `color` (allowed unresolved: a 9th, a
    lydian fourth). phrase / second: which cell plays in bar 1..4 of a phrase, and in the answering phrase."""

    def __init__(self, name: str, cells: dict, octave: int = 5, phrase=("A", "A2", "B", "B2"), second=("A", "A2", "B", "C"), color=(), absolute: bool = False,
                 tones=TRIAD):
        self.name, self.cells, self.octave, self.phrase_order, self.second_order, self.color = name, cells, octave, phrase, second, set(color)
        self.absolute, self.tones = absolute, tuple(tones)
        for k in ("A2", "B", "B2", "C"):
            self.cells.setdefault(k, self.cells["A"] if k != "C" else self.cells.get("B2", self.cells["A"]))

    def cell(self, i: int, second: bool = False) -> list:
        order = self.second_order if second else self.phrase_order
        return self.cells[order[i % 4]]


def snapped(rel: int, strong: bool, color: bool, tones=TRIAD) -> int:
    """The chord tone nearest to `rel` (scale steps above the chord root) when the note is on a strong beat, else `rel` itself."""
    if not strong or color:
        return rel
    return min(range(rel - 3, rel + 4), key=lambda c: (abs(c - rel) if c % 7 in tones else 99, c))


def hook_bar(P, b: int, hook: Hook, i: int, second: bool = False, shift: int = 0, frag: int | None = None, octave: int | None = None) -> list:
    """Notes [(time, midi, length_s)] of bar b: cell i of the hook's phrase, kept on chord tones where it matters, moved by `shift` scale steps (7 = an octave)."""
    cell = hook.cell(i, second)
    if frag:
        cell = cell[:frag]
    cd = P.chord(b)["deg"] if hook.absolute else 0
    notes = []
    for s, ln, off in cell:
        strong = s % 8 == 0 or ln >= 4
        color = ln >= 4 and ((off - cd) in hook.color or off in hook.color)
        o = snapped(off - cd, strong, color, hook.tones)
        m = P.scale_pitch(b, o + shift, hook.octave if octave is None else octave)
        notes.append((P.ts(b, s), m, ln * P.beat / 4))
    # keep the bar's contour inside a 2-octave lead register: move the whole bar by an octave rather than breaking the line
    if notes:
        lo, hi = 12 * (hook.octave + 1) - 5, 12 * (hook.octave + 1) + 21
        ms = [m for _, m, _ in notes]
        sh = -12 if max(ms) > hi else (12 if min(ms) < lo else 0)
        notes = [(t, m + sh, d) for t, m, d in notes]
    return notes


def play_hook(P, b: int, hook: Hook, voice, gain: float, i: int, second: bool = False, shift: int = 0, frag: int | None = None, octave: int | None = None,
              dur_scale: float = 1.0, release: float = 0.25, pan: float = 0.0, track: str = "lead", harmony_steps: int = 0, vel_curve: float = 1.0, log: bool = True) -> None:
    """Place one bar of the hook with voice(freq, nsamples). harmony_steps (e.g. -2): a second voice that many scale steps away (a parallel third)."""
    for t, m, d in hook_bar(P, b, hook, i, second, shift, frag, octave):
        dur = d * dur_scale + release
        P.put(track, voice(float(mtof(m)), ns(dur)), t, gain, pan)
        if log and track == "lead":
            P.lead_notes.append((round(t, 6), int(m), round(d, 4)))
    if harmony_steps:
        for t, m, d in hook_bar(P, b, hook, i, second, shift + harmony_steps, frag, octave):
            P.put(track, voice(float(mtof(m)), ns(d * dur_scale + release)), t, gain * 0.7, -pan)


def motif_of(hook: Hook) -> Motif:
    """The hook as an old-style Motif (for the moods that still use melody())."""
    m = Motif.__new__(Motif)
    m.lo, m.hi = -2, 11
    m.A, m.A2, m.B, m.B2 = (hook.cells[k] for k in ("A", "A2", "B", "B2"))
    return m


# ------------------------------------------------------------------ drum fills (the bar before a boundary)
def fill_snare(P, b: int, snare, g0: float = 0.3, g1: float = 1.0, start: int = 8, count: int = 8) -> None:
    P.roll("drums", snare, b, start, 15, count, g0, g1)


def fill_toms(P, b: int, toms: list, g: float = 0.8, start: int = 10) -> None:
    for k, s in enumerate(range(start, 16)):
        P.hit("drums", toms[min(k * len(toms) // max(1, 16 - start), len(toms) - 1)], P.ts(b, s), g * (0.6 + 0.4 * k / max(1, 15 - start)), pan=-0.4 + 0.15 * k)


def fill_hats(P, b: int, hat, g: float = 0.7) -> None:
    """Accelerating hat stutter over the second half of the bar, on the 32nd grid."""
    for k in range(16):
        P.hit("drums", hat, P.tb(b, round((2.0 + 2.0 * (1 - (1 - k / 16) ** 1.6)) * 8) / 8), g * (0.3 + 0.7 * k / 16), pan=0.3)


# ------------------------------------------------------------------ boundaries
def boundary_plan(P, rise_bars=None) -> list[dict]:
    """What happens at each boundary of the form (the same decisions for the drum fills the moods program and for boundaries()):
    [{j, bar, t, major (the energy lifts), fall (it drops), riser (bars), hit, fill, stop}]."""
    out = []
    for j in range(1, len(P.secs)):
        prev, cur = P.secs[j - 1], P.secs[j]
        B = cur["bar0"]
        up = cur["lv0"] - prev["lv1"]
        major = cur["kind"] in ("drop", "drop2") or up >= 0.22
        fall = (cur["kind"] in ("breakdown", "outro") and prev["lv1"] - cur["lv0"] >= 0.2) or up <= -0.3
        rb = cur["riser"] if cur["riser"] is not None else (rise_bars or (min(prev["bars"], 2 if (prev["kind"] == "build" or prev["bars"] >= 4) else 1) if major else 0))
        rb = min(int(rb), prev["bars"]) if rb else 0
        out.append(dict(j=j, bar=B, t=P.tb(B), major=major, fall=fall, riser=rb, hit=bool(cur["hit"] if cur["hit"] is not None else major),
                        fill=bool((cur["fill"] if cur["fill"] is not None else (major or fall)) and B >= 1), stop=bool(cur["stop"])))
    return out


def fill_plan(P) -> set[int]:
    """The bars that get a drum fill (the bar before a boundary): a mood leaves the second half of those bars free for it."""
    return {x["bar"] - 1 for x in boundary_plan(P) if x["fill"]}


def boundaries(P, riser=None, boom_g: float = 0.9, crash_g: float = 0.5, rev_g: float = 0.35, boom_args=(1.8, 90.0, 32.0), button=None, down: bool = True,
               rise_bars=None, hit=None, fill=None, down_gain: float = 0.7) -> None:
    """Riser / reverse cymbal / impact / fill / breath at every boundary of the form that lifts the energy, a downlifter where it falls, the button at the end.
    riser: dict(f0, f1, tone, curve, q, gain); hit(P, t, bar): the style's own hit on the downbeat; fill(P, bar): the style's drum fill in the bar before."""
    rs = dict(f0=250.0, f1=9000.0, tone=None, curve=2.2, q=1.4, gain=0.55)
    rs.update(riser or {})
    for x in boundary_plan(P, rise_bars):
        j, B, tB = x["j"], x["bar"], x["t"]
        if x["riser"]:
            dur = x["riser"] * P.bar
            P.put_end("fx", L.noise_riser(dur, rs["f0"], rs["f1"], P.seed + j, rs["tone"], rs["curve"], rs["q"]), tB, rs["gain"])
            P.log("riser", tB - dur, bar=B, bars=x["riser"], ends=round(tB, 6))
        if x["hit"]:
            P.put_end("fx", L.crash(P.seed + 90 + j, 1.8)[::-1].copy(), tB, rev_g)
            P.log("reverse_cymbal", tB - 1.8, bar=B, ends=round(tB, 6))
            P.put("fx", L.boom(boom_args[0], boom_args[1], boom_args[2], P.seed + j), tB, boom_g)
            P.put("fx", L.crash(P.seed + 40 + j, 2.4), tB, crash_g)
            P.log("impact", tB, bar=B)
            if hit:
                hit(P, tB, B)
            P.stops.append(tB)
        if x["fill"] and fill:
            fill(P, B - 1)
            P.log("fill", P.tb(B - 1), bar=B - 1)
        if x["stop"] and tB not in P.stops:
            P.stops.append(tB)
        if x["fall"] and down:
            dl = L.noise_riser(P.bar * 1.5, rs["f1"] * 0.55, rs["f0"] * 1.5, P.seed + 70 + j, None, 1.6, rs["q"])[:, ::-1].copy()
            P.put("fx", dl, tB, rs["gain"] * down_gain)
            P.put("fx", L.boom(1.4, boom_args[1] * 0.9, boom_args[2], P.seed + 80 + j, 0.3), tB, boom_g * 0.45)
            P.log("downlifter", tB, bar=B)
    te = P.end_t()
    P.put("fx", L.boom(2.0, boom_args[1] * 0.8, boom_args[2], P.seed + 5, 0.4), te, boom_g * 0.7)
    P.put("fx", L.crash(P.seed + 6, 2.2), te, crash_g * 0.6)
    P.log("button", te, bar=P.N)
    P.stops.append(te)
    if button:
        button(P, te)
