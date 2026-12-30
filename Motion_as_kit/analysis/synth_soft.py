"""synth_soft: the drum-free beds (owner, 30 Dec, daily/FEEDBACK-30DEC.md: "annoying ... like snare drum").

Soft, warm pads over a quiet low note, slow chords and an even level from start to end: no kick, snare, hat, clap or rim, no riser, impact, pump,
filter sweep, breath dip or intensity arc (so the bed never jumps in a pause). make_music.render uses one of these for every bed unless percussion
is asked for explicitly."""
from __future__ import annotations

import numpy as np

import synth_lib as L
from synth_lib import mtof, ns
from synth_moods import chord_span, mixset, mood, pick

SOFT = ("warm-pad", "soft-keys")

# (degrees, chord kinds): gentle major-key loops; two of them are chained so a long video does not hear one four-chord loop for nine minutes
_LOOPS = [((0, 5, 3, 4), ("add9", "7", "add9", "sus4")), ((3, 0, 5, 4), ("add9", "add9", "7", "sus2")),
          ((0, 2, 3, 3), ("add9", "7", "7", "add9")), ((5, 3, 0, 4), ("7", "add9", "add9", "sus2"))]


def _progression(P) -> None:
    a = pick(P, _LOOPS)
    b = pick(P, [x for x in _LOOPS if x != a])
    P.set_progression(list(a[0]) + list(b[0]), list(a[1]) + list(b[1]), bpc=2, octave=3, lo=52, hi=72)


def _low(freq: float, n: int) -> np.ndarray:
    """A sine an octave under the pad with a slow swell: felt, never a thump."""
    t = L.tt(n)
    x = np.sin(L.TAU * freq * t) + 0.12 * np.sin(L.TAU * 2 * freq * t)
    return x * L.asr(n, 0.9, 1.8)


def _pads(P, cut: float) -> None:
    for b in range(0, P.N, P.bpc):
        t0, ln = chord_span(P, b, 2.0)
        if b + P.bpc >= P.N:
            ln = max(ln, ns(P.T - t0))
        att = 0.8 if b == 0 else 1.8
        P.put("harmony", L.v_pad(tuple(P.chord(b)["voiced"]), ln, 5, 9, cut, att, 2.0), t0, 0.8)
        P.put("bass", _low(float(mtof(P.bass_root(b, 3))), ln), t0, 0.6)


def _even(P, rev_wet: float, **lvl):
    """One warm, steady mix: nothing pumps, sweeps, dips or swells."""
    return mixset(rev=dict(harmony=(3.2, rev_wet, 0.02, 4200)), sat=1.05, lp=6500, carve=3.0, sweep=None, breath=(1.0, 0.0),
                  arc=dict(floor_db=-1.0), glue=(-18, 1.5), width=1.1, chorus=dict(harmony=(7.0, 0.23, 0.3)),
                  lvl=dict(harmony=-3, bass=-10, **lvl))


@mood("warm-pad", (60, 84, 70), "C major", blurb="drum-free: slow warm pads over a soft low note, nothing percussive",
      style="the default under a voice: calm, explain, tools")
def warm_pad(P):
    _progression(P)
    _pads(P, 1300)
    return _even(P, 0.35)


@mood("soft-keys", (60, 84, 72), "G major", blurb="drum-free: warm pads with a sparse soft electric piano, nothing percussive",
      style="a little more movement: guides, lists")
def soft_keys(P):
    _progression(P)
    _pads(P, 1000)
    for b in range(P.N):
        notes = P.chord(b)["voiced"]
        for beat, k in ((0, len(notes) - 1), (2, 1)):
            f = float(mtof(notes[(k + b // 2) % len(notes)] + 12))
            x = L.v_epiano(f, ns(P.beat * 3), 0.35, 1.6) * L.asr(ns(P.beat * 3), 0.05, 0.4)
            P.put("harmony", x, P.tb(b, beat), 0.16, pan=-0.25 if beat else 0.25)
    return _even(P, 0.4)
