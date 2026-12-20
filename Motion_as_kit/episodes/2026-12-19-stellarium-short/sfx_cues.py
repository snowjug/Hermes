# The sound cue sheet of the Stellarium Short (analysis/sfx_mix.py runs it with cue, bed, typing, LY, DUR, EP in scope).
# The sound of the world is a brass instrument on a desk: watch-movement ticks and odometer clicks, a lens clink for every star that lights, the stamp, paper, the sweep of the arm.
# Every time below is the SAME rule as the plate (scenes/main.ts build()): T.go = the beat of "always", T.land14 / T.n47 / T.stamp = the bar lines nearest to their words, the labels are
# lit as the pole nears the star (closest pass of the simplified model, tools/pole_model.py), the counter's thousands settle when the pole's years cross a multiple of 1,000.
# flake8: noqa
import json, math, sys
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items() if k != "room_tone"})
BOOST = {"macro_tick": 6, "ticker_tick": 2, "lens_clink": 3, "ui_tick": 1, "stamp": 2, "paper_slide": 2, "stopwatch_click": 3}
g = lambda n, d=0.0: _cat[n]["gain_db"] + d + BOOST.get(n, 0)
t = S.t
bs, down = S.beats, S.downbeats
E = DUR
L0, L1, L2, L3, L4 = "The North Star", "Earth's axis", "project's own guide", "The catch", "Full video"


def nearest(xs, x):
    return min(xs, key=lambda v: abs(v - x))


# ---- the plate's anchors (scenes/main.ts build(): same rules)
T = {}
T["go"] = nearest(bs, t(L0, "always"))
T["land14"] = nearest(down, t(L2, "14000") + 0.7)
T["measure0"] = t(L2, "says", end=True) + 0.1
T["n47"] = nearest(down, t(L2, "47") + 0.05)
T["stamp"] = nearest(down, t(L3, "catch"))
T["wob0"] = t(L3, "wobble") - 0.05
T["home"] = max(d for d in down if d <= E - 0.5)
T["title"] = nearest(down, t(L4, "full") - 0.3)
T["sub0"] = t(L4, "subscribe") - 0.34
T["sub1"] = t(L4, "day", end=True) + 0.55
T["lap0"], T["lap1"] = t(L1, "once") - 0.04, t(L1, "years", end=True) + 0.05


def trap(x, t0, t1, D, ta, tb):
    Tt, xx = t1 - t0, x - t0
    if xx <= 0: return 0.0
    if xx >= Tt: return D
    v = D / (Tt - (ta + tb) / 2)
    if xx < ta: return v * xx * xx / (2 * ta)
    if xx < Tt - tb: return v * (ta / 2 + (xx - ta))
    y = Tt - xx
    return D - v * y * y / (2 * tb)


def time_at_years(y):
    lo, hi = T["go"], T["land14"]
    for _ in range(40):
        m = (lo + hi) / 2
        if trap(m, T["go"], T["land14"], 14000, 0.45, 1.5) < y: lo = m   # RAMP_A, RAMP_B of scenes/main.ts
        else: hi = m
    return (lo + hi) / 2


# the model (tools/pole_model.py is the reference; this is the same maths on the chart's star positions)
sys.path.insert(0, str(Path(EP) / "tools"))
import numpy as np
EPS = math.radians(23.4393); PERIOD = 25772.0
AX = np.array([0.0, -math.sin(EPS), math.cos(EPS)])
def pole(yr):
    th = -2 * math.pi * yr / PERIOD
    v = np.array([0.0, 0.0, 1.0])
    return v * math.cos(th) + np.cross(AX, v) * math.sin(th) + AX * np.dot(AX, v) * (1 - math.cos(th))
chart = json.loads((Path(EP) / "data" / "chart.json").read_text(encoding="utf-8"))
def star_vec(h):
    n = chart["named"][h]; ra, de = math.radians(n["ra"]), math.radians(n["dec"])
    return np.array([math.cos(de) * math.cos(ra), math.cos(de) * math.sin(ra), math.sin(de)])
def closest(h):
    v = star_vec(h)
    best = min(range(0, 14001, 10), key=lambda yr: -float(np.dot(pole(yr), v)))
    return best
lab_times = {h: time_at_years(closest(h) - 650) for h in ("116727", "105199", "102098", "91262")}

# ---- frame 0: the wheel set down on the desk (the loop's thump), a watch movement ticking in the macro, the brass ring's clink
S.hit(0.02, "thump", g("thump", 1), rate=0.85)
S.hit(0.04, "lens_clink", g("lens_clink", -1), rate=0.62, pan=0.1)
for k, x in enumerate((0.34, 0.62, 0.9)):
    S.hit(x, "macro_tick", g("macro_tick", 0), rate=0.95 + 0.04 * k, pan=-0.15 + 0.1 * k)
S.hit(t(L0, "stellarium") - 0.04, "ui_tick", g("ui_tick", -1), rate=1.1, pan=-0.2)       # the sub-line 'FREE PLANETARIUM FOR YOUR COMPUTER' under the caption word (Polaris' tag is open from frame 0: no cue for it)

# ---- "won't always be north": the arm unlocks (a click and a thunk), the pen starts to ink, the odometer plate rises on the first beat (0.35 s) and its reels roll
S.hit(0.35, "paper_slide", g("paper_slide", -3), rate=1.2)
S.hit(T["go"] - 0.02, "stopwatch_click", g("stopwatch_click", 0), rate=0.95)
S.hit(T["go"] + 0.0, "hull_knock", g("hull_knock", -6), rate=1.1, pan=-0.1)
S.hit(T["go"] + 0.5, "printer_feed", g("printer_feed", -4), rate=0.9, length=1.4)   # the arm's ratchet while it inks the first stretch
S.hit(T["go"] + 0.4, "ui_tick", g("ui_tick", 0), rate=0.9)                          # CELESTIAL POLE tag (scenes/main.ts poleTag: go + 0.4)
for k in range(1, 15):                                                                # the thousands drum settles on k,000
    tk = time_at_years(k * 1000)
    S.hit(tk, "ticker_tick", g("ticker_tick", 0 if k != 14 else 3), rate=0.9 + 0.03 * k, pan=0.0)
    if k % 2 == 1:
        S.hit(tk + 0.012, "macro_tick", g("macro_tick", -1), rate=1.0 + 0.02 * k, pan=0.18)
# the stars light as the pole nears them
for i, (h, x) in enumerate(lab_times.items()):
    S.hit(x, "lens_clink", g("lens_clink", 0), rate=[1.0, 0.89, 1.12, 0.8][i], pan=[-0.3, 0.3, 0.3, -0.3][i])
    S.hit(x + 0.01, "ui_tick", g("ui_tick", 0), rate=1.3, pan=[-0.3, 0.3, 0.3, -0.3][i])

# ---- the camera pulls back to reveal the wheel (the bar after the hook; whoosh_long peaks at its centre, the dolly's peak speed ~1.2 s) and the comet runs once round the circle on "once every twenty-six thousand years"
S.hit(1.1, "whoosh_long", g("whoosh_long", -3), rate=1.0, pan=0.0)
S.hit(T["lap0"], "whoosh_doppler", g("whoosh_doppler", -3), rate=0.8, pan=-0.2)
S.hit(T["lap1"] - 0.3, "rise_tone", g("rise_tone", 0), rate=1.0)
S.hit(T["lap1"] + 0.05, "success_ding", g("success_ding", -7), rate=1.2)

# ---- "in a circle": the guide's route to the circle pops in (View menu F4 > Markings > Precession Circles) and its box is ticked; the dashed guide circle lights
S.hit(t(L1, "circle") - 0.12, "ui_swipe", g("ui_swipe", 1), rate=1.1, pan=-0.25)
S.hit(t(L1, "circle") + 0.16, "ui_confirm", g("ui_confirm", -6), rate=1.2, pan=-0.2)

# ---- "Slide the clock forward": the camera swings low and wide on the bar line (kick), the slide of the word; the pole is named again (its tag) and passes Polaris' name on "Polaris" (label)
S.hit(down[4], "macro_tick", g("macro_tick", 1), rate=0.8, pan=0.2)
S.hit(t(L1, "slide") + 0.06, "whoosh_soft", g("whoosh_soft", -3), rate=1.1, pan=0.2)
S.hit(t(L1, "pole") - 0.05, "ui_tick", g("ui_tick", 0), rate=0.95, pan=-0.2)           # THE POLE tag again (scenes/main.ts: s('pole') - 0.05)
S.hit(t(L1, "polaris") - 0.1, "lens_clink", g("lens_clink", -2), rate=1.05, pan=0.25)

# ---- 14,000 lands on the bar line, then the guide: the citation plate pops on the word "guide", the dimension line is drawn (extension lines, the line itself), "47" slams in on the next bar
S.hit(T["land14"] - 0.015, "heavy_stamp", g("heavy_stamp", -9), rate=1.15)
S.hit(T["land14"] + 0.0, "hull_knock", g("hull_knock", -3), rate=0.8, pan=0.1)
S.hit(T["land14"] + 0.02, "success_ding", g("success_ding", -3), rate=0.84)
S.hit(t(L2, "guide") - 0.05, "ui_swipe", g("ui_swipe", 2), pan=-0.3)                   # the GUIDE §18.8 plate (scenes/main.ts dimension(): s('guide') - 0.05)
S.hit(T["measure0"], "paper_slide", g("paper_slide", -1), rate=0.9, pan=-0.2)
S.hit(T["measure0"] + 0.05, "macro_tick", g("macro_tick", 1), rate=0.9, pan=-0.2)
S.hit(T["measure0"] + 0.5, "ui_tick", g("ui_tick", -1), rate=1.1, pan=0.25)          # Polaris' label opens again for the measurement
S.hit(T["n47"] - 0.03, "stopwatch_click", g("stopwatch_click", 1), rate=1.05)
S.hit(T["n47"], "thunk_stamp", g("thunk_stamp", 0), rate=0.9)
S.hit(T["n47"] + 0.01, "lens_clink", g("lens_clink", 1), rate=0.7, pan=-0.2)
S.hit(T["n47"] + 0.02, "ui_confirm", g("ui_confirm", -5), rate=0.85)
S.hit(T["n47"] + 0.04, "ui_swipe", g("ui_swipe", 0), rate=0.8, pan=-0.3)                # the brass glow runs along the dimension line (the hot overlay)

# ---- the catch: a short riser, the stamp comes down and prints on the bar line, the guide's tag swipes in
S.hit(T["stamp"], "rise_short", g("rise_short", 4))
S.hit(T["stamp"], "stamp", g("stamp", 0), rate=0.92)
S.hit(T["stamp"], "heavy_stamp", g("heavy_stamp", -4), rate=0.88)
S.hit(T["stamp"] + 0.02, "thunk_stamp", g("thunk_stamp", -2), rate=0.8)
S.hit(T["stamp"] + 0.25, "ui_swipe", g("ui_swipe", 2), pan=0.2)
S.hit(T["stamp"] + 0.3, "paper_slap", g("paper_slap", -4), rate=1.1)
S.hit(t(L3, "drifting") - 0.1, "ui_tick", g("ui_tick", 0), rate=0.9, pan=0.25)          # the catch tag's third line: what does not work (MOON + PLANETS)

# ---- "the stars": a scanning sweep runs once round the chart; "Earth's wobble": the pole sweeps the whole circle (a low whoosh, the arm's ratchet) and the ink erases behind it
S.hit(t(L3, "stars") - 0.1, "scan_sweep", g("scan_sweep", 2), pan=-0.1)
S.hit(T["wob0"] - 0.05, "whoosh_sub", g("whoosh_sub", 0), rate=0.9)
S.hit(T["wob0"] + 0.35, "printer_feed", g("printer_feed", -3), rate=1.0, length=1.4)
S.hit(T["wob0"] + 1.9, "paper_rustle", g("paper_rustle", -1), rate=0.9, pan=-0.2)
S.hit(T["wob0"] + 3.0, "paper_rustle", g("paper_rustle", -3), rate=1.1, pan=0.2)

# ---- the title plate: paper slides in, then a tick for each letter of STELLARIUM
S.hit(T["title"] - 0.02, "paper_flip", g("paper_flip", 1), rate=1.05)
for i in range(10):
    S.hit(T["title"] + 0.06 + i * 0.03, "ui_tick", g("ui_tick", -1), rate=0.9 + 0.045 * i, pan=-0.2 + 0.04 * i)
S.hit(T["title"] + 0.48, "ui_ping", g("ui_ping", -6), rate=1.0)

# ---- the subscribe graphic (scenes/main.ts: the kit's subscribe() runs from t0; it is drawn from t0 + 0.15, its first click on the word)
for dt, name, db in [(0.15, "whoosh_soft", -24), (0.9, "mouse_click", -18), (0.92, "ui_blip", -22), (1.45, "mouse_click", -19), (1.47, "confirm_chime", -24)]:
    S.hit(T["sub0"] + dt, name, db)
S.hit(T["sub1"] + 0.1, "whoosh_soft", g("whoosh_soft", -2), rate=1.2)

# ---- home: the eye lands on Polaris on the music's last bar line, the camera is back in frame 0 (the loop); a riser that ENDS at the end of the piece is the release of frame 0's thump
S.hit(T["home"] - 0.01, "stopwatch_click", g("stopwatch_click", 2), rate=1.0)
S.hit(T["home"], "thunk_stamp", g("thunk_stamp", 1), rate=0.85)
S.hit(T["home"] + 0.01, "lens_clink", g("lens_clink", 2), rate=0.7, pan=0.1)
S.hit(T["home"] + 0.03, "success_ding", g("success_ding", -2), rate=0.9)
S.hit(E - 0.05, "rise_mid", g("rise_mid", -4), rate=1.3)
