# The sound cue sheet of the Liquid Glass Short, run by analysis/sfx_mix.py (cue, bed, typing, LY, DUR, EP in scope). The sound of the world is GLASS: chimes that
# ring when a piece settles, a refraction swoosh while the droplet flows, soft taps as chips pop in, a click for every press. Every cue sits on something scenes/main.ts
# draws, at the same instant (the formulas below repeat the plate's: press, merge, settle, reset, scroll, wall, lens, bead, card rows, subscribe card); the music's riser
# ends on the bar line 6.52, where the second "Deployed" lands (impact + drop of the music = the swell and the flash of the picture).
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
BOOST = 5.0   # the catalogue gains are for a bed-heavy mix; glass tones must be heard over a calm voice (tuned by the stems: SFX peaks about -17 dBFS against the voice's -2)
g = lambda n, d=0.0: _cat[n]["gain_db"] + d + BOOST


def P(tt, name, take, rate, d=0.0, **kw):
    """A pitched cue. take and rate are fixed so that its partials land on a tone of the bar's E-lydian chord (short-work/retune.py measures them, short-work/verify_audio.py checks the mix by FFT)."""
    S.hit(tt, name, g(name, d), take=take, rate=rate, **kw)


THUMP = 0.944                  # the thump falls B1 -> G1 (G is not in E lydian): one semitone down it falls A#1 -> F#1


t = S.t
L0, L1, L2, L3, L4, L5, L6, L7 = "Watch this button", "That arrow", "Liquid Glass", "selection travels", "Drag to confirm", "The catch", "Subscribe for", "melt again"
le = lambda q: S.line(q)["end"]
ls = lambda q: S.line(q)["start"]
ld = lambda q: S.line(q)["start"]

# ---- the plate's times (scenes/main.ts build())
press1 = t(L0, "melt") - 0.03
hover1 = press1 - 0.4
m0a = press1 + 0.12; m1a = m0a + 0.52; pendA = m1a + 0.06; succA = pendA + 0.36
resetA = t(L1, "separate") + 0.3; resetEndA = t(L1, "glass") + 0.35
press2 = t(L1, "press") - 0.03; hover2 = press2 - 0.38
m0b = press2 + 0.14; m1b = t(L1, "into") + 0.42; pendB = m1b + 0.12; succB = pendB + 0.55
resetC = t(L7, "melt") - 0.05
wall0 = t(L2, "twenty") - 19 * 0.04
mv1 = (t(L3, "travels") - 0.02, t(L3, "lens") + 0.1)
mv2 = (t(L3, "bends"), t(L3, "bends") + 0.85)
a1g = t(L4, "drag") + 0.06; a1d0 = a1g + 0.1; a1d1 = t(L4, "confirm") + 0.3; a1rel = a1d1 + 0.14; a1sent = a1d1 + 0.05; a1reset = t(L4, "let") + 0.04
a2g = t(L4, "let") + 0.42; a2d1 = t(L4, "springs") + 0.04; a2rel = a2d1 + 0.04
card = ls(L5) + 0.1 - 0.45
rows = [t(L5, "react") - 0.12, t(L5, "beta") - 0.1, t(L5, "one") - 0.1]
marks = [t(L5, "19"), t(L5, "4"), t(L5, "beta"), t(L5, "maintainer")]
sub0 = t(L6, "subscribe") - 0.55
whips = [(succB + 0.5, succB + 1.2), (le(L2) - 0.3, ls(L3)), (le(L3) - 0.16, ls(L4) + 0.05), (le(L4) + 0.35, ls(L5) + 0.1), (t(L5, "maintainer", end=True), t(L5, "maintainer", end=True) + 0.7)]

# ---- frame 0: the glass wakes up under the first frame of the loop (a short, clear G#6 before the first word; the closing chime of the last second wraps over the seam)
P(0.03, "glass_chime_high", 2, 0.9439, 4, length=0.6, fade=0.2)
S.hit(0.30, "ui_swipe", g("ui_swipe", 0), pan=0.25, rate=0.9)            # the pointer gliding in (its head fits: start 0.0)

# ---- A: the button melts, splits off again, melts in slow motion
S.hit(hover1, "soft_tap", g("soft_tap", 1), rate=1.15)
S.hit(press1, "ui_pop", g("ui_pop", 0)); S.hit(press1 + 0.01, "mouse_click", g("mouse_click", -5))
S.hit(press1, "thump", g("thump", -5), take=1, rate=THUMP)                              # body under the press (the bright glass palette has no low-mid)
S.hit((m0a + m1a) / 2, "refraction_swoosh", g("refraction_swoosh", 0), rate=1.0)      # the droplet flows in (loudest mid-merge)
P(m1a, "glass_chime_low", 3, 1.0595, -3)                                               # merged
P(pendA, "ui_ping", 1, 0.7492, -4)                                                     # "Deploying": the spinner
P(succA, "success_ding", 1, 0.9439, -2.5, length=0.4, fade=0.2)   # "Deployed": the swell and the glow (ONE bell, rung out by 2.55 s so it does not cover 'is a')
S.hit(resetA - 0.02, "mouse_click", g("mouse_click", -6), rate=0.95); S.hit(resetA, "ui_pop", g("ui_pop", -2), rate=0.9)  # Start over
S.hit(resetA + 0.3, "refraction_swoosh", g("refraction_swoosh", -3), rate=0.85)       # the droplet splits off
P(resetEndA, "glass_chime_high", 2, 0.9439, -1)                                        # apart again
S.hit(t(L1, "glass") + 0.05, "whoosh_soft", g("whoosh_soft", -6), rate=0.9)             # the camera pushes in for the macro
S.hit(hover2, "soft_tap", g("soft_tap", 1), rate=1.0)
S.hit(press2, "ui_pop", g("ui_pop", 0), rate=0.96); S.hit(press2 + 0.01, "mouse_click", g("mouse_click", -5), rate=1.04)
S.hit(press2, "thump", g("thump", -5), take=2, rate=THUMP)
S.hit(t(L1, "flows") + 0.1, "refraction_swoosh", g("refraction_swoosh", 1), rate=0.7)  # the slow melt: one long, low swoosh
P(m1b, "glass_chime_low", 3, 1.0595, 0)
P(pendB, "ui_ping", 2, 1.3348, -1)
# the drop (music impact + the second "Deployed" on the bar line 6.52, under "That's Liquid"): ONE bell on the F# chord, weight below the voice (sub + thump), no cascade
P(succB, "success_ding", 2, 1.0087, -5)
S.hit(succB - 0.01, "thump", g("thump", -2), take=2, rate=THUMP * 2)                      # an octave up at the drop (A#2 -> F#2 over the bar's F#2 bass): phones reproduce 90 Hz, not 46 Hz
S.hit(succB, "sub_drop", g("sub_drop", 1), take=1)

# ---- the page scrolls between beats (the first whip leaves the macro on the drop); the pan follows the camera's arcs, the pitch varies so that no whoosh repeats
for i, (a, b) in enumerate(whips):
    S.hit((a + b) / 2, "whoosh_soft", g("whoosh_soft", {0: -4.5, 4: -1}.get(i, -3)), pan=[0.2, -0.3, 0.15, 0.4, -0.4][i], rate=[1.0, 0.96, 1.04, 0.98, 1.02][i])

# ---- B: the wall of twenty (a tick per chip, exactly on the chips' 0.04 s grid, one take, +10 dB louder by the last one so the zipper audibly rises into "twenty")
for i in range(20):
    S.hit(wall0 + 0.04 * i, "soft_tap", g("soft_tap", -4 + 10 * i / 19), take=1, rate=0.85 + 0.75 * (i + 0.5) / 20)
P(t(L2, "twenty") + 0.04, "glass_chime_high", 2, 1.0595, -2)
S.hit(t(L2, "drawn") + 0.1, "refraction_swoosh", g("refraction_swoosh", -2), rate=1.2)  # the light wave over the chips

# ---- C: the lens travels (the pointer clicks the destination, the lens glides there), the figure is a drum the lens turns; the pan is the lens's side
S.hit(mv1[0] - 0.02, "mouse_click", g("mouse_click", -6)); S.hit(mv1[0] - 0.02, "soft_tap", g("soft_tap", 0))
S.hit((mv1[0] + mv1[1]) / 2, "refraction_swoosh", g("refraction_swoosh", 0), rate=1.15, pan=0.15)
S.hit((mv1[0] + mv1[1]) / 2 + 0.02, "count_roll", g("count_roll", 0), rate=1.15)
P(mv1[1] + 0.02, "glass_chime_mid", 3, 0.8909, -1, pan=0.25)
S.hit(mv2[0] - 0.12, "mouse_click", g("mouse_click", -6), rate=0.96)
S.hit((mv2[0] + mv2[1]) / 2, "refraction_swoosh", g("refraction_swoosh", 1), rate=0.9, pan=-0.15)
S.hit((mv2[0] + mv2[1]) / 2 + 0.02, "count_roll", g("count_roll", 0), rate=0.9)
P(mv2[1] + 0.02, "glass_chime_low", 3, 0.7937, -3, pan=-0.3)

# ---- D: the bead: drag to confirm, let go early and it springs back. ONE bell on "confirm" (the stressed word), no confirm_chime stacked on it
S.hit(a1g, "soft_tap", g("soft_tap", 1), rate=0.9)
S.hit((a1d0 + a1d1) / 2, "ui_swipe", g("ui_swipe", 1), rate=0.9, pan=0.15)
P(a1sent, "success_ding", 2, 0.8992, -4, pan=0.3)
S.hit(a1reset, "whoosh_soft", g("whoosh_soft", -4), rate=1.2, pan=-0.2)
S.hit(a2g, "soft_tap", g("soft_tap", 1), rate=0.9)
S.hit((a2g + a2d1) / 2, "ui_swipe", g("ui_swipe", 0), rate=0.8, pan=0.05)
S.hit(a2rel, "ui_pop", g("ui_pop", 0), rate=0.9)
S.hit(a2rel + 0.1, "refraction_swoosh", g("refraction_swoosh", -1), rate=1.3, pan=-0.2)  # it springs back
for k, (db, rt) in enumerate([(-1, 1.0), (-8, 1.2), (-14, 1.4)]):                         # it bounces off the end of the track (scenes/parts2.ts Slide.squash)
    S.hit(a2rel + (0.5 + k) / 2.8, "soft_tap", g("soft_tap", db), rate=rt, pan=-0.25)
P(a2rel + 0.62, "glass_chime_low", 2, 1.2599, -4, pan=-0.25)

# ---- E: the catch card (calmer: the music is in its break): the card lands with the whip, a row on the beat before its word, a tick on every marked word
P(card + 0.04, "glass_chime_mid", 2, 0.8409, -4, length=0.3, fade=0.15)
for i, (r, (tk, rt)) in enumerate(zip(rows, [(3, 1.0595), (3, 1.0595), (2, 0.8409)])):
    S.hit(r + 0.05, "soft_tap", g("soft_tap", 2), rate=0.8 - 0.03 * i)
    P(r + 0.07, "glass_chime_low", tk, rt, -5)
for m in marks:
    S.hit(m, "soft_tap", g("soft_tap", -7), rate=1.5)

# ---- F: the subscribe card (the channel's graphic: scenes/main.ts subscribe() from t0 = "Subscribe" - 0.55: its first click lands on the word). Quiet: the call to action stays clear
# (no whoosh: the fifth whip already carries the card in; the clicks keep the picture's click times 0.9 / 1.45 s)
S.hit(sub0 + 0.9, "mouse_click", -19, rate=0.97)
P(sub0 + 0.92, "ui_blip", 2, 1.0198, -7)
S.hit(sub0 + 1.45, "mouse_click", -19, rate=1.03)
P(sub0 + 1.47, "confirm_chime", 2, 0.9439, -12)

# ---- G: "Watch it melt again": the pointer comes in and clicks "Start over" on the word, the droplet splits off, the clip loops
S.hit(resetC - 0.7 + 0.05, "ui_swipe", g("ui_swipe", -2), pan=0.25, rate=0.9)
S.hit(resetC, "mouse_click", g("mouse_click", -8), rate=0.9)
S.hit(resetC, "thump", g("thump", -6), take=1, rate=THUMP)
S.hit(resetC + 0.3, "refraction_swoosh", g("refraction_swoosh", 0), rate=0.85)
P(resetC + 0.82, "glass_chime_high", 1, 1.0595, -2)
P(resetC + 0.82 - DUR, "glass_chime_high", 1, 1.0595, -2)                               # the same chime's ring-out, wrapped onto the first frames of the loop (seamless seam)
