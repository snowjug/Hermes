# The sound cue sheet of the Liquid Glass UI video, run by analysis/sfx_mix.py (cue, bed, typing, LY, DUR, EP, MODE in scope). Every effect sits on
# something scenes/main.ts shows, with the same word anchors and the same beat table (B below = `beat` in main.ts): the pill and the lens of the hook, the
# melting arrow, the pull-back to the title card, the foil pack (lands, glints, shakes, tears, the cards burst out and flip), the five verb cards (lifted out of
# the hand, the camera pushes into the card's glass, the demo plays, the camera pulls out, the card lands on the pile), the wall of 21 cards and its three
# live pops, the install terminal (typing, files, the MIT stamp, the star counter), the catch card and its five stamped rows, the sign-off and the subscribe card.
# The world's sound: glass-bowl chimes (G major, like the music), glassy swooshes, card flips and foil crinkles; the catch has no chimes, only stamps.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
g = lambda n, d=0.0: _cat[n]["gain_db"] + d
t = S.t
_hit = S.hit
BELLS = {"glass_chime_low", "glass_chime_mid", "glass_chime_high", "success_ding", "confirm_chime"}


def H(t, name, db, **kw):
    """S.hit, except that the bells ring for 1.2 s (they used to ring 2 s under the next words): a cue may still set its own length and fade."""
    if name in BELLS:
        kw.setdefault("length", 1.2)
        kw.setdefault("fade", 0.4)
    return _hit(t, name, db, **kw)
Q = ["Buttons that bend", "It's called Liquid", "Press: the button", "Merge: that arrow", "Travel: in the tabs", "Drag: pull the glass", "Hold: a frosted card",
     "five of twenty", "It isn't an npm", "Now the catch", "that's Liquid Glass"]
W = lambda i, w, n=0, end=False: t(Q[i], w, n, end)
# glass-chime pitch ratios from D6 on the music's G major scale: G5 A5 B5 D6 E6 F#6 G6
CH = {"G5": 0.667, "A5": 0.749, "B5": 0.841, "D6": 1.0, "E6": 1.122, "F#6": 1.26, "G6": 1.335, "A6": 1.498}
VERBS = ["press", "merge", "travel", "drag", "hold"]
# lift (the card leaves the hand), push0 / push1 (the camera pushes into its glass), pull0 / pull1 (it pulls out)
B = {"press": (14.3, 14.85, 15.5, 18.5, 19.1), "merge": (18.55, 19.1, 19.75, 25.5, 26.1), "travel": (25.65, 26.15, 26.75, 31.45, 32.0),
     "drag": (31.75, 32.2, 32.75, 35.85, 36.4), "hold": (36.1, 36.6, 37.15, 41.55, 42.1)}
tTear = W(1, "named") - 0.2
tb = tTear + 0.3

# ---- 0 hook: the pill, the pointer, the lens over the giant word, the typed import line, the blue pill whose arrow melts
H(0.03, "glass_chime_mid", g("glass_chime_mid", 0), take=3, rate=0.9439)
H(0.45, "refraction_swoosh", g("refraction_swoosh", 3), rate=1.05)
H(0.62, "soft_tap", g("soft_tap", 5), rate=1.25)
H(1.0, "mouse_click", g("mouse_click", 2))
H(1.0, "glass_chime_low", g("glass_chime_low", 0), take=2, rate=1.0)
H(1.78, "refraction_swoosh", g("refraction_swoosh", 4), rate=0.85)
H(W(0, "twenty") - 0.05, "ui_pop", g("ui_pop", 2), rate=1.15)
H(W(0, "twenty") + 0.36, "ui_pop", g("ui_pop", 3), rate=1.35)
H(W(0, "twenty") + 0.38, "soft_tap", g("soft_tap", 5), rate=1.5)
typing("key_click", 2.55, 3.3, g("key_click", 3), step=0.042)
H(3.0, "glass_chime_high", g("glass_chime_high", -3), take=2, rate=1.0)
H(3.85, "whoosh_soft", g("whoosh_soft", 2), rate=1.15)
H(4.2, "glass_chime_high", g("glass_chime_high", -1), take=1, rate=0.9439)
H(W(0, "arrow") - 0.5, "soft_tap", g("soft_tap", 5), rate=1.1)
H(W(0, "arrow") + 0.05, "mouse_click", g("mouse_click", 2), rate=1.05)
H(W(0, "arrow") + 0.07, "ui_bubble", g("ui_bubble", 3))
tm0 = W(0, "melts")
H(tm0 - 0.02, "glass_cascade", g("glass_cascade", 1), rate=1.0)
H(tm0 + 0.05, "ui_bubble", g("ui_bubble", 4), rate=0.85)

# ---- 1 the title card: pull-back, "It's called Liquid Glass UI", the card leaves, the pack arrives, glints, shakes and tears open
L1 = t(Q[1])
H(6.65, "whoosh_soft", g("whoosh_soft", 2), rate=1.1)
H(L1 + 0.0, "sub_drop", g("sub_drop", 1))
H(L1 + 0.02, "glass_chime_mid", g("glass_chime_mid", -2), take=2, rate=1.0)
H(L1 + 0.04, "impact_small", g("impact_small", -3), rate=0.8)
H(W(1, "liquid") - 0.02, "ui_ping", g("ui_ping", -3), take=2, rate=1.0595)
H(8.3, "whoosh_long", g("whoosh_long", 3), rate=1.1, pan=-0.4)
H(8.74, "paper_slide", g("paper_slide", 3), rate=0.9, pan=-0.4)
H(8.97, "thump", g("thump", 6), rate=1.1)
H(8.99, "foil_crinkle", g("foil_crinkle", 3), rate=0.95)
H(9.9, "glass_chime_high", g("glass_chime_high", -4), take=2, rate=1.1225)
H(10.3, "glass_chime_high", g("glass_chime_high", -5), take=1, rate=1.1225)
H(tTear - 0.03, "rise_short", g("rise_short", 2))
H(tTear - 0.22, "foil_crinkle", g("foil_crinkle", 4), rate=1.2)
H(tTear - 0.02, "paper_rip", g("paper_rip", 5), rate=1.0)
H(tTear + 0.02, "impact_medium", g("impact_medium", 5))
H(tTear + 0.03, "glass_cascade", g("glass_cascade", -3), rate=1.12)
H(tTear + 0.05, "spark_zip", g("spark_zip", 2))
H(tTear + 0.12, "glass_chime_high", g("glass_chime_high", -1), take=3, rate=1.0595)
H(tTear + 0.22, "spark_sizzle", g("spark_sizzle", -1))
H(tb + 0.02, "card_shuffle", g("card_shuffle", 5), rate=1.0)
for n in range(5):
    H(tb + 1.2 + n * 0.05, "card_deal", g("card_deal", 5), rate=0.95 + 0.05 * n, pan=-0.7 + 0.35 * n)
# the five cards flip face up on "Here are five" (0.22 s apart, the snap is a fifth into each turn)
for n in range(5):
    H(W(1, "here") - 0.30 + n * 0.10 + 0.2, "card_flip", g("card_flip", 5), rate=0.95 + 0.04 * n, pan=-0.7 + 0.35 * n)
    H(W(1, "here") - 0.30 + n * 0.10 + 0.22, "soft_tap", g("soft_tap", 4), rate=1.2 + 0.1 * n, pan=-0.7 + 0.35 * n)

# ---- 2-6 the five verb cards
for n, v in enumerate(VERBS):
    lift, p0, p1, q0, q1 = B[v]
    H(lift + 0.2, "ui_swipe", g("ui_swipe", 5), rate=1.0 + 0.03 * n, pan=(n - 2) * 0.3)
    H(p0 - 0.05, "card_deal", g("card_deal", 3), rate=1.0 + 0.04 * n)
    # the sine moves peak at their middle; the out-sine ones (TRAVEL and HOLD push, DRAG pull) are fastest right at the start
    H(p0 + 0.14 if v in ("travel", "hold") else (p0 + p1) / 2, "refraction_swoosh", g("refraction_swoosh", 4), rate=0.88 + 0.04 * n)
    H(p1 + 0.03, "lens_clink", g("lens_clink", 2), rate=0.9 + 0.06 * n)
    H(q0 + 0.14 if v == "drag" else (q0 + q1) / 2, "whoosh_soft", g("whoosh_soft", 3), rate=1.05)
    H(q1 + 0.25, "card_deal", g("card_deal", 4), rate=0.8 + 0.03 * n, pan=-0.7)

# PRESS: the pill swells under the pointer, goes down on the press, springs back
tp = W(2, "swells") - 0.1
H(tp, "soft_tap", g("soft_tap", 5), rate=1.1)
H(tp + 0.05, "glass_chime_low", g("glass_chime_low", -3), take=3, rate=0.8409)
t_press = W(2, "and") - 0.15
H(t_press, "mouse_click", g("mouse_click", 3))
H(t_press + 0.02, "soft_tap", g("soft_tap", 6), rate=0.9)
H(t_press + 0.03, "ui_pop", g("ui_pop", 1), rate=0.8)
t_rel = S.line(Q[2])["end"] - 0.1
H(t_rel, "ui_pop", g("ui_pop", 3), rate=1.25)
H(t_rel + 0.02, "glass_chime_mid", g("glass_chime_mid", -3), take=1, rate=0.8409)

# MERGE: the droplet floats apart, the press, the neck stretches, it melts in, Deploying, Deployed
H(W(3, "droplet") - 0.15, "soft_tap", g("soft_tap", 5), rate=1.15)
H(W(3, "droplet") + 0.3, "glass_chime_high", g("glass_chime_high", -4), take=2, rate=0.8409)
tpr = W(3, "press")
H(tpr, "mouse_click", g("mouse_click", 3))
H(tpr + 0.03, "ui_bubble", g("ui_bubble", 4), rate=0.9)
tme = W(3, "melts")
H(tme + 0.4, "refraction_swoosh", g("refraction_swoosh", -3), rate=1.3)
H(tme + 0.05, "glass_chime_mid", g("glass_chime_mid", -5), take=2, rate=1.0)
H(tme + 0.7, "ui_pop", g("ui_pop", 2), rate=0.75)
H(tme + 0.72, "glass_chime_low", g("glass_chime_low", -1), take=3, rate=1.1225)
H(W(3, "deploying") - 0.08, "ui_blip", g("ui_blip", 2), take=1, rate=0.9439)
S.ticks(W(3, "deploying"), W(3, "deployed") - 0.1, 7, "ui_tick", g("ui_tick", 4), 0.9, 1.1)
tdp = W(3, "deployed")
H(tdp, "success_ding", g("success_ding", -4), take=1)
H(tdp + 0.35, "glass_cascade", g("glass_cascade", -3), rate=1.2)

# TRAVEL: the number above rolls, the selection leaves its option as a lens, glides across bending the labels, settles
tcl = W(4, "slides") - 0.2
H(tcl, "mouse_click", g("mouse_click", 3), rate=1.05)
H(tcl + 0.02, "soft_tap", g("soft_tap", 5), rate=1.2)
H(W(4, "slides") + 0.6, "refraction_swoosh", g("refraction_swoosh", 5), rate=0.8)
bed("count_roll", W(4, "slides") - 0.05, W(4, "slides") + 1.25, g("count_roll", 3), rate=0.92, fin=0.04, fout=0.12)
H(W(4, "slides") + 1.3, "ticker_tick", g("ticker_tick", 4))
H(W(4, "passes") - 0.18, "glass_chime_high", g("glass_chime_high", -2), take=3, rate=0.9439)
H(W(4, "passes") + 0.12, "lens_clink", g("lens_clink", 2), rate=1.1)

# DRAG: grab the glass thumb, pull it to the end, "Sent", it resets, a second grab, let go early, it springs back (demo clock starts at push0)
d0 = B["drag"][1]
H(d0 + 0.4, "soft_tap", g("soft_tap", 6), rate=1.1)
H(d0 + 0.55, "ui_swipe", g("ui_swipe", 6), rate=0.85)
H(d0 + 1.12, "ui_confirm", g("ui_confirm", 1), rate=1.0)
H(d0 + 1.6, "success_ding", g("success_ding", 1), take=1, rate=1.0)
H(d0 + 1.6, "glass_chime_mid", g("glass_chime_mid", -3), take=3, rate=0.9439)
H(d0 + 1.92, "ui_swipe", g("ui_swipe", 3), rate=1.35)
H(d0 + 2.45, "soft_tap", g("soft_tap", 6), rate=1.1)
H(d0 + 2.55, "ui_swipe", g("ui_swipe", 5), rate=0.95)
H(d0 + 2.95, "ui_pop", g("ui_pop", 3), rate=0.9)
H(d0 + 2.97, "ui_swipe", g("ui_swipe", 5), rate=1.5)
H(d0 + 3.0, "glass_chime_low", g("glass_chime_low", -2), take=1, rate=1.1225)

# HOLD: the frosted card over the sliding pills, the rim bends them
h0 = W(6, "rim") - 0.6
H(h0 + 0.65, "refraction_swoosh", g("refraction_swoosh", 2), rate=0.7)
H(W(6, "rim") - 0.05, "glass_chime_low", g("glass_chime_low", -3), take=2, rate=1.0)
H(W(6, "rim") + 1.3, "refraction_swoosh", g("refraction_swoosh", 1), rate=0.8)
H(W(6, "rim") + 1.8, "glass_chime_mid", g("glass_chime_mid", -4), take=2, rate=1.0)

# ---- 7 the wall: the pile spreads into 21 cards, three of them pop up with a live mini demo
H(42.1, "card_shuffle", g("card_shuffle", 5), rate=1.05)
S.ticks(42.175, 42.975, 8, "card_flip", g("card_flip", 3), 0.8875, 1.2875, pan=-0.5)
S.ticks(42.225, 43.025, 8, "card_flip", g("card_flip", 3), 0.9125, 1.3125, pan=0.5)
H(43.25, "ui_swipe", g("ui_swipe", 5), rate=1.0)
H(43.45, "glass_chime_mid", g("glass_chime_mid", -1), take=2, rate=0.7492)
tpops = [W(7, "dialogs") - 0.15, W(7, "toasts") - 0.15, W(7, "wheels") - 0.3]
for i, tpop in enumerate(tpops):
    px = [-0.25, 0.25, 0.0][i]
    H(tpop + 0.05, "ui_swipe", g("ui_swipe", 6), rate=0.95 + 0.1 * i, pan=px)
    H(tpop + 0.22, "thump", g("thump", [1, -2, -5][i]), rate=1.2, pan=px)
    H(tpop + 0.24, "glass_chime_mid", g("glass_chime_mid", [-2, -5, -8][i]), take=[1, 1, 2][i], rate=[0.749, 1.0, 1.0][i], pan=px)
# RISE: the pane rises; ARRIVE: two toasts; SPIN: three wheels turn
H(tpops[0] - 0.02, "rise_tone", g("rise_tone", 2))
H(tpops[1] + 0.45, "ui_pop", g("ui_pop", 3), rate=1.0, pan=0.25)
H(tpops[1] + 0.95, "ui_pop", g("ui_pop", 3), rate=1.2, pan=0.25)
H(tpops[1] + 0.47, "ui_ping", g("ui_ping", 0), take=2, rate=1.1892, pan=0.25)
bed("count_roll", tpops[2] + 0.2, tpops[2] + 1.5, g("count_roll", 2), fin=0.04, fout=0.15)
S.ticks(tpops[2] + 0.3, tpops[2] + 1.2, 10, "ticker_tick", g("ticker_tick", 3), 0.9, 1.1)

# ---- 8 install: the frosted terminal rises, the command is typed, the files land, the MIT stamp, the star counter
H(48.15, "refraction_swoosh", g("refraction_swoosh", 3), rate=0.9)
H(48.45, "glass_chime_low", g("glass_chime_low", -2), take=3, rate=0.8409)
# "It isn't an npm package": a dim "npm install" is typed, struck out on "package" under a NO PACKAGE stamp
typing("key_click", W(8, "npm") - 0.15, W(8, "npm") + 0.4, g("key_click", 2), step=0.05)
H(W(8, "package") - 0.05, "whoosh_fast", g("whoosh_fast", 0), rate=1.2)
H(W(8, "package") + 0.12, "thunk_stamp", g("thunk_stamp", 6), rate=0.9)
H(W(8, "package") + 0.14, "ui_error", g("ui_error", 3), rate=0.9)
tc = W(8, "command") - 0.15
tf = W(8, "files") + 0.2
typing("key_click", tc, tf, g("key_click", 3), step=0.05)
H(tf + 0.05, "key_enter", g("key_enter", 4))
H(tf + 0.35, "ui_blip", g("ui_blip", 0), take=2, rate=1.0595)
ty = W(8, "yours") - 0.4
S.ticks(ty, ty + 0.08 * 8, 8, "ui_tick", g("ui_tick", 4), 0.9, 1.4)
tmit = W(8, "mit")
H(tmit - 0.06, "rise_short", g("rise_short", 0))
H(tmit - 0.02, "heavy_stamp", g("heavy_stamp", 4))
H(tmit, "glass_chime_mid", g("glass_chime_mid", 1), take=2, rate=1.0)
H(tmit + 0.05, "spark_zip", g("spark_zip", 0), rate=1.1)
ts7 = W(8, "seven") - 0.3
te7 = W(8, "stars") + 0.15
bed("count_roll", ts7, te7, g("count_roll", 4), rate=1.08, fin=0.05, fout=0.15)
S.ticks(ts7, te7, 12, "ticker_tick", g("ticker_tick", 3), 0.9, 1.3)
H(te7 + 0.02, "success_ding", g("success_ding", -1), take=1)
H(te7 + 0.04, "glass_chime_high", g("glass_chime_high", -1), take=3, rate=0.9439)
H(W(8, "months") - 0.45, "ui_blip", g("ui_blip", -3), take=1, rate=0.8409)

# ---- 9 the catch: the card drops from above and turns to its back, five rows stamp in on their words; no chimes here
H(59.15, "whoosh_soft", g("whoosh_soft", 3), rate=0.85, pan=-0.4)
H(59.45, "card_flip", g("card_flip", 5), rate=0.8, pan=-0.4)
H(59.48, "thump", g("thump", 6), rate=0.85, pan=-0.4)
H(59.52, "heavy_stamp", g("heavy_stamp", 1), rate=0.9, pan=-0.4)
catch_rows = [(W(9, "react") - 0.35, "thunk_stamp", 3), (W(9, "vue") - 0.4, "thunk_stamp", 3), (W(9, "sixteen") - 0.35, "thunk_stamp", 3),
              (W(9, "issue") - 0.6, "heavy_stamp", 2), (W(9, "one") - 0.25, "thunk_stamp", 4)]
for i, (tr, nm, d) in enumerate(catch_rows):
    H(tr - 0.02, "ui_swipe", g("ui_swipe", 4), rate=0.9, pan=0.3)
    H(tr + 0.25, nm, g(nm, d + 2), rate=0.95 - 0.02 * i, pan=0.3)
H(catch_rows[0][0] + 0.27, "ui_blip", g("ui_blip", -1), take=1, rate=1.0595, pan=0.3)
S.ticks(catch_rows[2][0] + 0.35, catch_rows[2][0] + 0.35 + 16 * 0.07, 16, "ui_tick", g("ui_tick", 4), 0.85, 1.4, pan=0.3)
H(catch_rows[3][0] + 0.2, "ui_error", g("ui_error", 3), rate=0.85, pan=0.3)
for wk in ("switch", "checkbox", "slider"):
    H(W(9, wk) - 0.1 + 0.2, "ui_toggle_off", g("ui_toggle_off", 5), rate=0.9, pan=0.3)
# each named framework lights up on its word; the issue row pulses again on "maintainer" and "agrees"
for j, wk in enumerate(("react", "tailwind", "vue", "svelte", "solid", "angular")):
    H(W(9, wk), "ui_blip", g("ui_blip", -2), take=[2, 2, 1, 1, 2, 2][j], rate=[1.1892, 0.8909, 1.1225, 0.9439, 0.9439, 0.7937][j], pan=0.3)
for wk in ("maintainer", "agrees"):
    H(W(9, wk) - 0.05, "thump", g("thump", 0), rate=1.3, pan=0.3)
    H(W(9, wk) - 0.04, "ui_pop", g("ui_pop", 2), rate=0.8, pan=0.3)
# the BETA stamp is slammed again on "beta", "UI SDK" and "WebGL" light up
H(W(9, "beta") + 0.01, "thump", g("thump", -2), rate=1.25, pan=0.3)
H(W(9, "beta") + 0.02, "ui_blip", g("ui_blip", -2), take=2, rate=1.0595, pan=0.3)
H(W(9, "ui"), "ui_blip", g("ui_blip", -2), take=1, rate=1.0595, pan=0.3)
H(W(9, "webgl") - 0.05, "thump", g("thump", -2), rate=1.3, pan=0.3)
H(W(9, "webgl") - 0.04, "ui_blip", g("ui_blip", -1), take=2, rate=1.2599, pan=0.3)

# ---- 10 sign-off: the title card returns, the five cards pop on their words, the subscribe card
H(78.95, "whoosh_soft", g("whoosh_soft", 3), rate=0.9)
H(79.5, "card_deal", g("card_deal", 4), rate=0.9)
for n, w in enumerate(["press", "merge", "travel", "drag", "hold"]):
    tw = W(10, w)
    nm = "glass_chime_low" if n < 3 else "glass_chime_mid"
    H(tw - 0.02, "ui_pop", g("ui_pop", 3 if n < 4 else -1), rate=1.1 + 0.04 * n, pan=-0.6 + 0.3 * n)
    # the recap climbs G A B D E: each bell takes its own take (the takes differ in pitch), short so they do not pile up under the next word; the 'drag' bell is gone before 'hold' and the 'hold' bell sits under its open vowel
    H(tw, nm, g(nm, [0, 0, 0, 0, -10][n]), take=[3, 1, 2, 1, 2][n], rate=1.0, length=[0.6, 0.6, 0.6, 0.36, 0.6][n], fade=[0.25, 0.25, 0.25, 0.15, 0.25][n], pan=-0.6 + 0.3 * n)
H(W(10, "that's") + 1.28, "confirm_chime", g("confirm_chime", -4), take=2, rate=1.0)
# the title card's button is pressed again: click, the droplet melts in, Deploying, Deployed
H(W(10, "press") - 0.03, "mouse_click", g("mouse_click", 2), rate=1.1)
H(W(10, "merge") + 0.4, "ui_bubble", g("ui_bubble", 3), rate=1.0)
S.ticks(W(10, "hold") - 0.1, W(10, "that's") + 0.05, 5, "ui_tick", g("ui_tick", 3), 0.9, 1.1)
H(W(10, "that's") + 0.1, "success_ding", g("success_ding", -3), take=1, rate=1.0, length=0.6)
tsub = W(10, "subscribe") - 0.1
SUB = [(0.02, "whoosh_soft", -24), (0.9, "mouse_click", -18), (0.92, "ui_blip", -22), (1.45, "mouse_click", -19), (1.47, "confirm_chime", -21)]
# the pitched cues of the subscribe pair are pinned to a take and a rate so that they sit in G major (the takes differ in pitch)
SUB_END = {"ui_blip": dict(take=1, rate=1.2599), "confirm_chime": dict(take=1, rate=0.8909)}
SUB_MID = {"ui_blip": dict(take=2, rate=0.9439), "confirm_chime": dict(take=2, rate=1.1225)}
for dt, name, db in SUB:
    H(tsub + dt, name, db + 3 - (3 if name == "ui_blip" else 0), **SUB_END.get(name, {}))
# the small mid-video subscribe reminder (top right while the terminal sits still, from 'files' - 0.6): the same cues, 3 dB softer than the end card, on the right
tmid = W(8, "files") - 0.6
for dt, name, db in SUB:
    H(tmid + dt, name, db, pan=0.6, **SUB_MID.get(name, {}))
# the closing bell triad G B D rings out under the music's last hit
for nm, tk in (("glass_chime_low", 3), ("glass_chime_low", 2), ("glass_chime_mid", 1)):
    H(DUR - 2.46, nm, g(nm, -4), take=tk, rate=1.0, length=1.8, fade=0.8)
H(DUR - 2.46, "impact_small", g("impact_small", -6), rate=0.7)
