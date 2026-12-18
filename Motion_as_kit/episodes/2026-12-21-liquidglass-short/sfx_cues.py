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

# ---- frame 0: the glass wakes up under the first frame of the loop
S.hit(0.03, "glass_chime_high", g("glass_chime_high", -1))
S.hit(0.08, "ui_swipe", g("ui_swipe", 1), pan=0.25, rate=0.9)            # the pointer gliding in

# ---- A: the button melts, splits off again, melts in slow motion
S.hit(hover1, "soft_tap", g("soft_tap", 1), rate=1.15)
S.hit(press1, "ui_pop", g("ui_pop", 0)); S.hit(press1 + 0.01, "mouse_click", g("mouse_click", -5))
S.hit((m0a + m1a) / 2, "refraction_swoosh", g("refraction_swoosh", 0), rate=1.0)      # the droplet flows in (loudest mid-merge)
S.hit(m1a, "glass_chime_low", g("glass_chime_low", -1), rate=1.0)                      # merged
S.hit(pendA, "ui_ping", g("ui_ping", -1), rate=1.3)                                    # "Deploying": the spinner
S.hit(succA, "success_ding", g("success_ding", 0)); S.hit(succA + 0.02, "glass_chime_mid", g("glass_chime_mid", -1))   # "Deployed": the swell and the glow
S.hit(resetA - 0.02, "mouse_click", g("mouse_click", -6), rate=0.95); S.hit(resetA, "ui_pop", g("ui_pop", -2), rate=0.9)  # Start over
S.hit(resetA + 0.3, "refraction_swoosh", g("refraction_swoosh", -1), rate=0.85)       # the droplet splits off
S.hit(resetEndA, "glass_chime_high", g("glass_chime_high", -1), rate=1.0)              # apart again
S.hit(t(L1, "glass") + 0.05, "whoosh_soft", g("whoosh_soft", 0), rate=0.9)             # the camera pushes in for the macro
S.hit(hover2, "soft_tap", g("soft_tap", 1), rate=1.0)
S.hit(press2, "ui_pop", g("ui_pop", 0)); S.hit(press2 + 0.01, "mouse_click", g("mouse_click", -5))
S.hit(t(L1, "flows") + 0.1, "refraction_swoosh", g("refraction_swoosh", 1), rate=0.7)  # the slow melt: one long, low swoosh
S.hit(m1b, "glass_chime_low", g("glass_chime_low", 0), rate=0.9)
S.hit(pendB, "ui_ping", g("ui_ping", -1), rate=1.3)
S.hit(succB, "success_ding", g("success_ding", 1)); S.hit(succB + 0.02, "confirm_chime", g("confirm_chime", -2))   # on the music's drop
S.hit(succB + 0.04, "glass_cascade", g("glass_cascade", 0))

# ---- the page scrolls between beats (the first whip leaves the macro on the drop)
for i, (a, b) in enumerate(whips):
    S.hit((a + b) / 2, "whoosh_soft", g("whoosh_soft", -3 if i != 4 else -1), pan=(-0.15 if i % 2 else 0.15))

# ---- B: the wall of twenty
S.ticks(wall0, wall0 + 19 * 0.04, 20, "soft_tap", g("soft_tap", 0), 0.85, 1.6)
S.hit(t(L2, "twenty") + 0.04, "glass_chime_high", g("glass_chime_high", 0))
S.hit(t(L2, "drawn") + 0.1, "refraction_swoosh", g("refraction_swoosh", -2), rate=1.2)  # the light wave over the chips

# ---- C: the lens travels (the pointer clicks the destination, the lens glides there), the figure is a drum the lens turns
S.hit(mv1[0] - 0.02, "mouse_click", g("mouse_click", -6)); S.hit(mv1[0] - 0.02, "soft_tap", g("soft_tap", 0))
S.hit((mv1[0] + mv1[1]) / 2, "refraction_swoosh", g("refraction_swoosh", 0), rate=1.15)
S.hit((mv1[0] + mv1[1]) / 2 + 0.02, "count_roll", g("count_roll", 0), rate=1.15)
S.hit(mv1[1] + 0.02, "glass_chime_mid", g("glass_chime_mid", -1))
S.hit(mv2[0] - 0.12, "mouse_click", g("mouse_click", -6))
S.hit((mv2[0] + mv2[1]) / 2, "refraction_swoosh", g("refraction_swoosh", 1), rate=0.9)
S.hit((mv2[0] + mv2[1]) / 2 + 0.02, "count_roll", g("count_roll", 0), rate=0.9)
S.hit(mv2[1] + 0.02, "glass_chime_low", g("glass_chime_low", -1))

# ---- D: the bead: drag to confirm, let go early and it springs back
S.hit(a1g, "soft_tap", g("soft_tap", 1), rate=0.9)
S.hit((a1d0 + a1d1) / 2, "ui_swipe", g("ui_swipe", 1), rate=0.9)
S.hit(a1d1, "confirm_chime", g("confirm_chime", -1))
S.hit(a1sent, "success_ding", g("success_ding", -1), rate=1.1)
S.hit(a1reset, "whoosh_soft", g("whoosh_soft", -4), rate=1.2)
S.hit(a2g, "soft_tap", g("soft_tap", 1), rate=0.9)
S.hit((a2g + a2d1) / 2, "ui_swipe", g("ui_swipe", 0), rate=0.8)
S.hit(a2rel, "ui_pop", g("ui_pop", 0), rate=0.9)
S.hit(a2rel + 0.1, "refraction_swoosh", g("refraction_swoosh", -1), rate=1.3)            # it springs back
for k, (db, rt) in enumerate([(-1, 1.0), (-8, 1.2), (-14, 1.4)]):                         # it bounces off the end of the track (scenes/parts2.ts Slide.squash)
    S.hit(a2rel + (0.5 + k) / 2.8, "soft_tap", g("soft_tap", db), rate=rt)
S.hit(a2rel + 0.62, "glass_chime_low", g("glass_chime_low", -4), rate=1.1)

# ---- E: the catch card (calmer: the music is in its break): the card lands with the whip, a row on the beat before its word, a tick on every marked word
S.hit(card + 0.04, "ui_chime", g("ui_chime", 0), rate=0.9)
for i, r in enumerate(rows):
    S.hit(r + 0.05, "soft_tap", g("soft_tap", 2), rate=0.8 - 0.03 * i)
    S.hit(r + 0.07, "glass_chime_low", g("glass_chime_low", -5), rate=1.0 - 0.07 * i)
for m in marks:
    S.hit(m, "soft_tap", g("soft_tap", -7), rate=1.5)

# ---- F: the subscribe card (the channel's graphic: scenes/main.ts subscribe() from t0 = "Subscribe" - 0.55: its first click lands on the word)
for dt, name, db in [(0.02, "whoosh_soft", -24), (0.9, "mouse_click", -18), (0.92, "ui_blip", -22), (1.45, "mouse_click", -19), (1.47, "confirm_chime", -21)]:
    S.hit(sub0 + dt, name, db + 5)

# ---- G: "Watch it melt again": the pointer comes in and clicks "Start over" on the word, the droplet splits off, the clip loops
S.hit(resetC - 0.7 + 0.05, "ui_swipe", g("ui_swipe", -2), pan=0.25, rate=0.9)
S.hit(resetC, "mouse_click", g("mouse_click", -8), rate=0.9)
S.hit(resetC + 0.3, "refraction_swoosh", g("refraction_swoosh", 0), rate=0.85)
S.hit(resetC + 0.82, "glass_chime_high", g("glass_chime_high", -2))
