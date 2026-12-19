# The sound cue sheet of the Argus video, run by analysis/sfx_mix.py (cue, bed, typing, LY, DUR, EP in scope). The world of this video is a wall of CRT monitors
# watched by a tape machine, so the kit is power-ups, tracking noise, static, a rewind, stopwatch clicks and UI clicks, all keyed to what scenes/main.ts shows:
# the CRT switching on, the freeze spike, the 60-second chart forgetting it, the thirty-day slam, the wall of eyes waking (heartbeats), a channel change
# (tracking + whoosh) every time the camera lands on a monitor, the real UI's clicks and typing, the rewind to the spike, the culprit stamp, the five metric
# cards pinging in turn, the file dragged in, the port closed, the two races in real time (start click, ticks, the finish ding of the fast lane), the four catch plates
# with static, the ripple of "remembers", and the two subscribe graphics.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
g = lambda n, d=0.0: _cat[n]["gain_db"] + d
t = S.t
H = S.hit
Q = ["Your PC froze", "It's called", "Open History", "Every five seconds", "A file won't", "Port 8080", "By the project's own", "Now the catch", "That's Argus"]
L = [t(q) for q in Q]
w = lambda i, word, nth=0, end=False: t(Q[i], word, nth, end)
BP = 60.0 / 104.0
snap_beat = lambda x: 0.3 + int((x - 0.3) / BP + 0.25 + 1e-9) * BP  # the beat at or just before x (as scenes/main.ts snapBeat)
ceil_beat = lambda x: 0.3 + (-int(-((x - 0.3) / BP - 0.1) // 1)) * BP  # the first beat at or after x (as ceilBeat)
SUB = [(0.02, "whoosh_soft", -24), (0.9, "mouse_click", -23), (0.92, "ui_blip", -28), (1.45, "mouse_click", -24), (1.47, "confirm_chime", -26)]

# the clocks of the plate (same formulas as scenes/main.ts)
t_enter, t_exit = 0.45, w(0, "seconds") + 0.1
t_morph, t_days = w(0, "thirty") - 0.25, w(0, "thirty") + 0.25
t_eyes = w(1, "hundredeyed") - 0.7
land = [snap_beat(L[2]), snap_beat(L[3]), snap_beat(L[4]), snap_beat(L[5]), snap_beat(L[6])]  # the beats the camera lands on
land_proc = snap_beat(w(1, "windows") + 0.6)
t_stamp = snap_beat(w(2, "culprit") + 0.4)  # the music's impact: the culprit stamp
t_rew = snap_beat(w(2, "and", 1) - 0.05)  # the click on the spike
t_race = (ceil_beat(w(6, "739") - 0.739), ceil_beat(w(6, "52") - 0.052))
t_catch, t_end = L[7], L[8]
plates = [w(7, "windows") - 0.15, w(7, "official") - 0.25, w(7, "authors") - 0.25, w(7, "history") - 0.15]

# ---- under everything: the tape machine and the room
bed("tape_hiss", 0.0, DUR, g("tape_hiss", 7.0), fin=0.3, fout=1.5)
bed("room_tone", 0.0, DUR, g("room_tone", 5.0), fin=0.5, fout=1.5)

# ---- 0 hook: the CRT switches on, a freeze spike runs across the 60-second chart and is forgotten, then thirty days
H(0.02, "power_up", g("power_up", -8), rate=1.0)
H(0.04, "static_burst", g("static_burst", -7))
H(0.3, "thump", g("thump", -4), rate=0.886)  # F1
H(0.3, "thunk_stamp", g("thunk_stamp", -4), take=3, rate=1.2)  # mid-range body for the thump: a sub alone vanishes on a phone
H(t_enter, "glitch_stutter", g("glitch_stutter", -4))
H(t_enter + 0.02, "ui_error", g("ui_error", -3), rate=0.9)
H(t_enter + 0.1, "sub_drop", g("sub_drop", -5), rate=1.1, take=1)
H(w(0, "froze") - 0.02, "ui_pop", g("ui_pop", 0), rate=0.8)  # the FREEZE label and its time
# the 60-second chart scrolls under the spike: a clock on the beat (not on "Why?", which has its own ping)
for i in range(2, 11):
    if i != 5:
        H(0.3 + i * BP, "ticker_tick", g("ticker_tick", 0))
H(w(0, "why") - 0.02, "ui_ping", g("ui_ping", -5), rate=0.891, take=1)  # G6 (0.891 x A6; 0.841 was F#6)
H(t_exit - 0.6, "scan_sweep", g("scan_sweep", -4), rate=0.8)
H(t_exit, "glitch_burst", g("glitch_burst", -4))
H(t_exit + 0.03, "static_burst", g("static_burst", -8))
H(t_exit + 0.05, "downlifter_short", g("downlifter_short", -4))
H(t_exit + 0.06, "thunk_stamp", g("thunk_stamp", -2), take=3)  # the GONE stamp
# the camera starts to pull back on "this free app"; the thirty-day chart draws itself, "30 DAYS" slams on "thirty"
H(t_morph - 0.8, "whoosh_long", g("whoosh_long", 0))
th = w(0, "thirty")
H(th + 0.02, "rise_mid", g("rise_mid", 1), mode="end")  # the catalog's mode for a riser: it ENDS at the cue time (the sheet runs without the catalog modes)
H(th + 0.04, "impact_large", g("impact_large", 1))
H(th + 0.04, "sub_drop", g("sub_drop", 1), take=1)
H(th + 0.04, "thunk_stamp", g("thunk_stamp", 0), take=3)
S.ticks(t_days, t_days + 0.95, 16, "ui_tick", g("ui_tick", -3), 0.9, 1.3)
H(w(0, "default") - 0.05, "ui_pop", g("ui_pop", 1), rate=1.1)
# the red day: the ring draws on, "still there"
H(w(0, "default") + 0.1, "radar_blip", g("radar_blip", 0), rate=0.9)
H(w(0, "default") + 0.5, "ui_ping", g("ui_ping", -2), rate=0.8)

# ---- 1 the name: the wall wakes as eyes (two heartbeats), the title, the chips, the camera pushes into the Processes page
H(t_eyes - 0.1, "heartbeat", g("heartbeat", 1))
H(t_eyes - 0.1, "thunk_stamp", g("thunk_stamp", -6), take=3, rate=1.4)
H(t_eyes + 0.65, "heartbeat", g("heartbeat", 0), rate=0.905, take=2)  # A1
H(t_eyes + 0.65, "thunk_stamp", g("thunk_stamp", -6), take=3, rate=1.3)
H(t_eyes, "whoosh_sub", g("whoosh_sub", 0))
t0 = w(1, "argus") - 0.1
H(t0 + 0.1, "whoosh_fast", g("whoosh_fast", -1))
H(t0 + 0.55, "impact_small", g("impact_small", 0), rate=0.963)
for i in range(4):
    H(t0 + 1.0 + i * 0.16 + 0.15, "ui_pop", g("ui_pop", 0), rate=1.0 + 0.1 * i)
H(w(1, "windows") - 0.95, "whoosh_long", g("whoosh_long", -11))
H(land_proc - 0.3, "vhs_tracking", g("vhs_tracking", -4), length=1.0, fade=0.3)  # cut like the hop trackings: untrimmed, its loudest part sat on "written in"
H(land_proc, "vcr_clunk", g("vcr_clunk", -2))
for i in range(5):
    H(w(1, "windows") + 0.5 + i * 0.1 + 0.12, "ui_blip", g("ui_blip", -2), rate=[1.0200, 1.1450, 1.2852, 1.4426, 1.5284][i], take=1)  # F G A B C

# ---- every landing on a monitor is a channel change: the hop starts with a whoosh, a short tracking burst, the clunk on the beat; every hop goes to the right
# on the wall, so the first whoosh sits left and the second (as the dive starts) right
for k, tl in enumerate(land):
    H(tl - 1.05, "whoosh_soft", g("whoosh_soft", -4), rate=0.9 + 0.04 * k, pan=-0.35)
    H(tl - 0.4, "whoosh_soft", g("whoosh_soft", -5), rate=1.15, pan=0.35)
    H(tl - 0.35, "vhs_tracking", g("vhs_tracking", -3), length=0.9)
    H(tl, "vcr_clunk", g("vcr_clunk", -2))

# ---- 2 history: the tab, the range, scrubbing along the chart, the click, the rewind, the list, the culprit
t_tab, t_range = w(2, "history") + 0.05, w(2, "range") - 0.2
H(t_tab, "mouse_click", g("mouse_click", 0))
H(t_tab + 0.04, "ui_swipe", g("ui_swipe", 0))
H(t_range, "mouse_click", g("mouse_click", 0))
H(t_range + 0.08, "ui_toggle_on", g("ui_toggle_on", -2), rate=1.108, take=2)  # E7
S.ticks(w(2, "click") - 0.1, t_rew - 0.1, 5, "ui_tick", g("ui_tick", -2), 0.9, 1.3)
H(t_rew, "mouse_click", g("mouse_click", 1))
H(t_rew, "tape_rewind", g("tape_rewind", 0))
H(t_rew + 0.02, "glitch_burst", g("glitch_burst", -4))
H(t_rew + 0.9, "tape_stop", g("tape_stop", -3), length=0.5)
H(w(2, "shows") - 0.1, "ui_pop", g("ui_pop", 0), rate=1.0)
for i in range(3):
    H(w(2, "shows") + 0.1 + i * 0.16, "ui_blip", g("ui_blip", -1), rate=[1.0200, 1.1450, 1.2852][i], take=1)  # F G A
H(w(2, "culprit") - 0.05, "scan_sweep", g("scan_sweep", -4), rate=1.2)  # the ring draws on
# on the music's impact; the mix was 4-7 LU under the speech here, so the stamp gets a mid-range body and a crack (heavy_stamp is all sub)
H(t_stamp, "heavy_stamp", g("heavy_stamp", 5))
H(t_stamp, "thunk_stamp", g("thunk_stamp", 4), take=3)
H(t_stamp + 0.005, "static_burst", g("static_burst", -6))
H(t_stamp + 0.1, "confirm_chime", g("confirm_chime", -3), rate=0.8, take=1)  # F6

# ---- 3 the five cards ping in turn, a frame is saved every few seconds
H(0.3 + 14 * 4 * BP, "thunk_stamp", g("thunk_stamp", 5), take=3)  # the music's second impact, the hop to the file
H(w(3, "cpu") - 0.9, "whoosh_soft", g("whoosh_soft", 0), rate=1.1)
for k, word in enumerate(["cpu", "memory", "disk", "network", "gpu"]):
    tw = w(3, word) - 0.05
    H(tw, "ui_ping", g("ui_ping", -9), rate=[0.891, 1.0, 1.189, 1.335, 1.498][k], take=1, pan=-0.4 + 0.2 * k)  # G A C D E: a rising scale in the key (A minor; 0.891 = G6); panned across the row of cards
    H(tw + 0.02, "ui_blip", g("ui_blip", -9), rate=1.2852, take=1, pan=-0.4 + 0.2 * k)  # A6
S.ticks(w(3, "five") - 0.2, land[2] - 1.2, 5, "ticker_tick", g("ticker_tick", 0), 1.0, 1.0)
H(w(3, "plus") - 0.2, "whoosh_soft", g("whoosh_soft", -3), rate=0.9)  # the tilt down to the table
H(w(3, "busiest") + 0.05, "radar_blip", g("radar_blip", 0), rate=0.979, take=2)  # D6
H(w(3, "processes") + 0.1, "confirm_chime", g("confirm_chime", -9), take=1)  # A6

# ---- 4 the file: it will not delete, is dragged in, the dialog checks and lists the holders
tf = w(4, "wont")
H(w(4, "file") - 0.2, "ui_pop", g("ui_pop", 0), rate=0.9)
H(tf + 0.05, "ui_error", g("ui_error", 0), rate=0.85)
typing("key_click", tf + 0.1, tf + 0.5, g("key_click", -6), step=0.05)
t_drag, t_drop = w(4, "drag") - 0.2, w(4, "window") + 0.05
H(t_drag, "mouse_click", g("mouse_click", 0))
H(t_drag + 0.1, "ui_swipe", g("ui_swipe", 1))
H(t_drop, "ui_pop", g("ui_pop", -2), rate=0.9)
H(t_drop + 0.08, "ui_chime", g("ui_chime", -4))
H(t_drop + 0.4, "scan_sweep", g("scan_sweep", -10))
tl_ = w(4, "lists") - 0.1
H(tl_ + 0.02, "success_ding", g("success_ding", -16), take=1, length=0.4, fade=0.15)  # G6: short and quiet, it sits on "lists"
H(tl_ + 0.2, "ui_blip", g("ui_blip", -14), rate=1.1)
H(tl_ + 0.38, "ui_blip", g("ui_blip", -14), rate=1.3)
H(w(4, "open", 0, True) - 0.2, "ui_tick", g("ui_tick", 0), rate=1.2)

# ---- 5 the port: the terminal's error, typing 8080, the list narrows, the owner, the menu, the connection closes
H(w(5, "8080") + 0.1, "ui_error", g("ui_error", -1), rate=0.9)  # the error window slides in
H(w(5, "already"), "thump", g("thump", -3), rate=0.8)
tt = w(5, "search") - 0.05
typing("key_click", tt, tt + 0.5, g("key_click", -2), step=0.12)
H(tt + 0.55, "key_enter", g("key_enter", -3))
H(tt + 0.6, "ui_swipe", g("ui_swipe", 0))
H(w(5, "owns") - 0.05, "radar_blip", g("radar_blip", 9), rate=1.099, take=2)  # E6, in the gap before "owns": the accent on the music's impact
H(0.3 + 19 * 4 * BP, "thunk_stamp", g("thunk_stamp", 4), take=3)  # 44.146, the owner row lights up
tm = w(5, "close") - 0.12
H(tm - 0.05, "mouse_click", g("mouse_click", -1), rate=0.9)
H(tm + 0.2, "ui_pop", g("ui_pop", 0), rate=0.95)
tcl = w(5, "connection") + 0.12
H(tcl, "mouse_click", g("mouse_click", 1))
H(tcl + 0.06, "zap_short", g("zap_short", -2))
H(tcl + 0.1, "ui_toggle_off", g("ui_toggle_off", 0), rate=0.992, take=2)  # G6

# ---- 6 the race, in real time: two beats of countdown, a click on the third, ticks while it runs, a bright ding for the fast lane, a dull thunk for the slow one,
# then copies of the fast bar fill the slow one and the ratio lands
for k, (tr, fast, slow, n, stag) in enumerate([(t_race[0], 0.739, 2.97, 4, 0.12), (t_race[1], 0.052, 0.871, 17, 0.055)]):
    H(tr - 2 * BP, "ui_ping", g("ui_ping", -4), rate=0.8)
    H(tr - BP, "ui_ping", g("ui_ping", -4), rate=0.9)
    H(tr - 0.02, "stopwatch_click", g("stopwatch_click", 1))
    # the stopwatch runs on the sixteenth-note grid of the music, with a light accent on every fourth tick
    q = BP / 4
    for j in range(1, int((slow - 0.1) / q) + 1):
        H(tr + j * q, "stopwatch_tick", g("stopwatch_tick", -2 + (2 if j % 4 == 0 else 0)), rate=1.0 + 0.008 * j)
    H(tr + fast, "success_ding", g("success_ding", -4 - 7 * k), rate=[1.0, 1.1225][k], take=1, **({"length": 0.4, "fade": 0.15} if k else {}))  # G6 / A6; the second sits on "52"
    H(tr + fast + 0.02, "impact_small", g("impact_small", -1), rate=0.963)  # A1 (1.1 was B1, 31 cents sharp of the key)
    H(tr + slow, "thunk_stamp", g("thunk_stamp", -2), rate=0.9)
    S.ticks(tr + slow + 0.1, tr + slow + 0.1 + (n - 1) * stag, n, "ui_tick", g("ui_tick", -3), 1.1, 1.3)  # the copies pop in
    H(tr + slow + 0.2 + n * stag, "ui_pop", g("ui_pop", 1), rate=1.0 + 0.15 * k)
    H(tr + slow + 0.25 + n * stag, "stamp", g("stamp", -2))

# ---- 7 the catch: the wall goes cold; four plates, each slams in with a burst of static
H(t_catch - 0.1, "power_down", g("power_down", 0))
H(t_catch - 0.04, "sub_drop", g("sub_drop", 1), rate=0.9, take=1)
H(t_catch + 0.02, "heavy_stamp", g("heavy_stamp", -1), take=1)  # E1 (take 2 is F#1)
for k, tp in enumerate(plates):
    H(tp, "static_burst", g("static_burst", -9 if k in (0, 3) else -6), pan=-0.3 if k % 2 == 0 else 0.3)  # plates 1 and 4 land on the weakest words ("It's", "And")
    H(tp + 0.06, "thunk_stamp" if k < 3 else "heavy_stamp", g("thunk_stamp" if k < 3 else "heavy_stamp", -5 if k == 3 else -1), rate=1.0 - 0.04 * k)
    H(tp - 0.02, "whoosh_fast", g("whoosh_fast", -12 if k == 0 else -9))
H(w(7, "history") + 0.4, "glitch_stutter", g("glitch_stutter", -2))
H(w(7, "running") + 0.1, "vhs_tracking", g("vhs_tracking", -6))
H(t_end - 0.04, "rise_tone", g("rise_tone", 1), mode="end")  # ends on the music's impact (see rise_mid)
# a soft clock on every second beat in the three cue-free stretches of the catch (the break is the quietest part of the music)
for tb in [0.3 + b * BP for b in range(0, 150, 2)]:
    if 64.2 <= tb <= 66.8 or 68.0 <= tb <= 70.5 or 73.3 <= tb <= 75.6:
        H(tb, "ticker_tick", g("ticker_tick", -6))

# ---- 8 sign-off: the name rises on the music's impact, the chips land on the words, the ripple of "remembers", the subscribe graphic
H(t_end + 0.02, "whoosh_fast", g("whoosh_fast", 0), rate=0.9)
H(t_end, "impact_small", g("impact_small", 1), rate=0.963)  # exactly on the music's impact, retuned from A#1 to A1 (the bass)
for dt in (-0.05, 0.4, 0.8):
    H(w(8, "free") + dt + 0.04, "ui_pop", g("ui_pop", 0), rate=1.0 + 0.1 * (dt + 0.05) * 2)
H(w(8, "stars") - 0.01, "ui_ping", g("ui_ping", -5), rate=1.189, take=1)  # C7
tr_ = w(8, "remembers") - 0.05
H(tr_ + 0.02, "impact_medium", g("impact_medium", 0))
H(tr_ + 0.04, "glass_chime_mid", g("glass_chime_mid", -9)) if "glass_chime_mid" in _cat else None
H(tr_ + 0.06, "whoosh_soft", g("whoosh_soft", -3), rate=1.1)
H(tr_ + 0.22, "ui_chime", g("ui_chime", -9))

t_sub = w(8, "subscribe") - 0.1
for dt, n, d in SUB:
    H(t_sub + dt, n, d, **({"take": 1, "rate": 1.2852} if n == "ui_blip" else {}))  # the blip on A6

# the channel's small subscribe reminder, in the pause between catches 2 and 3 (its clicks land at the end of "yet."; soft, it must not touch the voice: the chime is cut before "The")
t_mini = w(7, "yet") - 0.8
for dt, n, d in SUB:
    H(t_mini + dt, n, d + (3 if dt > 1.0 else 0), **({"take": 1, "rate": 1.2852} if n == "ui_blip" else {"length": 0.35, "fade": 0.12} if n == "confirm_chime" else {}))

# appended last so that the take alternation of the cues above does not shift
H(land_proc - 0.93, "whoosh_soft", g("whoosh_soft", -2), rate=0.9, take=1)  # the Processes dive accelerates in the voice's colon pause after "myth:": give it a sound
H(w(8, "day", 0, True) + 0.04, "ui_ping", g("ui_ping", -8), rate=1.0, take=1)  # A6, the tonic, as the voice ends
