#!/usr/bin/env python3
"""lead_music.py: re-render the Stellarium bed (glitch-idm, seed and form from the episode's episode.json) WITH a topline.
The round-2 sound review (SE8) found one 4-bar loop and no lead. The engine is not edited: this wrapper monkey-patches the mood function so that after the original
arrangement (same rng draws: the lead uses its OWN rng) a lead track is added in the drops, then calls make_music.main() on the SCRATCH copy of the episode
(EPISODE=2026-12-19-stellarium-thumbwork), whose audio/ folder receives music_raw.wav + stems. Nothing in the real episode is touched.
usage: EPISODE=2026-12-19-stellarium-thumbwork nice -n 10 python3 lead_music.py [--plain] [--debug]   (--plain: the original arrangement without the lead: determinism check)"""
import sys, os
from pathlib import Path
import numpy as np

KIT = Path.home() / "hermes-run/Hermes/Motion_as_kit"
sys.path.insert(0, str(KIT / "analysis"))
assert os.environ.get("EPISODE", "").endswith("thumbwork"), "run this on the scratch episode only (EPISODE=2026-12-19-stellarium-thumbwork)"
import synth_lib as L  # noqa: E402
from synth_lib import ns  # noqa: E402
import synth_moods  # noqa: E402
import make_music as MM  # noqa: E402
from synth_theory import degree_note  # noqa: E402

PLAIN = "--plain" in sys.argv
DEBUG = "--debug" in sys.argv
sys.argv = [a for a in sys.argv if a not in ("--plain", "--debug")]
mtof = lambda m: 440.0 * 2 ** ((m - 69) / 12.0)

# ---------------------------------------------------------------- the topline
# The bed's progression is a 4-chord cycle of sus2 chords (see --debug): E sus2 (B E F) | A sus2 (A B E) | F sus2 (G C F) | E sus2, one chord per bar, and the
# form gives drop 1 = bars 7-14 (chords E E A F E E A F), drop 2 = bars 24-26 (E A F), the last drop = bars 35-36 (E E). The topline is written against those chords:
# on the beat (steps 0/4/8/12) only chord tones or the mode's neighbours, the phrygian sigh F -> E as the motif's cadence, an anticipation of the next E on the
# last sixteenths of the F bar. A cell is a list of (sixteenth step 0..15, length in sixteenths, MIDI note, level). E5 = 76.
E5, F5, G5, A5, B5, C6, D6, E6, F6, G6 = 76, 77, 79, 81, 83, 84, 86, 88, 89, 91
B4 = 71
CELL = {
    # drop 1: the call (E bars), the answer (E bar 2), then up the A and F bars and back down to the E
    ("drop", 0): [(0, 3, E5, 1.0), (4, 2, B4, 0.8), (6, 2, E5, 0.8), (8, 3, F5, 0.9), (12, 4, E5, 0.85)],
    ("drop", 1): [(0, 3, G5, 1.0), (4, 2, F5, 0.8), (6, 2, E5, 0.8), (8, 6, B4, 0.9)],
    ("drop", 2): [(0, 3, A5, 1.0), (4, 2, E5, 0.8), (6, 2, G5, 0.75), (8, 4, A5, 0.9), (12, 4, B5, 0.85)],
    ("drop", 3): [(0, 3, C6, 1.0), (4, 2, G5, 0.8), (6, 2, F5, 0.8), (8, 4, G5, 0.85), (14, 2, E5, 0.8)],
    # drop 1, second cycle: the same tune a fifth of the way higher at the peak (the high B), and the E anticipation into the impact at 36.3
    ("drop", 4): [(0, 3, E5, 1.0), (4, 2, B4, 0.8), (6, 2, E5, 0.8), (8, 3, F5, 0.9), (12, 4, B5, 0.85)],
    ("drop", 5): [(0, 3, G5, 1.0), (4, 2, F5, 0.8), (6, 2, E5, 0.8), (8, 6, B5, 0.9)],
    ("drop", 6): [(0, 3, A5, 1.0), (4, 2, B5, 0.8), (6, 2, G5, 0.75), (8, 4, A5, 0.9), (12, 4, B5, 0.9)],
    ("drop", 7): [(0, 3, C6, 1.0), (4, 2, G5, 0.8), (6, 2, F5, 0.8), (8, 4, G5, 0.85), (14, 2, E5, 0.9)],
    # drop 2 (57.9-65.1; chords E | A | F): a rising arpeggio figure answered by a falling one, a new contour
    ("drop2", 0): [(0, 2, E5, 0.9), (2, 2, G5, 0.75), (4, 2, B5, 0.8), (6, 2, D6, 0.85), (8, 8, B5, 1.0)],
    ("drop2", 1): [(0, 2, A5, 0.9), (2, 2, B5, 0.75), (4, 2, E6, 0.85), (6, 2, B5, 0.75), (8, 8, A5, 0.95)],
    ("drop2", 2): [(0, 2, C6, 0.9), (2, 2, A5, 0.75), (4, 2, G5, 0.8), (6, 2, F5, 0.8), (8, 8, E5, 0.95)],
    # the last drop (84.3-89.1; E sus2 twice): the drop-1 tune an octave up, resolving on a held E into the button chord at 89.1
    ("final", 0): [(0, 3, E6, 1.0), (4, 2, B5, 0.85), (6, 2, E6, 0.85), (8, 3, F6, 0.9), (12, 4, E6, 0.85)],
    ("final", 1): [(0, 3, G6, 1.0), (4, 2, F6, 0.85), (6, 2, E6, 0.85), (8, 8, E5, 1.0)],
}
GAIN = {"drop": 0.7, "drop2": 0.8, "final": 0.85}
ECHO = 0.30     # a single dotted-eighth echo (3 sixteenths) on the opposite side, at this fraction of the note's level


def voice(f, n):
    """A glassy FM lead: a bell-ish FM carrier with a short bright attack, then a soft decay (the mood's 'glass blips' grown up), a touch of detune for width."""
    t = np.arange(n) / L.SR
    idx = 2.2 * np.exp(-t / 0.09) + 0.35
    x = L.fm(f, 2.0, idx, n) * np.exp(-t / 0.55) + 0.5 * L.fm(f * 1.003, 1.0, 0.8 * np.exp(-t / 0.2) + 0.1, n) * np.exp(-t / 0.7)
    x *= L.asr(n, 0.004, min(0.25, n / L.SR * 0.5))
    return x


def add_lead(P):
    drops = [s for s in P.secs if s["kind"] == "drop"]
    first_drop, last_drop = (drops[0], drops[-1]) if drops else (None, None)
    notes = []
    for b in range(P.N):
        kind, i, n, name = P.info(b)
        s = P.secs[P.sec_of[b]]
        if kind == "drop" and s is first_drop and s is not last_drop:
            key = ("drop", i % 8)
        elif kind == "drop2":
            key = ("drop2", i % 3)
        elif kind == "drop" and s is last_drop:
            key = ("final", i % 2)
        else:
            continue
        cell = CELL.get(key)
        if not cell:
            continue
        sec = key[0]
        for (s16, ln16, m, lv) in cell:
            dur = ln16 * P.beat / 4 + 0.35
            t = P.ts(b, s16)
            pan = 0.18 * (1 if (s16 // 4) % 2 == 0 else -1)
            P.put("lead", voice(float(mtof(m)), ns(dur)), t, GAIN[sec] * lv, pan)
            P.put("lead", voice(float(mtof(m)), ns(0.5)), t + 3 * P.beat / 4, GAIN[sec] * lv * ECHO, -pan * 1.6)
            if sec == "final":      # the lift: a quiet octave above
                P.put("lead", voice(float(mtof(m + 12)), ns(dur)), t, GAIN[sec] * lv * 0.35, -pan)
            P.lead_notes.append((float(t), int(m), float(ln16 * P.beat / 4)))
            notes.append((b, round(float(t), 2), int(m)))
    if DEBUG:
        print("progression (deg, kind, voiced):", [(c["deg"], c["kind"], c["voiced"]) for c in P.prog])
        print("lead notes (bar, t, midi):", notes[:30], "...", len(notes))
        print("sections:", [(s["kind"], s["bar0"], s["bars"]) for s in P.secs])


spec = MM.MOODS["glitch-idm"]
_orig = spec["fn"]


LEAD_LVL = -4.0     # the engine balances every stem to (target + lvl) LUFS while it plays: the mood's lead sits at -6 (a decoration); a topline wants about -4


def patched(P):
    fx = _orig(P)
    if not PLAIN:
        add_lead(P)
        fx["lvl"] = {**fx["lvl"], "lead": LEAD_LVL}
    elif DEBUG:
        print("progression (deg, kind, voiced):", [(c["deg"], c["kind"], c["voiced"]) for c in P.prog])
        print("sections:", [(s["kind"], s["bar0"], s["bars"]) for s in P.secs])
    return fx


spec["fn"] = patched
sys.exit(MM.main())
