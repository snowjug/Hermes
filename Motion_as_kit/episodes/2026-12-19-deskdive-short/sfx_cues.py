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
MODE.update({k: v["mode"] for k, v in _cat.items() if k != "room_tone"})   # the catalogue's placement modes (raw / end / peak): without them every roll is trimmed to its first half-peak
# mix balance (the sound critic's round 1b table): the clatter is the sound of the world and must be heard under the voice; blips, pings, ticks and whooshes must not sit on it
BOOST = {"splitflap_short": 5, "ticker_tick": 0, "key_enter": 0, "ui_tick": 1, "ui_ping": -3, "whoosh_soft": 0, "ui_blip": -3}
g = lambda n, d=0.0: _cat[n]["gain_db"] + d + BOOST.get(n, 0)
t = S.t
bs = S.beats
P = bs[1] - bs[0]
E = DUR
L0, L1, L2, L3, L4, L5, L6 = "About 17 megabytes", "Capturing your screen", "ten to fifteen", "Destructive clicks", "DeepSeek starts", "Fast hands", "Subscribe for"


def nbi(x, early=0.16):
    b = min(range(len(bs)), key=lambda i: abs(bs[i] - x))
    return b + 1 if bs[b] < x - early else b


def nb(x, early=0.16):
    return bs[nbi(x, early)]


T = {}
T["hMB"] = nb(t(L0, "megabytes"))
T["lt"] = bs[4]
iN = nbi(t(L0, "deskdive") + 0.05, 0.1)
T["nameA"], T["name"] = bs[iN], bs[iN + 1]
T["free"] = nb(t(L0, "free"), 0.2)
T["open"] = bs[nbi(t(L0, "free"), 0.2) + 1]
iL = nbi(t(L0, "delayed"))
TL = [bs[iL - k] for k in (3, 2, 1, 0)]
TC = [x - P for x in TL]
curIn = min(t(L0, "ai") - 0.1, TC[0] - 0.9)
curOut = TC[3] + 1.1
T["cap"] = nb(t(L1, "capturing"))
T["stamp"] = bs[nbi(t(L1, "capturing")) + 1]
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
sub1 = t(L6, "day", end=True) - 0.05   # the card is gone before the board reboots
T["br0"], T["br1"], T["br2"] = nb(t(L6, "subscribe")), nb(t(L6, "new")), nb(t(L6, "every"))   # the brand rows TOOL MAN / NEW TOOL / EVERY DAY flap in

# where the last clack of a roll falls inside each take (seconds after its start, at rate 1; measured by replaying sfx_mix on the real takes, raw placement)
LAND = {"splitflap_short": [0.461, 0.449], "splitflap_long": [1.12, 1.12], "flap_cascade": [1.54, 1.54, 1.54], "flap_row": [0.906, 0.937, 0.958], "count_roll": [1.14, 1.14]}
_used = {}


def lands(tl, name, db, rate=1.0, **kw):
    """a roll of flaps whose last clack falls on tl (the takes rotate and are pinned, so the landing offset is the one measured for that take)"""
    k = _used.get(name, 0)
    _used[name] = k + 1
    take = k % len(LAND[name]) + 1
    return S.hit(tl - LAND[name][take - 1] / rate, name, db, rate=rate, take=take, **kw)


_flap_k = [0]


def hero_hit(tl, rate=1.0, pan=0.0, db=0.0):
    """a big hero cell lands: the clatter of its fall, the thock of its landing and a sharp last clack"""
    lands(tl, "splitflap_short", g("splitflap_short", 12 + db), rate=rate, pan=pan)
    S.hit(tl, "key_enter", g("key_enter", 5 + db), rate=rate * 0.9, pan=pan)
    S.hit(tl, "splitflap_flap", g("splitflap_flap", 5 + db), rate=[1.0, 1.06, 0.95, 1.03, 0.92][_flap_k[0] % 5], pan=pan)
    _flap_k[0] += 1


bed("room_tone", 0.0, DUR, g("room_tone", 0))

# ---- 0: the board boots at frame 0 (the thump has the camera kick, the cascade is every cell rolling to blank); the hero has the 17 from frame 0 and its unit lands on MB
S.hit(0.04, "thump", g("thump", 2), rate=0.9)
S.hit(0.0, "flap_cascade", g("flap_cascade", 11), rate=1.12)
hero_hit(T["hMB"], rate=0.92, pan=0.1)

# ---- the lamp test: five lamps blink in sixteenths, a tick on each peak (the last peak is the downbeat the name lands on)
for k in range(5):
    S.hit(T["lt"] - (4 - k) * P / 4 - 0.03, "ui_tick", g("ui_tick", 5), rate=0.9 + 0.09 * k, pan=-0.3 + 0.15 * k)

# ---- the hook: the hero spells DESK / DIVE / FREE and goes back to 17 MB, one beat each; on the board DESKDIVE (a station chime), FREE and OPEN SOURCE (lamp);
# the AI cursor flies in and clicks four step labels (one label lands a beat after each click)
hero_hit(T["nameA"], rate=1.0, pan=-0.1)
hero_hit(T["name"], rate=1.08, pan=0.1, db=-7)   # DIVE lands on the last 70 ms of "DeskDive": kept 5 dB lower so the final /v/ is not masked
lands(T["name"], "splitflap_short", g("splitflap_short", 3), pan=-0.15)   # the row label lands on the last 70 ms of "DeskDive": quiet
S.hit(T["name"] - 0.02, "station_chime", g("station_chime", -9))
hero_hit(T["free"], rate=1.15, pan=0.15, db=-3)
lands(T["free"], "splitflap_short", g("splitflap_short", 9), rate=1.05, pan=0.15)
hero_hit(T["open"], rate=0.95, db=-3)
lands(T["open"], "splitflap_short", g("splitflap_short", 10), rate=0.95)
S.hit(T["open"] + 0.02, "ui_blip", g("ui_blip", -1), rate=1.2)
S.hit(T["open"] + 0.06, "ui_ping", g("ui_ping", -3))
S.hit(curIn + 0.35, "whoosh_soft", g("whoosh_soft", 1), pan=0.4)
for k in range(4):
    S.hit(TC[k], "mouse_click", g("mouse_click", 3), rate=[1.0, 0.95, 1.06, 0.9][k], pan=-0.25 + 0.05 * k)
    lands(TL[k], "splitflap_short", g("splitflap_short", 10), rate=[1.0, 1.04, 0.97, 1.0][k], pan=-0.2 + 0.1 * k)
    S.hit(TL[k], "ui_tick", g("ui_tick", 4), rate=1.0 + 0.1 * k)
S.hit(curOut - 0.55, "whoosh_soft", g("whoosh_soft", -2), rate=1.25, pan=0.5)

# ---- capture: the viewfinder corners close in on the board (a swipe) and the shutter goes off on the drop of the music; the stamp "the project's own numbers" slams one beat later
S.hit(T["cap"] - 0.16, "ui_swipe", g("ui_swipe", 3), pan=-0.2)
S.hit(T["cap"], "camera_shutter", g("camera_shutter", 1))
S.hit(T["stamp"], "heavy_stamp", g("heavy_stamp", 2))
S.hit(T["stamp"], "thunk_stamp", g("thunk_stamp", -3))   # a body under the stamp, for phone speakers
# the CAPTURE label pings a beat before its number lands; <6 MS lands on the board and on the hero, then ON TIME (lamp, bell)
lands(T["capVal"] - P, "splitflap_short", g("splitflap_short", 4), rate=1.1, pan=-0.2)
lands(T["capVal"], "splitflap_short", g("splitflap_short", 9), pan=0.1)
hero_hit(T["capVal"], rate=1.05)
lands(T["capSt"], "splitflap_short", g("splitflap_short", 10), rate=0.95, pan=-0.1)
S.hit(T["capSt"] + 0.02, "ui_blip", g("ui_blip", 0), rate=1.25)
S.hit(T["capSt"], "success_ding", g("success_ding", -6))

# ---- the AI cursor's second visit: it clicks CLICK, fires three quick clicks under the number (10-15 MS lands on the first), then clicks GATE and leaves
c0, c1, g0 = T["clkAct"] - P, T["clkVal"], T["gateAct"] - P
S.hit(c0 - 0.4, "whoosh_soft", g("whoosh_soft", 0), rate=1.1, pan=0.4)
S.hit(c0, "mouse_click", g("mouse_click", 3), pan=-0.25)
for j, dt in enumerate((0.0, P / 2, P)):
    S.hit(c1 + dt, "mouse_click", g("mouse_click", 2 if j == 0 else 1), rate=[1.0, 1.08, 0.94][j], pan=0.2)
S.hit(g0, "mouse_click", g("mouse_click", 3), rate=0.95, pan=-0.25)
S.hit(g0 + 0.25, "whoosh_soft", g("whoosh_soft", -2), rate=1.25, pan=0.5)

# click: 10-15 MS, ON TIME
lands(T["clkVal"], "splitflap_short", g("splitflap_short", 9), rate=1.04, pan=0.1)
hero_hit(T["clkVal"], rate=1.0)
lands(T["clkSt"], "splitflap_short", g("splitflap_short", 10), rate=0.95, pan=-0.1)
S.hit(T["clkSt"] + 0.02, "ui_blip", g("ui_blip", 0), rate=1.25)
S.hit(T["clkSt"], "success_ding", g("success_ding", -3), rate=1.19)

# gate: the HUD pill flips into the hero panel, its countdown ticks, CONFIRM, HELD FOR YOU, the panel flips back
lands(T["pill"], "splitflap_short", g("splitflap_short", 11), rate=0.9)
S.hit(T["pill"], "thunk_stamp", g("thunk_stamp", 1))
S.hit(T["pill"] + 0.05, "ui_ping", g("ui_ping", -4), rate=0.9)
for i, dt in enumerate((1.0, 2.0)):
    S.hit(T["pill"] + dt, "ticker_tick", g("ticker_tick", 4), rate=1.0 - 0.08 * i)
lands(T["gateVal"], "splitflap_short", g("splitflap_short", 9), pan=0.1)
lands(T["gateSt"], "splitflap_short", g("splitflap_short", 10), rate=0.95, pan=-0.1)
S.hit(T["gateSt"] + 0.02, "ui_toggle_on", g("ui_toggle_on", 0), rate=0.85)
S.hit(T["gateSt"] + 0.04, "ui_blip", g("ui_blip", -2), rate=0.8)
lands(T["pillBack"], "splitflap_short", g("splitflap_short", 11), rate=0.9)
S.hit(T["pillBack"], "key_enter", g("key_enter", 3), rate=0.8)

# the model: FIRST TOKEN, the stopwatch ticks 0.0 -> 1.4 (one tick per flip), 1.4 S lands, the heat builds (riser, it ENDS on the hit) and the delay crawls in
lands(T["dsTok"], "splitflap_short", g("splitflap_short", 10), rate=0.97)
for i in range(1, 15):
    S.hit(T["swStart"] + i * 0.1, "ticker_tick", g("ticker_tick", 4 if i != 10 else 6), rate=0.9 + 0.03 * i)   # 10 Hz ticks sit on "one point four": -4 dB (the sound critic: 'point' must stay >= 6 dB over the bed in 1.5-6 kHz)
lands(T["swEnd"], "splitflap_short", g("splitflap_short", 10), rate=1.0, pan=0.1)
S.hit(T["swEnd"], "key_enter", g("key_enter", 2), rate=0.8)
S.hit(T["swEnd"] + 0.04, "ui_ping", g("ui_ping", -2), rate=0.75)
S.hit(T["dsSt"], "rise_mid", g("rise_mid", 10))
lands(T["dsSt"], "flap_row", g("flap_row", 11))
S.hit(T["dsSt"], "impact_medium", g("impact_medium", 3))
S.hit(T["dsSt"], "sub_drop", g("sub_drop", 3))
S.hit(T["dsSt"] + 0.03, "ui_error", g("ui_error", 0), length=0.3)
S.hit(T["dsSt"] + 0.05, "ui_blip", g("ui_blip", -1), rate=0.6)

# payoff: FAST snaps, SLOW crawls, VIDEO on the hero (it stays a whole beat pair), the board clears (the cascade's last clack is the last cell landing), 17 MB comes back (the loop anchor)
hero_hit(T["fast"], rate=1.2)
S.hit(T["fast"] + 0.02, "ui_ping", g("ui_ping", -2), rate=1.25)
lands(T["slow"], "flap_row", g("flap_row", 11), rate=0.9)
S.hit(T["slow"], "key_enter", g("key_enter", 3), rate=0.7)
S.hit(T["slow"] + 0.04, "ui_blip", g("ui_blip", -1), rate=0.7)
hero_hit(T["full"], rate=1.0, pan=-0.1)
S.hit(T["full"] - 0.99, "flap_cascade", g("flap_cascade", 10))
hero_hit(T["back"], rate=1.0)

# the subscribe graphic (scenes/main.ts: subscribe() from t0 = "Subscribe" - 0.9, its first click on the word)
for dt, name, db in [(0.02, "whoosh_soft", -24), (0.9, "mouse_click", -18), (0.92, "ui_blip", -22), (1.45, "mouse_click", -19), (1.47, "confirm_chime", -24)]:
    S.hit(sub0 + dt, name, db)
S.hit(sub1 + 0.12, "whoosh_soft", g("whoosh_soft", -1), rate=1.15)
# the brand rows of the end card flap in on "Subscribe" / "new tool" / "every day": a roll that lands on each beat, a soft tick on the landing
for i, key in enumerate(("br0", "br1", "br2")):
    lands(T[key], "splitflap_short", g("splitflap_short", 5), rate=[1.0, 1.05, 0.96][i], pan=[-0.12, 0.0, 0.12][i])
    S.hit(T[key], "ui_tick", g("ui_tick", 2), rate=[1.0, 1.1, 1.2][i], pan=[-0.12, 0.0, 0.12][i])

# the board reboots into frame 0 (the loop): every cell rolls to noise, the hero last; a riser that ENDS at the end of the piece, so the thump of frame 0 is its release
S.hit(E - 2.0, "flap_cascade", g("flap_cascade", 13))
S.hit(E - 0.05, "rise_mid", g("rise_mid", 8))
