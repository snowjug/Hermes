# The sound cue sheet of the Fast Anything Short, run by analysis/sfx_mix.py (cue, bed, typing, W, line, cut, jitter, LY,
# DUR in scope). Every effect sits on something the plate draws (scenes/bench.ts): key clicks while a command types, a
# ticking stopwatch that ends in a thud on "slow", whips at every cut (the cuts are the midpoints between lines, as in the
# plate), a scan sweep under the flame graph, blips as the stat chips light, rolling ticks under the counters, stamps for
# VERIFIED / INCONCLUSIVE, and the subscribe graphic's clicks and chime.
# flake8: noqa

# The synthesized library (analysis/make_sfx.py) is thinner than the recorded one the other cue sheets were written for, and the
# hits that land on spoken words are ducked 7 dB under the voice: per-sound trims (dB) on top of every cue below.
TRIM = {"stamp": 6, "impact_small": 5, "confirm_chime": 5, "whoosh_fast": 2, "whoosh_soft": 3, "ui_blip": 4, "ui_tick": 4,
        "key_click": 3, "mouse_click": 3, "scan_sweep": 3}
_cue = cue
cue = lambda t, name, db, **kw: _cue(t, name, db + TRIM.get(name, 0), **kw)

SUBSCRIBE = [(0.02, "whoosh_soft", -24), (0.9, "mouse_click", -18), (0.92, "ui_blip", -22), (1.45, "mouse_click", -19), (1.47, "confirm_chime", -21)]
STARS = 7798


def ticks(t0, t1, n, db, r0=0.95, r1=1.3, name="ui_tick", shape=lambda u: u):
    """n ticks from t0 to t1 (shape bends their spacing), their pitch rising from r0 to r1."""
    for i in range(n):
        u = (i + 0.5) / n
        cue(t0 + (t1 - t0) * shape(u), name, db, rate=r0 + (r1 - r0) * u)


# the cuts: the midpoints between the lines
cuts = [(LY[i]["end"] + LY[i + 1]["start"]) / 2 for i in range(1, 7)]
Wp = lambda q: W("POV", q)
Wh = lambda q: W("Hand it", q)
Wr = lambda q, n=0: W("It profiles", q, n)
Wy = lambda q: W("You get", q)
Wz = lambda q, n=0: W("On a copy", q, n)
Ww = lambda q: W("A win only", q)
Wn = lambda q: W("It's called", q)
Ws = lambda q: W("Subscribe for", q)

# 1 POV: the terminal card lands, the command types, the stopwatch ticks up and thuds on "slow"
cue(0.10, "whoosh_soft", -24, rate=1.1)
typing("key_click", 0.30, 1.10, -29, step=0.057)
t0, t1 = Wp("one")["start"], Wp("slow.")["start"]
cue(t0, "ui_blip", -27, rate=0.9)
ticks(t0 + 0.05, t1, 20, -32, 0.9, 1.15)
cue(t1, "impact_small", -17, rate=0.85)
cue(t1 + 0.01, "stamp", -24, rate=0.9)
cue(t1 + 0.02, "ui_blip", -28, rate=0.7)

# 2 Hand it to one free tool: the card morphs, the command types, the tag and the name pop in
cue(Wh("Hand")["start"] - 0.12, "whoosh_soft", -27)
a = Wh("Hand")["start"] - 0.05
typing("key_click", a, a + 0.62, -29, step=0.04)
typing("key_click", a + 0.62, a + 1.07, -29, step=0.04, start=40)
cue(Wh("free")["start"], "ui_blip", -22, rate=1.2)
t = Wh("tool.")["start"]
cue(t, "stamp", -24, rate=1.1)
cue(t + 0.02, "ui_blip", -24, rate=0.9)

# cut 1 -> 3: whip into the flame graph
cue(cuts[0] + 0.04, "whoosh_fast", -20)

# 3 It profiles the run, then tests changes in a private copy
c = cuts[0]
cue(c + 0.08, "scan_sweep", -28, length=1.6, fade=0.3)
for r in range(6):
    cue(c + 0.42 + r * 0.1, "ui_tick", -27, rate=0.9 + 0.06 * r)
t = Wr("run,")["start"]
cue(t, "impact_small", -21, rate=1.1)
cue(t + 0.12, "ui_blip", -25, rate=1.1)
t = Wr("then")["start"]
cue(t + 0.12, "whoosh_soft", -25, rate=1.15)
cue(t + 0.08, "ui_blip", -26)
cue(Wr("tests")["start"], "ui_blip", -23)
cue(Wr("changes")["start"], "ui_blip", -23, rate=1.12)
p = Wr("private")["start"]
cue(p + 0.03, "whoosh_soft", -24, rate=0.9)
cue(p + 0.48, "ui_tick", -26, rate=1.2)
cue(p + 0.58, "ui_tick", -26, rate=1.35)
cue(p + 0.35, "ui_blip", -24)
cue(p + 0.45, "ui_blip", -24, rate=1.2)
cue(p + 0.28, "mouse_click", -22)

# cut 3 -> 4
cue(cuts[1] + 0.04, "whoosh_fast", -20, rate=1.05)

# 4 the diff, then the stat chips lit in turn
c = cuts[1]
for i in range(6):
    cue(c + 0.12 + i * 0.09, "ui_tick", -28, rate=1.0 + 0.04 * i)
t = Wy("diff")["start"]
cue(t, "impact_small", -23, rate=1.2)
cue(t + 0.02, "ui_blip", -26)
t = Wy("time")["start"]
cue(t, "ui_blip", -20)
cue(t + 0.04, "confirm_chime", -28)
cue(Wy("saved")["start"], "ui_blip", -21, rate=1.19)
t = Wy("memory")["start"]
cue(t, "ui_blip", -20, rate=1.12)
cue(t + 0.04, "confirm_chime", -27, take=2)

# cut 4 -> 5
cue(cuts[2] + 0.04, "whoosh_fast", -20)

# 5 Zod: the copy frame, the name, the bars, -41.4%, 237 ticking green
cue(Wz("copy")["start"] - 0.1, "whoosh_soft", -30)
cue(Wz("copy")["start"], "ui_blip", -26, rate=0.95)
t = Wz("Zod,")["start"]
cue(t, "impact_small", -17, rate=0.9)
cue(t + 0.01, "stamp", -23)
ticks(t + 0.2, t + 0.75, 8, -29, 0.9, 1.3)
t = Wz("cut")["start"]
cue(t + 0.1, "whoosh_soft", -26, rate=1.25)
ticks(t, t + 0.95, 11, -30, 1.3, 0.95)
t = Wz("41")["start"]
cue(t, "stamp", -19)
cue(t + 0.05, "confirm_chime", -22)
cue(t - 0.1, "whoosh_fast", -28, rate=1.2)
cue(Wz("and")["start"] - 0.05, "ui_blip", -26, rate=1.1)
t0, t1 = Wz("237")["start"], Wz("upstream")["start"] + 0.05
ticks(t0, t1, 38, -30, 0.9, 1.5, shape=lambda u: 1 - (1 - u) ** 1.6)
cue(t1, "confirm_chime", -20)
cue(t1 + 0.01, "impact_small", -24, rate=1.3)
t = Wz("passed.")["start"]
cue(t, "ui_blip", -22, rate=1.25)
cue(t + 0.02, "stamp", -25, rate=1.3)

# cut 5 -> 6
cue(cuts[3] + 0.04, "whoosh_fast", -20, rate=0.95)

# 6 a win has to beat the timing noise: two intervals, VERIFIED, INCONCLUSIVE, PATCH LOCKED
t = Ww("win")["start"]
cue(t - 0.07, "ui_blip", -27, rate=0.8)
cue(t, "scan_sweep", -31, length=0.7, fade=0.2)
ticks(t + 0.05, t + 0.45, 4, -29, 1.0, 1.3)
t = Ww("counts")["start"]
ticks(t, t + 0.4, 4, -28, 0.9, 1.15)
cue(t, "ui_blip", -28, rate=0.95)
t = Ww("beats")["start"]
cue(t, "stamp", -17)
cue(t + 0.06, "confirm_chime", -21)
cue(Ww("timing")["start"], "ui_blip", -27, rate=0.8)
t = Ww("noise.")["start"] - 0.02
cue(t, "stamp", -19, rate=0.85)
cue(t + 0.24, "mouse_click", -21)
cue(t + 0.25, "impact_small", -22, rate=0.8)

# cut 6 -> 7
cue(cuts[4] + 0.04, "whoosh_fast", -20, rate=1.1)

# 7 the name and the stars
a = cuts[4] + 0.12
cue(a, "ui_blip", -25, rate=1.15)
typing("key_click", a + 0.1, a + 0.8, -29, step=0.05)
t = Wn("Fast")["start"] - 0.04
cue(t, "impact_small", -18, rate=1.05)
cue(t + 0.01, "stamp", -24, rate=1.2)
cue(t - 0.02, "whoosh_soft", -29, rate=1.3)
t = Wn("Anything,")["start"] - 0.04
cue(t, "impact_small", -17, rate=0.95)
cue(t + 0.01, "stamp", -23)
t0, t1 = Wn("over")["start"], Wn("GitHub")["start"]
cue(t0 - 0.2, "ui_blip", -26, rate=1.1)
for v in range(250, STARS, 250):
    u = 1 - (1 - v / STARS) ** (1 / 3)
    cue(t0 + u * (t1 - t0), "ui_tick", -30, rate=0.95 + 0.45 * v / STARS)
cue(t1, "confirm_chime", -19)
cue(t1 + 0.01, "stamp", -24, rate=1.2)

# cut 7 -> 8, then the subscribe graphic
cue(cuts[5] + 0.04, "whoosh_fast", -21, rate=1.05)
t0 = Ws("Subscribe")["start"] - 0.1
cue(t0, "impact_small", -22, rate=1.1)
for dt, name, d in SUBSCRIBE:
    cue(t0 + dt, name, d)
