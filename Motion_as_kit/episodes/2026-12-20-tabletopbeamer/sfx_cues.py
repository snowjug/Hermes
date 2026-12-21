# The sound cue sheet of the TableTop Beamer video, run by analysis/sfx_mix.py (cue, bed, typing, LY, DUR, EP in scope). The world of this video is a dark game table lit only by
# a ceiling projector: the room's air, the crackle of the projected fire, the knock of a token and the minis, a lens focusing, UI ticks and pops on every callout, a scanner sweep
# for the auto calibration, split-flap clatter for the DLP micro-mirrors, glass / ice / bubbles for the RPG brushes, an odometer for the 327 and stamps for the catch, all keyed
# to what scenes/main.ts shows (the same word anchors and formulas).
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
g = lambda n, d=0.0: _cat[n]["gain_db"] + d
H = S.hit
Q = ["That fire", "It's called", "On Nemesis", "Your PC", "Why does it need", "For board games", "Version 2.3", "Now the catch", "Download a release", "That's TableTop"]
w = lambda i, word, nth=0, end=False: S.t(Q[i], word, nth, end)
SUB = [(0.02, "whoosh_soft", -24), (0.9, "mouse_click", -18), (0.92, "ui_blip", -22), (1.45, "mouse_click", -19), (1.47, "confirm_chime", -21)]
# ui_blip take 1 is about 1370 Hz: these rates are the pitches of the music's key (A dorian)
A6, C7, D7, E7, G7 = 1.2852, 1.5284, 1.7157, 1.9254, 2.2874


def fire(t0, t1, d, pan=0.0):
    """The crackle of a projected fire: sizzle takes laid end to end (the sample is not a loop), each a little different."""
    i, t = 0, t0
    while t < t1 - 0.25:
        H(t, "spark_sizzle", g("spark_sizzle", d), take=1 + i % 2, rate=0.94 + 0.05 * (i % 3), pan=pan, length=min(1.7, t1 - t + 0.15), fade=0.3)
        t += 1.4
        i += 1


def pop(t, d=-1.0, rate=1.0, blip=None, pan=0.0):
    """A callout / chip appears: a soft pop, plus a blip in the key when `blip` is a rate."""
    H(t, "ui_pop", g("ui_pop", d), rate=rate, pan=pan)
    if blip:
        H(t + 0.015, "ui_blip", g("ui_blip", d - 6), take=1, rate=blip, pan=pan)


# ---- under everything: the room's air (a projector fan and a dark room); it fades with the lamp at the end
bed("room_tone", 0.0, DUR, g("room_tone", 5.0), fin=0.5, fout=1.6)

# ---- 0 hook: a fire burns on the board (it is projected light), the camera rises to the lamp, the token moves and the fire follows
t_lift, t_land = w(0, "move", 1) - 0.35, w(0, "token") + 0.55
fire(0.1, t_land - 0.1, -5)
H(0.0, "spark_sizzle", g("spark_sizzle", 3), take=1, length=0.5, fade=0.15)  # the ignition: the picture is a burning table, so something must burn before the first word
H(0.3, "whoosh_soft", g("whoosh_soft", -6), rate=0.8, mode="end")  # a low flame swell that ends on the thump
H(0.3, "thump", g("thump", -9), rate=0.8)
H(3.26, "rise_mid", g("rise_mid", -4), mode="end")  # the climb to the lens (1.7 - 3.34 s)
H(2.4, "whoosh_long", g("whoosh_long", -3), rate=0.95)
H(3.36, "lens_clink", g("lens_clink", -1), take=1)  # "projector,": the camera is at the lens
H(3.40, "focus_whirr", g("focus_whirr", -2))
H(4.4, "whoosh_fast", g("whoosh_fast", -5))  # and back down onto the table
H(w(0, "app"), "ui_blip", g("ui_blip", -10), take=1, rate=A6)
H(t_lift - 0.02, "soft_tap", g("soft_tap", 4), take=1)  # the token is lifted
H((t_lift + t_land) / 2, "whoosh_soft", g("whoosh_soft", -3), rate=0.9, pan=0.15)
H(t_land - 0.45, "spark_zip", g("spark_zip", -3))  # the fire follows it
H(t_land - 0.03, "ui_blip", g("ui_blip", -6), take=1, rate=A6)  # the camera "sees" the token: the mint corner ticks
pop(w(0, "move") - 0.3, -3, 0.9)  # the README-demo chip
pop(w(0, "that"), -9, 0.85)  # the hook headline lands: THAT FIRE ...
pop(w(0, "isn't"), -7, 1.0, A6)  # ... ISN'T REAL.
H(t_land, "block_thud", g("block_thud", -2), take=2)
H(t_land + 0.01, "thump", g("thump", -6), rate=0.85)
H(t_land + 0.03, "whoosh_fast", g("whoosh_fast", -10), rate=0.8)  # the new fire flares
fire(t_land, 17.4, -9)

# ---- 1 the title: the drop on the downbeat (8.04), the word BEAMER, the five chips, the camera pulls back
H(8.04, "rise_mid", g("rise_mid", -2), mode="end")
H(8.0, "whoosh_sub", g("whoosh_sub", -3))
H(8.04, "impact_large", g("impact_large", 0))
H(8.04, "sub_drop", g("sub_drop", 0), take=1)
H(8.07, "thunk_stamp", g("thunk_stamp", -1), take=3)
tb = w(1, "beamer")
H(tb + 0.02, "impact_small", g("impact_small", 0), rate=0.963)
H(tb + 0.02, "thunk_stamp", g("thunk_stamp", -5), take=3, rate=1.2)
for tt, r in [(w(1, "free"), A6), (w(1, "opensource"), C7), (w(1, "projection"), D7), (w(1, "board"), E7), (w(1, "tabletop", 1), G7)]:
    pop(tt - 0.05, -1, 1.0 + 0.04 * (r - A6), r)
pop(w(1, "tabletop", 1) + 0.25, -4, 0.95)  # the honest chip: NEEDS A CEILING PROJECTOR
H(9.3, "whoosh_long", g("whoosh_long", -4), rate=0.9)
H(14.65, "whoosh_soft", g("whoosh_soft", -7), rate=1.1)

# ---- 2 the USB camera: the camera flies to it, the callout, the auto calibration (test dots, a scan line, the outlines snap), 24 piece types, boxes, alarm and fire on their own
pop(w(2, "nemesis") - 0.12, -3, 0.9)
H(15.6, "whoosh_fast", g("whoosh_fast", -4), pan=0.2)
tu = w(2, "usb") - 0.1
pop(tu, -1, 1.0, A6)
H(tu + 0.12, "lens_clink", g("lens_clink", -2), take=2)
H(tu + 0.4, "focus_whirr", g("focus_whirr", -4), rate=1.1)
tl = w(2, "lines")
H(tl - 0.15, "whoosh_fast", g("whoosh_fast", -3), rate=0.75, pan=-0.3)  # the camera drops from the rig onto the table (17.3 - 18.5 s)
pop(tl - 0.17, -3, 0.9)  # AUTO CALIBRATION
S.ticks(tl - 0.55, tl + 0.2, 8, "ui_tick", g("ui_tick", 0), 0.9, 1.3)  # the test dots light up
H(tl, "scan_sweep", g("scan_sweep", -2), rate=1.25)  # the scan line crosses the table (18.0 - 19.3 s)
t_snap = w(2, "up") + 0.1  # the outlines snap onto the printed rooms
H(t_snap - 0.03, "zap_short", g("zap_short", -2))
H(t_snap, "thunk_stamp", g("thunk_stamp", 0), take=3)
H(t_snap, "impact_small", g("impact_small", -2), rate=1.0)
H(t_snap + 0.04, "ui_toggle_on", g("ui_toggle_on", 0), take=2)
H(t_snap + 0.06, "ui_ping", g("ui_ping", -3), take=1)  # LOCKED ON (A6)
t24 = w(2, "24")
H(t24 - 0.04, "whoosh_soft", g("whoosh_soft", -6), rate=1.2)
H(t24, "impact_medium", g("impact_medium", -3))
H(t24, "sub_drop", g("sub_drop", -2), take=2)
H(t24, "thunk_stamp", g("thunk_stamp", -5), take=3)  # a mid knock over the low hit (phone speakers)
S.ticks(t24 + 0.1, t24 + 0.1 + 23 * 0.065, 24, "ui_tick", g("ui_tick", -1), 0.9, 1.6)  # the 24 squares fill in, one by one
tk = w(2, "kinds")
pop(tk - 0.12, -3, 1.0)  # DETECTED: MINIATURE . TOKEN . DAMAGE CUBE
S.ticks(tk - 0.1, tk + 0.6, 7, "macro_tick", g("macro_tick", 3), 0.9, 1.3)  # a detection box on each piece
for i in range(3):
    H(tk + 0.4 + i * 0.25 + 0.28, "block_thud", g("block_thud", -5), take=1 + i, pan=0.3, rate=1.1 - 0.05 * i)  # the damage cubes drop into room 7
te = w(2, "effects")
for i, d in enumerate([-2, -6, -9]):  # the alarm in room 6 pulses
    H(te + i * 1.05, "ui_error", g("ui_error", d), rate=0.95)
pop(te, -2)  # PIECE ENTERS ROOM > ALARM
tt_ = w(2, "trigger")
H(tt_ - 0.25, "spark_zip", g("spark_zip", -2), pan=0.3)
pop(tt_ - 0.05, -3, 1.15, pan=0.3)  # CUBES > FIRE
fire(tt_ - 0.05, w(3, "phone") - 0.3, -8, pan=0.25)

# ---- 3 the PC, the Pi, the projector, the phone: the camera pulls far back; a data stream runs PC -> Pi; the beam surges; a tap on the phone lights a room
tp = w(3, "pc")
H(tp - 0.5, "whoosh_fast", g("whoosh_fast", -3), pan=-0.2)
pop(tp - 0.02, -2, 1.0, D7, pan=-0.3)
H(tp, "power_up", g("power_up", -8), pan=-0.4)
ts = w(3, "streams")
pop(ts - 0.12, -3, 0.9)  # LIVE VIDEO STREAM
H(ts - 0.1, "data_stream", g("data_stream", 0), pan=-0.3)
H(ts + 1.4, "data_stream", g("data_stream", -3), rate=1.05)
tr_ = w(3, "raspberry")
pop(tr_ - 0.07, -1, 1.0, D7)
tf = w(3, "feeds")
H(tf + 0.05, "whoosh_soft", g("whoosh_soft", -5), rate=0.9)
H(tf + 0.1, "thump", g("thump", -7), rate=0.8)
pop(w(3, "projector") - 0.1, -1, 1.0, E7)
H(w(3, "phone") - 0.65, "whoosh_long", g("whoosh_long", -4), pan=0.3)  # the camera goes to the phone
pop(w(3, "phone") - 0.05, -2, 1.0, C7, pan=0.3)
t_tap = w(3, "remote") + 0.15
H(t_tap - 0.02, "ui_toggle_on", g("ui_toggle_on", 1), take=1)
H(t_tap, "soft_tap", g("soft_tap", 5), take=2)
H(t_tap + 0.05, "spark_zip", g("spark_zip", -3), pan=-0.1)
fire(t_tap + 0.1, w(4, "dlp") + 0.9, -7, pan=-0.1)

# ---- 4 DLP: the camera climbs to the lens, a mirror per pixel (split-flaps clatter), black pixels tilt away, the room goes dark and only the effects glow
td = w(4, "dlp")
H(td - 0.9, "whoosh_long", g("whoosh_long", -4), rate=1.1)
H(td - 0.07, "ui_swipe", g("ui_swipe", -1))
pop(td - 0.05, -2, 0.9)
H(td + 0.55, "flap_cascade", g("flap_cascade", -1), take=1)  # the mirrors flip (the tilt animation, 33.9 - 36.3 s)
pop(td + 1.0, -3, 1.0, A6)  # LIT PIXEL
tbk = w(4, "black")
pop(tbk, -3, 0.85, 0.9627)  # BLACK PIXEL (E6)
H(tbk + 0.05, "splitflap_long", g("splitflap_long", -2), take=1)
S.ticks(tbk + 0.2, tbk + 1.1, 12, "splitflap_flap", g("splitflap_flap", 5), 0.9, 1.1)
to = w(4, "only")
H(to - 0.45, "power_down", g("power_down", -5))  # the room goes dark
H(to - 0.4, "downlifter_short", g("downlifter_short", -4))
H(to - 0.05, "spark_zip", g("spark_zip", -3))  # ... and only the effects glow
fire(to + 0.1, w(5, "upload") - 0.4, -6)

# ---- 5 board games: the photo, the shutter, the rooms are drawn, a phone taps: snow, heat, alarm
tup = w(5, "upload")
H(tup - 0.14, "paper_slide", g("paper_slide", -1))
H(tup - 0.1, "ui_swipe", g("ui_swipe", 0))
H(w(5, "photo"), "camera_shutter", g("camera_shutter", 0))
H(w(5, "photo") + 0.08, "slide_click", g("slide_click", 1), take=1)
tdr = w(5, "draw")
pop(tdr - 0.06, -2)
S.ticks(tdr - 0.05, w(5, "then"), 11, "ui_tick", g("ui_tick", 1), 0.9, 1.5)  # a cursor traces each of the 11 rooms
tap = w(5, "tap")
H(tap - 0.18, "whoosh_soft", g("whoosh_soft", -7), rate=1.2, pan=0.4)
pop(tap - 0.18, -2, 1.0, pan=0.4)  # the phone slides in
for word, snd, d, kw in [("snow", "glass_chime_high", -6, {"take": 1}), ("heat", "air_escape", -7, {"take": 2}), ("alarm", "ui_error", -4, {})]:
    tw_ = w(5, word)
    H(tw_ - 0.15, "ui_click", g("ui_click", 1), pan=0.4)  # the tap on the phone
    H(tw_ - 0.14, "soft_tap", g("soft_tap", 4), take=3, pan=0.4)
    H(tw_ + 0.02, snd, g(snd, d), **kw)

# ---- 6 v2.3 RPG mode: the version card (on bar 24), the mat slides in, the map blooms, fog of war, the three brushes, rulers, the castle and the black cutout
tv = w(6, "version")
H(tv - 0.12, "whoosh_fast", g("whoosh_fast", -5), pan=-0.2)
H(tv + 0.02, "impact_medium", g("impact_medium", -2))
H(tv + 0.02, "sub_drop", g("sub_drop", -2), take=2)
H(tv + 0.05, "thunk_stamp", g("thunk_stamp", -3), take=3)
t23 = w(6, "23")
H(t23 + 0.55, "paper_slide", g("paper_slide", 0), rate=0.8)
H(t23 + 0.6, "whoosh_soft", g("whoosh_soft", -5), rate=0.8)
H(t23 + 1.15, "block_thud", g("block_thud", -4), take=2, rate=0.8)  # the mat settles
for i in range(5):
    H(t23 + 1.0 + i * 0.08, "soft_tap", g("soft_tap", 3), take=1 + i % 3, rate=0.9 + 0.07 * i)  # the five minis appear on the mat
H(t23 + 1.6, "refraction_swoosh", g("refraction_swoosh", -3))  # the map blooms (46.5 - 47.1 s)
tfg = w(6, "fog")
H(tfg - 0.1, "rise_short", g("rise_short", -3), mode="end")
pop(tfg - 0.07, -1, 0.8)  # FOG OF WAR
H(tfg - 0.1, "air_escape", g("air_escape", -4), take=1, length=0.35, fade=0.12)  # it must end before "of" (48.02): it sat under "war,"
H(tfg - 0.1, "rumble", g("rumble", -6), length=1.8, fade=0.8)
twr = w(6, "war")
H(twr, "whoosh_soft", g("whoosh_soft", -9), rate=0.85)
H(twr + 0.05, "glass_chime_low", g("glass_chime_low", -12), take=1)  # the fog parts around the minis (A5)
brush = [("fire", "spark_zip", -2, {}), ("ice", "glass_cascade", -4, {"take": 1}), ("water", "bubble_stream", -3, {"take": 1})]
for word, snd, d, kw in brush:
    tbw = w(6, word)
    pop(tbw - 0.1, -2, 1.0 + 0.05 * (["fire", "ice", "water"].index(word)))
    H(tbw - 0.05, snd, g(snd, d), **kw)
fire(w(6, "fire") + 0.1, w(6, "terrain") + 0.3, -9)
trl = w(6, "rulers")
pop(trl - 0.05, -2, 1.1, A6)
H(trl + 0.2, "whoosh_soft", g("whoosh_soft", -6), rate=1.3)
tin = w(6, "inches")
pop(tin - 0.1, -2, 1.0, C7)
S.ticks(tin + 0.2, tin + 0.7, 8, "macro_tick", g("macro_tick", 2), 0.95, 1.35)  # the ruler's inch marks
H(tin + 0.72, "ui_blip", g("ui_blip", -8), take=1, rate=D7)
tcu = w(6, "cutouts")
H(tcu + 0.02, "whoosh_soft", g("whoosh_soft", -6), rate=1.3)
H(tcu + 0.12, "block_thud", g("block_thud", -3), take=3, rate=0.9)  # the castle
H(tcu + 0.15, "power_up", g("power_up", -12), rate=0.9)  # its own little light
tkp = w(6, "keep")
pop(tkp - 0.1, -2, 1.0, E7)  # BLACK CUTOUT
H(tkp - 0.35, "whoosh_fast", g("whoosh_fast", -9), pan=0.2)

# ---- 7 the catch: the lamp dims, the plate slams; the three-item checklist (a tick-in-a-box for each); the whip to the USB camera; the 327 of 350 counter; the hobby-project stamps
tc = w(7, "catch")
H(tc - 0.55, "whoosh_long", g("whoosh_long", -3), rate=0.9)  # the camera pulls back to the room
H(tc - 0.4, "power_down", g("power_down", -3))
H(tc + 0.02, "impact_large", g("impact_large", 1))
H(tc + 0.02, "sub_drop", g("sub_drop", 0), take=2)
H(tc + 0.03, "heavy_stamp", g("heavy_stamp", -1), take=1)
H(tc + 0.03, "thunk_stamp", g("thunk_stamp", -4), take=3)  # a mid knock over the low hit
H(tc + 1.0, "whoosh_soft", g("whoosh_soft", -8), rate=1.2)  # the title slides to the corner
t_mini = w(6, "light") - 0.05  # the channel's small subscribe reminder, in the quiet corner at 60 % of the runtime (its clicks sit under the speech, soft)
for dt, n, d in SUB:
    H(t_mini + dt, n, d + (3 if dt > 1.0 else 0), **({"take": 1, "rate": A6} if n == "ui_blip" else {"length": 0.35, "fade": 0.12} if n == "confirm_chime" else {}))
for k, tt in enumerate([w(7, "ceiling") - 0.05, w(7, "raspberry") - 0.05, w(7, "pc") - 0.05]):
    pop(tt, -1, 1.0 + 0.08 * k, [A6, C7, E7][k])  # the numbered row
    H(tt + 0.12, "ui_toggle_on", g("ui_toggle_on", -2), take=1 + k % 2)
    H(tt + 0.12, "ui_blip", g("ui_blip", -9), take=1, rate=[A6, C7, E7][k] * 0.5)  # ... and the ring on the thing itself
tcm = w(7, "camera")
H(tcm + 0.38, "whoosh_fast", g("whoosh_fast", -2), rate=0.85, pan=0.3)  # the whip to the USB camera (61.3 - 61.9 s, it lands on "optional")
H(tcm + 0.68, "lens_clink", g("lens_clink", -1), take=1)
pop(tcm + 0.6, -2, 1.0, A6)  # USB CAMERA: OPTIONAL
H(tcm + 0.8, "focus_whirr", g("focus_whirr", -3), rate=0.95)
H(w(7, "perfect") + 0.05, "ui_error", g("ui_error", -9), rate=1.0)
tte = w(7, "test")
H(tte - 0.4, "whoosh_long", g("whoosh_long", -3), rate=1.1, pan=-0.2)  # down onto the board (63.1 - 64.6 s)
H(tte - 0.05, "ui_swipe", g("ui_swipe", 1))
pop(tte + 0.3, -3)
tcr = w(7, "counter")  # the counter starts on "counter" (65.24) and lands on "327" (66.55): a 1.3 s roll
H(tcr, "count_roll", g("count_roll", -3), rate=0.95)  # the counter rolls 0 -> 327 and lands on "327" (65.24 - 66.5 s)
S.ticks(w(7, "correctly") + 0.55, w(7, "correctly") + 0.9, 6, "ticker_tick", g("ticker_tick", 1), 1.0, 0.8, shape=lambda u: u)  # the last ticks, as before (66.28 - 66.63 s)
H(tcr + 0.05, "data_stream", g("data_stream", -5), rate=0.95)  # the bar fills (65.3 - 67.9 s)
t350 = w(7, "350")
pop(t350 - 0.07, -2, 1.0)
H(t350 - 0.03, "thunk_stamp", g("thunk_stamp", -4), take=3)
pop(t350 + 0.5, -3, 1.0, A6)  # = 93.4 % (OUR ARITHMETIC)
tau = w(7, "author")
H(tau - 0.6, "whoosh_long", g("whoosh_long", -4), rate=0.9)  # back to the room
H(tau - 0.1, "paper_slap", g("paper_slap", -1), rate=0.9)
H(tau - 0.08, "ui_swipe", g("ui_swipe", 0), rate=0.9)
th = w(7, "hobby")
H(th - 0.02, "heavy_stamp", g("heavy_stamp", -2), take=2)  # HOBBY PROJECT
H(th, "thunk_stamp", g("thunk_stamp", 1), take=3)
H(th + 0.03, "impact_medium", g("impact_medium", -3))
tbg = w(7, "bugs")
H(tbg, "thunk_stamp", g("thunk_stamp", 2), take=3, rate=1.1)  # BUGS, on the downbeat of bar 38 (71.91): keyed on the word (71.90), the stamp, the music's kick (71.913) and the picture now land within 15 ms
H(tbg + 0.01, "impact_medium", g("impact_medium", -1))

# ---- 8 try it: the terminal card, the two typed commands, the camera glides to the monitor, the dashboard opens on it, a callout and the first-start chip
tdw = w(8, "download")
H(tdw - 0.07, "ui_swipe", g("ui_swipe", 0))
pop(tdw - 0.05, -2, 1.0, A6)  # DOWNLOAD A RELEASE
trn = w(8, "run")
pop(trn, -2, 1.1, C7)  # RUN ITS START SCRIPT
typing("key_click", trn, trn + 0.5, g("key_click", 1), step=0.05)
H(trn + 0.52, "key_enter", g("key_enter", 1))
tsc = w(8, "script")
H(tsc, "mouse_click", g("mouse_click", 0))  # WINDOWS: DOUBLE-CLICK start.bat
H(tsc + 0.17, "mouse_click", g("mouse_click", 0))
pop(tsc, -2, 1.0, E7)
topen = w(8, "opens")
H(topen - 0.9, "whoosh_long", g("whoosh_long", -5), rate=0.9, pan=-0.4)  # the camera glides to the monitor (it arrives at 76.1 s)
H(topen - 0.05, "power_up", g("power_up", -6), pan=-0.5)  # the dashboard comes up on the monitor
H(topen + 0.1, "data_stream", g("data_stream", -6), pan=-0.4)
pop(w(8, "dashboard") - 0.05, -2, 1.0, E7, pan=-0.3)  # DASHBOARD OPENS
pop(w(8, "first") - 0.05, -4, 1.2, pan=-0.3)  # FIRST START ~2-5 MIN

# ---- 9 sign-off: the final drop (bar 42, 79.66), the lockup, three chips, the address, the subscribe graphic, the lamp goes out
H(79.64, "rise_mid", g("rise_mid", -2), mode="end")
H(79.66, "impact_large", g("impact_large", -1))
H(79.66, "sub_drop", g("sub_drop", -1), take=1)
H(79.66, "thunk_stamp", g("thunk_stamp", -4), take=3)  # a mid knock over the low final drop
tt9 = w(9, "tabletop")
H(tt9 - 0.95, "whoosh_long", g("whoosh_long", -3))  # the pull-back from the monitor (78.2 - 79.7 s)
H(tt9 + 0.02, "thunk_stamp", g("thunk_stamp", -2), take=3)
tb9 = w(9, "beamer")
H(tb9 + 0.02, "impact_small", g("impact_small", 0), rate=0.963)
H(tb9 + 0.02, "thunk_stamp", g("thunk_stamp", -5), take=3, rate=1.2)
for tt, r in [(w(9, "free"), A6), (w(9, "open"), C7), (w(9, "source") + 0.3, E7)]:
    pop(tt - 0.05, -1, 1.0, r)
H(w(9, "source") + 0.5, "ui_swipe", g("ui_swipe", -3), rate=1.1)
t_sub = w(9, "subscribe")
for dt, n, d in SUB:
    H(t_sub + dt, n, d, **({"take": 1, "rate": A6} if n == "ui_blip" else {}))
H(DUR - 1.8, "power_down", g("power_down", 0))  # the lamp goes out (the scene dims it from 86.1 s)
H(DUR - 1.7, "sub_drop", g("sub_drop", -8), take=2)

# ---- RESOUND 21 Dec 2026 (the owner's order: fewer, better effects; RUNBOOK section 18). Everything above is the original sheet (out/resound/dense/sfx_cues.dense.py); only these cues stay.
# analysis/sfx_sparse.py alone also keeps 30 hits, but 26 of them are transitions (it ranks every transition above an impact and cannot see meaning): the key number 24, the v2.3 card, the HOBBY PROJECT and BUGS
# stamps, the dashboard and the subscribe chime did not make it (out/resound/profile_asis.json). One hit per beat that matters: the camera whips, the slams, the stamps; the music carries the rest.
SIGNATURE = "impact_large"              # the slam on the title drop, THE CATCH and the final drop
_keep = [(0.3, "whoosh_soft"),          # the hook: a swell into the first word, over the ignition crackle
         (2.4, "whoosh_long"),          # the camera climbs to the lens
         (4.4, "whoosh_fast"),          # ... and back down onto the table
         (8.04, "impact_large"),        # the title drop on the downbeat
         (15.6, "whoosh_fast"),         # the camera flies to the USB camera
         (17.87, "whoosh_fast"),        # ... and drops onto the table: AUTO CALIBRATION
         (18.96, "impact_small"),       # the outlines snap onto the printed rooms: LOCKED ON
         (20.94, "impact_medium"),      # the key number: 24 piece types
         (24.68, "whoosh_fast"),        # the camera pulls far back: PC, Pi, projector
         (32.34, "whoosh_long"),        # the camera climbs to the lens: the DLP chip
         (37.12, "downlifter_short"),   # the room goes dark, only the effects glow
         (39.72, "paper_slide"),        # the photo of the board
         (44.82, "impact_medium"),      # the v2.3 card
         (54.93, "whoosh_long"),        # the camera pulls back to the room ...
         (55.5, "impact_large"),        # ... THE CATCH
         (61.59, "whoosh_fast"),        # the whip to the USB camera
         (63.72, "whoosh_long"),        # down onto the board for the counter
         (70.82, "heavy_stamp"),        # HOBBY PROJECT
         (71.9, "thunk_stamp"),         # BUGS
         (75.5, "whoosh_long"),         # the camera glides to the monitor
         (76.35, "power_up"),           # the dashboard opens
         (78.95, "whoosh_long"),        # the pull-back from the monitor
         (79.66, "impact_large"),       # the final drop
         (84.07, "confirm_chime"),      # subscribed: the end-card sound
         (DUR - 1.8, "power_down"),     # the lamp goes out
         (0.0, "spark_sizzle"), (4.3, "spark_sizzle"), (5.7, "spark_sizzle"),         # the projected fire: the ignition and the token's move
         (26.92, "data_stream"), (28.42, "data_stream"), (47.7, "rumble"),            # the stream from the PC to the Pi, the fog of war
         (49.97, "bubble_stream"), (65.24, "count_roll")]                             # the water brush, the 327 counter
if globals().get("CUES") is not None and not globals().get("DENSE"):
    CUES[:] = [c for c in CUES if c["mode"] == "bed" or any(c["name"] == n and abs(c["t"] - t) < 0.02 for t, n in _keep)]
