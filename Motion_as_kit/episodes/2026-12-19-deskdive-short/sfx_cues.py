# The sound cue sheet of the DeskDive Short (analysis/sfx_mix.py runs it with cue, bed, typing, LY, DUR, EP in scope).
# Every sound sits on something scenes/main.ts draws: a clatter that ENDS (its last clack) on the landing of a roll of flaps, a thock
# when a big hero cell lands, a tick for every flip of the stopwatch, a click for every click of the AI cursor, a lamp blip and a
# bell when a verdict settles, a riser under the heat that builds before DELAYED, an impact + sub drop + buzz when it lands, the
# rubber stamp, the whole board clearing and rebooting, and the subscribe graphic's own clicks.
# The landing times below are the SAME rule as the plate (scenes/main.ts build()): nb(t) = the beat nearest t, never more than
# `early` s before it; every landing of the board is on a beat of the 124 bpm grid (data/audio.json).
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
BOOST = {"splitflap_short": 3, "ticker_tick": 3, "key_enter": 2, "ui_tick": 2, "ui_ping": 2, "whoosh_soft": 2}   # mix balance: the clatter is the sound of the world
g = lambda n, d=0.0: _cat[n]["gain_db"] + d + BOOST.get(n, 0)
t = S.t
bs = S.beats
P = bs[1] - bs[0]
E = DUR
L0, L1, L2, L3, L4, L5, L6 = "About 17 megabytes", "project's own numbers", "ten to fifteen", "Destructive clicks", "DeepSeek starts", "Fast hands", "Subscribe for"


def nbi(x, early=0.16):
    b = min(range(len(bs)), key=lambda i: abs(bs[i] - x))
    return b + 1 if bs[b] < x - early else b


def nb(x, early=0.16):
    return bs[nbi(x, early)]


T = {}
T["h17"], T["hMB"] = nb(t(L0, "17")), nb(t(L0, "megabytes"))
T["name"], T["free"] = nb(t(L0, "deskdive") + 0.1), nb(t(L0, "free"), 0.2)
T["open"] = bs[nbi(t(L0, "free"), 0.2) + 1]
iL = nbi(t(L0, "delayed"))
TL = [bs[iL - k] for k in (3, 2, 1, 0)]
TC = [x - P for x in TL]
curIn = min(t(L0, "ai") - 0.1, TC[0] - 0.9)
curOut = TC[3] + 1.2
T["stamp"] = nb(t(L1, "the"))
T["cap"] = nb(t(L1, "capturing"))
T["capVal"], T["capSt"] = nb(t(L1, "six"), 0.16), nb(t(L1, "on"))
T["clkAct"], T["clkVal"], T["clkSt"] = nb(t(L2, "clicks")), nb(t(L2, "fifteen")), nb(t(L2, "on"))
T["gateAct"], T["pill"], T["gateVal"], T["gateSt"] = nb(t(L3, "destructive")), nb(t(L3, "wait")), nb(t(L3, "confirm")), nb(t(L3, "held"))
T["dsAct"] = nb(t(L4, "deepseek"))
T["pillBack"] = T["dsAct"]
T["dsTok"] = nb(t(L4, "answering"))
T["swEnd"] = nb(t(L4, "four"))
T["swStart"] = T["swEnd"] - 1.4
T["dsSt"] = nb(t(L4, "delayed"))
T["fast"], T["slow"], T["full"] = nb(t(L5, "fast")), nb(t(L5, "slow")), nb(t(L5, "full"))
T["video"], T["back"] = bs[nbi(t(L5, "full")) + 1], bs[nbi(t(L5, "full")) + 2]
sub0 = t(L6, "subscribe") - 0.9
sub1 = t(L6, "day", end=True) + 0.1

# where the last clack of a roll falls inside each take (seconds after its start, at rate 1; measured with synth_report's onsets)
LAND = {"splitflap_short": 0.455, "splitflap_long": 1.12, "flap_cascade": 1.54, "flap_row": 0.93, "count_roll": 1.14}


def lands(tl, name, db, rate=1.0, **kw):
    """a roll of flaps whose last clack falls on tl"""
    return S.hit(tl - LAND[name] / rate, name, db, rate=rate, **kw)


def hero_hit(tl, rate=1.0, pan=0.0):
    """a big hero cell lands: the clatter of its fall and the thock of its landing"""
    lands(tl, "splitflap_short", g("splitflap_short", 12), rate=rate, pan=pan)
    S.hit(tl, "key_enter", g("key_enter", 5), rate=rate * 0.9, pan=pan)


bed("room_tone", 0.0, DUR, g("room_tone", 0))

# ---- 0: the board boots at frame 0 (the thump has the camera kick, the cascade is every cell rolling to blank), the hero lands on 17 MB
S.hit(0.04, "thump", g("thump", -1), rate=0.9)
S.hit(0.0, "flap_cascade", g("flap_cascade", 7), rate=1.12)
hero_hit(T["h17"], rate=1.0, pan=-0.1)
hero_hit(T["hMB"], rate=0.92, pan=0.1)

# ---- the hook: DESKDIVE (a station chime), FREE, OPEN SOURCE (lamp), the AI cursor and its four clicks (one label lands a beat after each)
lands(T["name"], "splitflap_short", g("splitflap_short", 10), pan=-0.15)
S.hit(T["name"] - 0.02, "station_chime", g("station_chime", -6))
lands(T["free"], "splitflap_short", g("splitflap_short", 9), rate=1.05, pan=0.15)
lands(T["open"], "splitflap_short", g("splitflap_short", 10), rate=0.95)
S.hit(T["open"] + 0.02, "ui_blip", g("ui_blip", -1), rate=1.2)
S.hit(T["open"] + 0.06, "ui_ping", g("ui_ping", -3))
S.hit(curIn + 0.35, "whoosh_soft", g("whoosh_soft", 1), pan=0.4)
for k in range(4):
    S.hit(TC[k], "mouse_click", g("mouse_click", 3), rate=[1.0, 0.95, 1.06, 0.9][k], pan=-0.25 + 0.05 * k)
    lands(TL[k], "splitflap_short", g("splitflap_short", 10), rate=[1.0, 1.04, 0.97, 1.0][k], pan=-0.2 + 0.1 * k)
    S.hit(TL[k], "ui_tick", g("ui_tick", 4), rate=1.0 + 0.1 * k)
S.hit(curOut - 0.55, "whoosh_soft", g("whoosh_soft", -2), rate=1.25, pan=0.5)

# ---- the project's own numbers: the stamp lands on the drop of the music
S.hit(T["stamp"], "heavy_stamp", g("heavy_stamp", 0))

# capture: the viewfinder corners close in on the board (a swipe) and the shutter goes off on the beat; <6 MS lands on the board and on the hero, then ON TIME (lamp, bell)
S.hit(T["cap"] - 0.16, "ui_swipe", g("ui_swipe", 3), pan=-0.2)
S.hit(T["cap"], "camera_shutter", g("camera_shutter", 1))
lands(T["capVal"], "splitflap_short", g("splitflap_short", 9), pan=0.1)
hero_hit(T["capVal"], rate=1.05)
lands(T["capSt"], "splitflap_short", g("splitflap_short", 10), rate=0.95, pan=-0.1)
S.hit(T["capSt"] + 0.02, "ui_blip", g("ui_blip", 0), rate=1.25)
S.hit(T["capSt"], "success_ding", g("success_ding", 0))

# click: 10-15 MS, ON TIME
lands(T["clkVal"], "splitflap_short", g("splitflap_short", 9), rate=1.04, pan=0.1)
hero_hit(T["clkVal"], rate=1.0)
lands(T["clkSt"], "splitflap_short", g("splitflap_short", 10), rate=0.95, pan=-0.1)
S.hit(T["clkSt"] + 0.02, "ui_blip", g("ui_blip", 0), rate=1.25)
S.hit(T["clkSt"], "success_ding", g("success_ding", 0), rate=1.19)

# gate: the HUD pill flips into the hero panel, its countdown ticks, CONFIRM, HELD FOR YOU, the panel flips back
lands(T["pill"], "splitflap_short", g("splitflap_short", 11), rate=0.9)
S.hit(T["pill"], "thunk_stamp", g("thunk_stamp", 1))
S.hit(T["pill"] + 0.05, "ui_ping", g("ui_ping", -2), rate=0.9)
for i, dt in enumerate((1.0, 2.0)):
    S.hit(T["pill"] + dt, "ticker_tick", g("ticker_tick", 8), rate=1.0 - 0.08 * i)
lands(T["gateVal"], "splitflap_short", g("splitflap_short", 9), pan=0.1)
lands(T["gateSt"], "splitflap_short", g("splitflap_short", 10), rate=0.95, pan=-0.1)
S.hit(T["gateSt"] + 0.02, "ui_toggle_on", g("ui_toggle_on", 4), rate=0.85)
S.hit(T["gateSt"] + 0.04, "ui_blip", g("ui_blip", 0), rate=0.8)
lands(T["pillBack"], "splitflap_short", g("splitflap_short", 11), rate=0.9)
S.hit(T["pillBack"], "key_enter", g("key_enter", 3), rate=0.8)

# the model: FIRST TOKEN, the stopwatch ticks 0.0 -> 1.4 (one tick per flip), 1.4 S lands, the heat builds (riser) and the delay crawls in
lands(T["dsTok"], "splitflap_short", g("splitflap_short", 10), rate=0.97)
for i in range(1, 15):
    S.hit(T["swStart"] + i * 0.1, "ticker_tick", g("ticker_tick", 8 if i != 10 else 11), rate=0.9 + 0.03 * i)
lands(T["swEnd"], "splitflap_short", g("splitflap_short", 10), rate=1.0, pan=0.1)
S.hit(T["swEnd"], "key_enter", g("key_enter", 4), rate=0.8)
S.hit(T["swEnd"] + 0.04, "ui_ping", g("ui_ping", -2), rate=0.75)
S.hit(T["dsSt"], "rise_mid", g("rise_mid", 2))
lands(T["dsSt"], "flap_row", g("flap_row", 11))
S.hit(T["dsSt"], "impact_medium", g("impact_medium", 3))
S.hit(T["dsSt"], "sub_drop", g("sub_drop", 3))
S.hit(T["dsSt"] + 0.03, "ui_error", g("ui_error", 3))
S.hit(T["dsSt"] + 0.05, "ui_blip", g("ui_blip", 0), rate=0.6)

# payoff: FAST snaps, SLOW crawls, FULL / VIDEO on the hero, the board clears, 17 MB comes back (the loop anchor)
hero_hit(T["fast"], rate=1.2)
S.hit(T["fast"] + 0.02, "ui_ping", g("ui_ping", -2), rate=1.25)
lands(T["slow"], "flap_row", g("flap_row", 11), rate=0.9)
S.hit(T["slow"], "key_enter", g("key_enter", 5), rate=0.7)
S.hit(T["slow"] + 0.04, "ui_blip", g("ui_blip", 0), rate=0.7)
hero_hit(T["full"], rate=1.0, pan=-0.1)
S.hit(T["full"] - 0.45, "flap_cascade", g("flap_cascade", 6))
hero_hit(T["video"], rate=0.95, pan=0.1)
hero_hit(T["back"], rate=1.0)

# the subscribe graphic (scenes/main.ts: subscribe() from t0 = "Subscribe" - 0.9, its first click on the word)
for dt, name, db in [(0.02, "whoosh_soft", -24), (0.9, "mouse_click", -18), (0.92, "ui_blip", -22), (1.45, "mouse_click", -19), (1.47, "confirm_chime", -21)]:
    S.hit(sub0 + dt, name, db + 3)
S.hit(sub1 + 0.12, "whoosh_soft", g("whoosh_soft", -1), rate=1.15)

# the board reboots into frame 0 (the loop): every cell rolls to noise, the hero last
S.hit(E - 2.0, "flap_cascade", g("flap_cascade", 7))
