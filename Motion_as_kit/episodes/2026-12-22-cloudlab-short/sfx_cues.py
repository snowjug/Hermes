# The sound cue sheet of the Cloud Lab Short, run by analysis/sfx_mix.py (cue, bed, LY, DUR, EP in scope). The sound of the world is paper: every effect
# sits on something scenes/main.ts draws (the same anchors, the same offsets): the opening sweep, the seven discs popping in, the scissors cutting the dotted
# line, an iris of light per light (a glass swoosh + a chime pitched to the light + the call's word flipping), the lights collapsing into the cloud, the
# call cycling, the wordmark's letters landing, the eight small clouds dealt like cards, the folder, the hang tags, the subscribe card's clicks.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
G = 6.0   # every effect is ducked 7 dB while the voice speaks and the paper sounds are soft: lift the whole sheet
g = lambda n, d=0.0: _cat[n]["gain_db"] + d + G
t = S.t
L_HOOK, L_RULE, L_REV, L_FEAT, L_CATCH, L_SUB = "One cloud", "Same seed", "That's Cloud Lab", "Eight kinds", "The catch", "Subscribe for"
NAMES = ["High altitude", "Silver lining", "Pastel dawn", "Golden hour", "Afterglow", "Storm light", "Moonlight"]
name_t = [t(n) for n in NAMES]
line = lambda q: t(q)

# a whisper of air under everything (paper world)
bed("room_tone", 0.0, DUR, _cat["room_tone"]["gain_db"] - 4)

# ---- the opening: the cloud sweeps in parallax, the sheets settle
S.hit(0.04, "paper_rustle", g("paper_rustle", 1.5))
S.hit(0.16, "paper_slide", g("paper_slide", 0.5), pan=-0.2)
S.hit(1.18, "paper_slap", g("paper_slap", -3), rate=0.8)

# ---- "Seven lights": seven discs pop in, a tick each, rising
t_d0 = t(L_HOOK, "seven") + 0.03
for i in range(7):
    S.hit(t_d0 + 0.075 * i + 0.07, "ui_pop", g("ui_pop", 0.5), rate=0.86 + 0.07 * i, pan=-0.35 + 0.115 * i)

# ---- "Watch the shape": scissors cut the dotted line (7 snips a second for 1.15 s), the line closes
t_c0 = t(L_HOOK, "watch") - 0.12
S.ticks(t_c0 + 0.05, t_c0 + 1.1, 8, "scissor_snip", g("scissor_snip", 0.5), 0.95, 1.12, pan=0.0)
S.hit(t_c0 + 1.2, "paper_slap", g("paper_slap", -2), rate=1.1)

# ---- the seven lights: one iris each (starts 0.07 s before the name), a chime pitched to the light, the call's word flips
FX = {
    "High altitude": ("glass_chime_high", 1.00, -1.5, 1.00),
    "Silver lining": ("glass_chime_mid", 1.12, -1.5, 1.08),
    "Pastel dawn": ("glass_chime_high", 0.89, -2.0, 0.94),
    "Golden hour": ("glass_chime_mid", 0.94, -1.0, 1.02),
    "Afterglow": ("glass_chime_low", 0.90, -1.0, 0.92),
    "Storm light": ("glass_chime_low", 0.70, -2.5, 0.80),
    "Moonlight": ("glass_chime_low", 0.78, -1.5, 0.86),
}
for i, nm in enumerate(NAMES):
    tn = name_t[i]
    ch, cr, cdb, wr = FX[nm]
    S.hit(tn - 0.07 + 0.30, "refraction_swoosh", g("refraction_swoosh", 0.5), rate=wr, pan=(-0.3 if i % 2 else 0.3))
    S.hit(tn + 0.02, ch, g(ch, cdb), rate=cr)
    S.hit(tn + 0.06, "paper_flip", g("paper_flip", -5.5), rate=0.94 + 0.05 * (i % 3), take=i % 2)
    if i == 0:
        S.hit(tn - 0.02 + 0.15, "card_deal", g("card_deal", 2), rate=0.9)           # the call slides in
S.hit(name_t[5] + 0.0, "sub_drop", g("sub_drop", -3.5))                                # a storm
S.hit(name_t[5] + 0.02, "impact_small", g("impact_small", -6), rate=0.7)
S.hit(name_t[4] + 0.02, "sub_drop", g("sub_drop", -7), rate=1.4)                       # the sun going down

# ---- "Same seed, same shape": the lights collapse into the cloud (a reverse whoosh ending when they are gone), the form is left
t_same = t(L_RULE, "same")
S.hit(t_same - 0.12 + 0.9, "whoosh_reverse", g("whoosh_reverse", -0.5))
S.hit(t_same - 0.12 + 0.95, "thump", g("thump", -2), rate=0.9)
S.hit(t(L_RULE, "seed") - 0.02, "paper_slide", g("paper_slide", -0.5), rate=1.1)       # the highlighter swipes the constants
S.hit(t(L_RULE, "shape") + 0.0, "ui_ping", g("ui_ping", -1.5), rate=0.75)              # the cut line pulses
# "Only the light changes": the call and the picker run through the seven again, 7 ticks rising
S.ticks(t(L_RULE, "only"), t(L_RULE, "changes", end=True) - 0.05, 7, "ui_tick", g("ui_tick", 2), 0.9, 1.6)
S.hit(t(L_RULE, "changes", end=True) + 0.1, "paper_slide", g("paper_slide", -1), rate=0.85, pan=0.2)   # the call leaves

# ---- "That's Cloud Lab": the wordmark's letters land, the source tag pops
t_w0 = line(L_REV) + 0.02
for i, ch in enumerate("CLOUD LAB"):
    if ch == " ":
        continue
    S.hit(t_w0 + 0.055 * i + 0.30, "paper_slap", g("paper_slap", -2.5 + (1.5 if i >= 6 else 0)), rate=0.85 + 0.045 * i, pan=-0.3 + 0.075 * i)
S.hit(t(L_REV, "lab") + 0.02, "thunk_stamp", g("thunk_stamp", 2))
S.hit(t(L_REV, "free") - 0.05, "ui_pop", g("ui_pop", 0.5), rate=1.25)
S.hit(line(L_FEAT) - 0.35 + 0.1, "whoosh_soft", g("whoosh_soft", -1.5), rate=1.1)

# ---- "Eight kinds of cloud": eight small clouds dealt like cards
t_f0 = t(L_FEAT, "eight") + 0.1
for i in range(8):
    S.hit(t_f0 + 0.105 * i + 0.08, "card_deal", g("card_deal", 1.5), rate=0.9 + 0.045 * i, pan=-0.4 + 0.115 * i, take=i % 2)

# ---- "copy one folder and serve it"
S.hit(t(L_FEAT, "copy") - 0.4 + 0.28, "paper_slap", g("paper_slap", -1), rate=0.78)                    # the folder lands
S.hit(t(L_FEAT, "copy") + 0.0, "paper_slide", g("paper_slide", 0.5), rate=1.0, pan=0.25)              # the copy slides out
S.hit(t(L_FEAT, "serve") - 0.05 + 0.1, "ui_blip", g("ui_blip", -1), rate=1.15)                        # the HTTP tag

# ---- "The catch": two hang tags swing in
t_tag1 = t(L_CATCH, "needs") - 0.3
t_tag2 = t(L_CATCH, "gives") - 0.1
S.hit(t_tag1 + 0.22, "impact_small", g("impact_small", -3), rate=0.78)
S.hit(t_tag1 + 0.2, "whoosh_soft", g("whoosh_soft", -2), rate=0.8, pan=-0.3)
S.hit(t_tag2 + 0.22, "impact_small", g("impact_small", -2), rate=0.68)
S.hit(t_tag2 + 0.2, "whoosh_soft", g("whoosh_soft", -2), rate=0.74, pan=0.3)
S.hit(t_tag2 + 0.3, "ui_error", g("ui_error", -4), rate=0.9)
S.hit(t(L_SUB, "subscribe") - 0.95 + 0.1, "whoosh_soft", g("whoosh_soft", -3), rate=1.2)              # the tags leave

# ---- the subscribe card (scenes/main.ts: subscribe() from t0 = "Subscribe" - 0.9, its first click lands on the word)
t0 = t(L_SUB, "subscribe") - 0.9
for dt, name, db in [(0.02, "whoosh_soft", -24), (0.9, "mouse_click", -18), (0.92, "ui_blip", -22), (1.45, "mouse_click", -19), (1.47, "confirm_chime", -21)]:
    S.hit(t0 + dt, name, db + 6)

# ---- the card leaves, the plate is the opening frame again (a loop): a last rustle
S.hit(DUR - 0.78 + 0.1, "paper_slide", g("paper_slide", -2), rate=0.9)
S.hit(DUR - 0.9, "paper_rustle", g("paper_rustle", -3))
