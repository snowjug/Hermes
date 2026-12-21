# The sound cue sheet of the Cloud Lab Short, run by analysis/sfx_mix.py (cue, bed, LY, DUR, EP, MODE in scope). The sound of the world is paper: every effect
# sits on something scenes/main.ts draws (the same anchors, the same offsets): the poster's seven strips lifting away and the layers slamming together, the
# seven discs popping in, the scissors cutting the dotted line, an iris of light per light (a glass swoosh + a chime in the key of the music + a paper texture
# + the call's word flipping), the lights collapsing into the cloud and the one-line card unfolding, the seven strips dropping in one by one, the wordmark's
# letters landing on the drop, the print of the real render, the eight small real prints dealt like cards, the scissors cutting `npm run build`, the folder, the hang
# tags, the subscribe card's clicks, the strips dropping back in for the loop. Round-2 sound review: batch/cloudlab/reviews/r2-short-sound_engineer.md.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE["whoosh_reverse"] = "end"        # the swell ENDS at the cue (the catalogue's placement), the swoosh's loudest point is AT the cue
MODE["refraction_swoosh"] = "peak"
G = 6.0   # every effect is ducked 7 dB while the voice speaks and the paper sounds are soft: lift the whole sheet
g = lambda n, d=0.0: _cat[n]["gain_db"] + d + G
t = S.t
# RE-SOUND (RUNBOOK section 18, 21 Dec 2026). X is S.hit for the cues that mark no change the viewer must notice: SFX_PROFILE=dense still plays them as before, the sparse mix leaves them out.
# The sparse profile ranks every transition above every impact, so the many small transitions of this sheet used up the whole hit budget (16 in 35 s) and the hook slap, the wordmark stamp
# and the two THE CATCH thumps were dropped in favour of whooshes. What is left is one transition per scene change, one hit on the hook / the stamp / each catch tag, and the end swell.
X = S.hit if globals().get("DENSE") else (lambda *a, **k: None)
SIGNATURE = "refraction_swoosh"   # the piece is built around the light: one glass swoosh per light (the seven names) and one for the storm light of the catch
L_HOOK, L_RULE, L_REV, L_FEAT, L_CATCH, L_SUB = "One cloud", "Same seed", "That's Cloud Lab", "Eight kinds", "The catch", "Subscribe for"
NAMES = ["High altitude", "Silver lining", "Pastel dawn", "Golden hour", "Afterglow", "Storm light", "Moonlight"]
name_t = [t(n) for n in NAMES]
line = lambda q: t(q)
L9, L10, L11, L12 = line(L_REV), line(L_FEAT), line(L_CATCH), line(L_SUB)

# a whisper of air under everything (paper world)
bed("room_tone", 0.0, DUR, _cat["room_tone"]["gain_db"] - 4)

# ---- the opening: the poster's layers hang apart, the seven strips lift away on "One cloud" (0.045 s apart), the layers slam together on the first beat
S.hit(0.04, "paper_rustle", g("paper_rustle", 0.5))
t_o0 = t(L_HOOK, "watch") - 0.30          # the poster stays through "One cloud. Seven lights." and lifts on "Watch the shape." (strips 0.07 s apart, 0.7 s each)
for k, dt in enumerate((0.15, 0.30, 0.45, 0.60)):
    S.hit(t_o0 + dt, "paper_flip", g("paper_flip", -4), rate=0.85 + 0.15 * k)
S.hit(t_o0 + 0.55, "whoosh_soft", g("whoosh_soft", -2), rate=1.2)
t_slam = S.beat_after(0.5)
S.hit(t_slam, "paper_slap", g("paper_slap", 1.5), rate=0.8)
S.hit(t_slam + 0.01, "thump", g("thump", -7), rate=1.1)

# ---- "Seven lights": seven discs pop in, a tick each, rising
t_d0 = t(L_HOOK, "seven") + 0.03
for i in range(7):
    S.hit(t_d0 + 0.075 * i + 0.07, "ui_pop", g("ui_pop", 0.5), rate=0.86 + 0.07 * i, pan=-0.35 + 0.115 * i)

# ---- "Watch the shape": scissors cut the dotted line (2.5 snips a second), the line closes just before the first light
t_c0 = t(L_HOOK, "watch") - 0.12
D = min(1.7, max(1.0, name_t[0] - 0.3 - t_c0))
for k, r in zip((6, 7, 8, 9), (0.95, 1.01, 1.07, 1.12)):                                         # the blades close at (k + 0.75) / 2.5 s: open = 0.5 + 0.5 sin(2 pi 2.5 t)
    S.hit((k + 0.75) / 2.5, "scissor_snip", g("scissor_snip", 0.5), rate=r)
S.hit(t_c0 + D, "paper_slap", g("paper_slap", -2), rate=1.1)

# ---- the three drops of the music (4.34 / 18.82 / 31.23 s: bar lines) get a hit of their own: the form is audible even under the voice
for td in (name_t[0], S.bar_after(L9), S.bar_after(L12 - 0.6)):
    S.hit(td, "boom_hit", -20.0, rate=1.3)

# ---- the seven lights: one iris each (starts 0.07 s before the name), a chime, a paper texture, the call's word flips.
#      The chimes ring a falling D-major scale (F#6 E6 D6 C#6 B5 A5 G5: takes pinned and measured by the sound review) in the key of the music
FX = {   # name: (chime, take (1-based), rate, dB, swoosh rate)
    "High altitude": ("glass_chime_high", 3, 1.059, -1.5, 1.00),
    "Silver lining": ("glass_chime_mid", 2, 1.000, -1.5, 1.08),
    "Pastel dawn": ("glass_chime_mid", 1, 1.000, -2.0, 0.94),
    "Golden hour": ("glass_chime_mid", 3, 1.059, -1.0, 1.02),
    "Afterglow": ("glass_chime_low", 2, 1.000, -1.0, 0.92),
    "Storm light": ("glass_chime_low", 1, 1.000, -2.5, 0.80),
    "Moonlight": ("glass_chime_low", 3, 1.000, -1.5, 0.86),
}
TEX = {  # a second texture for each light, instead of the same flip seven times: (sound, dB re catalogue, rate, kw)
    "High altitude": ("paper_flip", -5.5, 0.94, {}),
    "Silver lining": ("paper_slide", -5.0, 1.10, {}),
    "Pastel dawn": ("page_turn", -5.5, 1.0, {}),
    "Golden hour": ("paper_fold", -5.0, 1.05, {}),
    "Afterglow": ("paper_crumple", -6.0, 1.0, {"mode": "raw", "length": 0.45, "fade": 0.18}),
    "Storm light": ("paper_flip", -5.5, 0.8, {}),
    "Moonlight": None,
}
for i, nm in enumerate(NAMES):
    tn = name_t[i]
    ch, tk, cr, cdb, wr = FX[nm]
    S.hit(tn + 0.12, "refraction_swoosh", g("refraction_swoosh", 0.5), rate=wr, pan=(-0.3 if i % 2 else 0.3))
    S.hit(tn + 0.02, ch, g(ch, cdb), rate=cr, take=tk)
    if TEX[nm]:
        snd, db, rt, kw = TEX[nm]
        S.hit(tn + 0.06, snd, g(snd, db), rate=rt, **kw)
    if i == 0:
        S.hit(tn + 0.35 + 0.204, "card_deal", g("card_deal", 2), rate=0.9)           # the one-line call slides in (a beat after the first light)
S.hit(name_t[5] + 0.0, "sub_drop", g("sub_drop", -3.5))                                # a storm
S.hit(name_t[5] + 0.02, "impact_small", g("impact_small", -6), rate=0.7)
S.hit(name_t[4] + 0.02, "sub_drop", g("sub_drop", -7), rate=1.4)                       # the sun going down
t_bolt = S.beat_after(name_t[5] + 0.25)                                                # the paper bolt, on the beat of "light"
S.hit(t_bolt - 0.01, "zap_short", g("zap_short", -1), rate=0.8)
S.hit(t_bolt + 0.04, "boom_hit", g("boom_hit", -9), rate=0.7)

# ---- "Same seed, same shape": the lights collapse into the cloud (a reverse swell ending when they are gone, one soft tick as the cloud is left),
#      the one-line card unfolds into the whole call
t_same = t(L_RULE, "same")
S.hit(t_same + 0.78, "whoosh_reverse", g("whoosh_reverse", -0.5))
X(t_same + 0.78, "thump", g("thump", -2), rate=0.9)
S.hit(t_same + 0.15, "paper_fold", g("paper_fold", -1), rate=1.0)
S.hit(t(L_RULE, "seed") - 0.02, "paper_slide", g("paper_slide", -0.5), rate=1.1)       # the highlighter swipes the constants
S.hit(t(L_RULE, "shape") + 0.0, "ui_ping", g("ui_ping", -5.5), rate=0.75)              # the cut line pulses

# ---- "Only the light changes": the seven strips drop in one by one, the call's word flips with each
cyc0 = t(L_RULE, "only")
cycDt = (t(L_RULE, "changes", end=True) - 0.3 - cyc0) / 7
for i in range(7):
    ti = cyc0 + i * cycDt - 0.05
    S.hit(ti + 0.22, "paper_slap", g("paper_slap", -4 + 0.4 * i), rate=0.8 + 0.07 * i, pan=-0.45 + 0.15 * i)
# the strips lift away at the reveal (0.04 s apart): one flip and a soft whoosh, so the drop below stays audible
t_out = L9 - 0.32
X(t_out + 0.14, "paper_flip", g("paper_flip", -4), rate=1.0)
X(t_out + 0.2, "whoosh_soft", g("whoosh_soft", -3), rate=1.0)

# ---- "That's Cloud Lab": three letters land (the first, the middle, the last: first contact, 0.12 s apart), the thunk is on the bar line of the music's
#      second drop; then the source and the credit pop
t_w0 = L9 + 0.02
for i, db, rt in ((0, -14.0, 0.85), (4, -16.0, 1.0), (8, -15.0, 1.2)):
    S.hit(t_w0 + 0.03 * i + 0.185, "paper_slap", db, rate=rt, pan=-0.3 + 0.075 * i)
S.hit(S.bar_after(L9), "thunk_stamp", g("thunk_stamp", 0), take=1)
S.hit(t(L_REV, "lab", end=True) + 0.02 + 0.1, "ui_pop", g("ui_pop", 0.5), rate=1.25)    # the source card

# ---- "real-time": the print of the project's own render lands, tilted, and develops (shutter at first contact, the slap as it settles); it leaves before
#      the eight small prints
t_r0 = t(L_REV, "real-time") - 0.15
X(t_r0 + 0.02, "whoosh_soft", g("whoosh_soft", -2.5), rate=0.9, pan=0.2)
S.hit(t_r0 + 0.12, "camera_shutter", g("camera_shutter", -2), rate=1.0)
S.hit(t_r0 + 0.19, "paper_slap", g("paper_slap", 0.5), rate=0.75)
for k in range(6):                                                                                  # the print flips through the real lights (every 0.2 s from 0.7 s)
    X(t_r0 + 0.7 + 0.2 * k, "paper_flip", g("paper_flip", -8), rate=0.95 + 0.04 * k, pan=0.15)
X(L10 - 0.3 + 0.05, "paper_slide", g("paper_slide", -1.5), rate=0.9)

# ---- "Eight kinds of cloud": eight small real prints dealt like cards (the two over "of" a little softer)
t_f0 = t(L_FEAT, "eight") + 0.1
for i in range(8):
    S.hit(t_f0 + 0.105 * i + 0.148, "card_deal", g("card_deal", 1.5 - (3.0 if i in (3, 4) else 0.0)), rate=0.9 + 0.045 * i, pan=-0.4 + 0.115 * i, take=i % 2 + 1)

# ---- "No build step": the build command pops up, the scissors cut it in two (the right half, "build", falls away)
t_g0 = t(L_FEAT, "no") - 0.12
S.hit(t_g0 + 0.05, "ui_pop", g("ui_pop", 1), rate=0.9)
t_b0 = t(L_FEAT, "build") - 0.05
t_b1 = t(L_FEAT, "build", end=True) + 0.12
for k, r in zip((123, 124, 125), (0.95, 1.02, 1.10)):                                            # 5 Hz blades: closed at (k + 0.75) / 5 s = 24.75 / 24.95 / 25.15
    S.hit((k + 0.75) / 5, "scissor_snip", g("scissor_snip", 1.5), rate=r)
S.hit(t_b1 + 0.05, "falling_pieces", g("falling_pieces", 0), rate=1.0)

# ---- "Copy one folder, serve it"
S.hit(t(L_FEAT, "copy") + 0.03, "paper_slap", g("paper_slap", -1), rate=0.78)                         # the folder lands (first contact)
X(t(L_FEAT, "copy") + 0.0, "paper_slide", g("paper_slide", 0.5), rate=1.0, pan=0.25)              # the copy slides out
S.hit(t(L_FEAT, "folder") + 0.1, "ui_blip", g("ui_blip", -1), rate=1.15)                              # the HTTP tag

# ---- "The catch": storm light (an iris from the grey sun), then two hang tags swing in (the thumps on the roots of the chords: A 110 Hz, G 98 Hz,
#      with a mid-range knock so a phone hears them); nothing under "The"
S.hit(L11 - 0.08, "refraction_swoosh", g("refraction_swoosh", -3.5), rate=0.8, pan=0.3)
t_tag1 = t(L_CATCH, "needs") - 0.3
t_tag2 = t(L_CATCH, "readme") - 0.1
S.hit(t_tag1 + 0.22, "impact_small", g("impact_small", -3), rate=1.10)
S.hit(t_tag1 + 0.22, "thunk_stamp", -16.0, rate=1.4, take=2)
X(t_tag1 + 0.2, "whoosh_soft", g("whoosh_soft", -2), rate=0.8, pan=-0.3)
S.hit(t_tag2 + 0.22, "impact_small", g("impact_small", -2), rate=0.98)
S.hit(t_tag2 + 0.22, "thunk_stamp", -16.0, rate=1.4, take=3)
X(t_tag2 + 0.2, "whoosh_soft", g("whoosh_soft", -2), rate=0.74, pan=0.3)
S.hit(t_tag2 + 0.3, "ui_error", g("ui_error", -4), rate=0.9)
X(t(L_CATCH, "rate", end=True) + 0.10 + 0.30, "whoosh_soft", g("whoosh_soft", -3), rate=1.2)         # the tags leave
S.hit(L12 - 0.25 + 0.8, "whoosh_reverse", g("whoosh_reverse", -3))                                    # the storm goes out (the swell ends at 32.3 s)

# ---- the subscribe card (scenes/main.ts: subscribe() from t0 = "Subscribe" - 0.9, its first click lands on the word), the pointer to the full video
t0 = t(L_SUB, "subscribe") - 0.9
for dt, name, db in ([(0.14, "whoosh_soft", -24)] if globals().get("DENSE") else []) + [(0.9, "mouse_click", -18), (0.92, "ui_blip", -22), (1.45, "mouse_click", -19), (1.45, "confirm_chime", -24)]:   # re-sound: no whoosh under the card (the storm swell ends at 32.3)
    S.hit(t0 + dt, name, db + 6, **({"length": 0.22, "fade": 0.12} if name == "confirm_chime" else {}))
S.hit(t0 + 0.9 + 0.1, "ui_pop", g("ui_pop", 0.5), rate=1.1)

# ---- the card leaves, the seven strips drop back in (0.07 s apart): the plate is the opening poster again (a loop): a last rustle, and a reverse swell
#      that ends on the first frame's rustle
X(t(L_SUB, "day", end=True) + 0.1 + 0.05, "paper_slide", g("paper_slide", -2), rate=0.9)
t_e0 = t(L_SUB, "day", end=True) - 0.8
for i in range(7):                                                                                  # the strips drop in 0.07 s apart over 0.4 s each: the slap on the landing (round-3b sound review D3)
    S.hit(t_e0 + 0.28 + 0.07 * i, "paper_slap", g("paper_slap", -5), rate=0.8 + 0.4 * i / 6)
S.hit(DUR - 0.9, "paper_rustle", g("paper_rustle", 0), mode="raw", length=0.9, fade=0.4)
S.hit(DUR - 0.02, "whoosh_reverse", g("whoosh_reverse", -4), fade=0.08)
