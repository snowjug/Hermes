# The sound cue sheet of the DeskDive video (v3.2), run by analysis/sfx_mix.py (cue, bed, typing, LY, DUR, EP, MODE in scope). Every effect sits on
# something scenes/main.ts, panes.ts and panes2.ts show, with the same word anchors and camera times (dep = the camera leaves a pane one beat before
# its line, arr = it lands one beat after; the glass of the pane it leaves is crossed about 0.17 s after the line starts): the sonar ping at frame 0,
# the demo drawing itself, the "17" rolling up and landing, the fall through the glass, the logo, the voice request and typing, the shutter scans of the
# capture, plugs and the "any model" slam, the gate (freeze, a tick per second of the real countdown, MODEL / MCP bounced, the human press), three fast
# clicks, Escape twice and the STOP ACK stamp, the long dive to the model (riser, ticking stopwatch, the boom on "seconds", the real-time replay,
# the pauses), "Fast hands, slow brain.", the sealed machine and the streams, the terminal, the surfacing and the subscribe card.
# v3.2 (sound critic r1b): every riser ENDS on its hit (mode "end": the cue time is the riser's last sample), a hull_knock body layer under the sub-only
# hits (so they exist on a phone), tonal pings/bells set to D phrygian by rate and take, the clutter on key words trimmed, dives and titles varied,
# pans on the movement sounds, the ending resolves on a D6 bell on the last bar line.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
g = lambda n, d=0.0: _cat[n]["gain_db"] + d
t = S.t
H = S.hit
Q = ["This cursor", "It's called", "Layer one", "Layer two", "Layer three", "Layer four", "Now the catch", "With local", "Try it", "That's DeskDive"]
L = [t(q) for q in Q]
BP = 60.0 / 76.0
W = lambda i, w, n=0, end=False: t(Q[i], w, n, end)
LAST_BAR = 0.3 + 29 * 4 * BP                  # the last bar line of the music (91.879): the button chord and the final bell
PING = [0.97, 1.09, 1.22, 0.865, 0.82, 1.295]   # sonar_ping rates on F6 G6 A6 Eb6 D6 Bb6 (D phrygian)

# the camera times of scenes/main.ts
DEP = [W(0, "so") - 0.1, L[2] - BP, L[3] - BP, L[4] - BP, L[5] - BP, L[6] + 0.05, L[7] - BP, L[8] - BP, L[9] - BP]
ARR = [0.0, L[1] - 0.65, L[2] + BP, L[3] + BP, L[4] + BP, L[5] + BP, W(6, "seconds"), L[7] + BP, L[8] + BP]

# ---- under everything: the water
bed("room_tone", 0.0, DUR, g("room_tone", 3))
bed("rumble", 0.0, 4.2, g("rumble", -9), fin=0.3, fout=1.2)

# ---- 0 hook: the demo draws by itself, the file card with the 17 rolls in, the camera falls through the glass
H(0.04, "sonar_ping", g("sonar_ping", 2), rate=0.97, take=1)
H(0.06, "sub_drop", g("sub_drop", -1))
S.ticks(0.0, 0.5, 6, "ui_click", g("ui_click", 0), 0.9, 1.2)                # the heading is lettered by hand (already underway at frame 0)
S.ticks(0.7, 4.4, 18, "ui_click", g("ui_click", 0), 0.85, 1.2)              # boxes and arrows
for q, nm in ((0.45, 0), (0.70, 1), (0.93, 2)):
    tb = -0.45 + 4.95 * q
    H(tb + 0.02, "mouse_click", g("mouse_click", 1), rate=1.0 + 0.06 * nm)
    H(tb + 0.04, "sonar_ping", g("sonar_ping", -5), rate=PING[nm + 1], pan=-0.3 + 0.3 * nm, take=1)
H(W(0, "app") - 0.25, "whoosh_soft", g("whoosh_soft", 0), rate=0.95, pan=0.3)
H(W(0, "free") - 0.05, "ui_pop", g("ui_pop", 2), rate=1.0)
H(W(0, "free") + 0.5, "ui_pop", g("ui_pop", 2), rate=0.9)
t17 = W(0, "17")
bed("count_roll", t17 - 0.55, t17 + 0.26, g("count_roll", 2), fin=0.03, fout=0.06)
H(t17 + 0.22, "impact_large", g("impact_large", 0.5))
H(t17 + 0.22, "sub_drop", g("sub_drop", 2))
H(t17 + 0.22, "hull_knock", g("hull_knock", 3))                             # the number lands with a body, not only a sub
H(t17 + 0.24, "sonar_return", g("sonar_return", 0))
S.ticks(t17 + 0.4, t17 + 0.9, 3, "ui_tick", g("ui_tick", 2), 1.0, 1.2)
bed("descent_whoosh", DEP[0] - 0.15, DEP[0] + 2.4, g("descent_whoosh", 0), fin=0.05, fout=0.4)
tc0 = DEP[0] + 0.63 * (ARR[1] - DEP[0])
H(tc0 - 0.45, "rise_short", g("rise_short", 5))                              # ends 6.51, on the music drop and the "AI?" knock
H(tc0, "whoosh_sub", g("whoosh_sub", 1))
H(tc0, "sonar_ping", g("sonar_ping", -3), rate=0.865, take=1)
tai = W(0, "ai") - 0.08
H(tai, "deep_ping", g("deep_ping", 1), take=2, rate=1.016)
H(tai + 0.04, "hull_knock", g("hull_knock", 0))
# the logo lands on "DeskDive", parks above the screen
tl = W(1, "deskdive") - 0.12
H(tl - 0.03, "rise_mid", g("rise_mid", -1))
H(tl, "impact_medium", g("impact_medium", 1))
H(tl + 0.03, "glass_chime_mid", g("glass_chime_mid", -1), take=1)
H(tl + 0.05, "sonar_return", g("sonar_return", 0), rate=1.1)
H(tl + 1.6, "ui_swipe", g("ui_swipe", 1))
H(tl + 1.12, "refraction_swoosh", g("refraction_swoosh", -9))                  # v3.5 (r3 motion N15): the light sweep across the hook logo's wordmark, 9.45-10.1 s (very soft: 'You ask' follows)

# ---- 1 the request, the model decides, the click
H(W(1, "voice") - 0.3, "whoosh_soft", g("whoosh_soft", -1), rate=1.15)
bed("data_stream", W(1, "voice") - 0.2, W(1, "text") - 0.02, g("data_stream", 1), fin=0.1, fout=0.1)
typing("key_click", W(1, "text") + 0.02, W(1, "text") + 0.82, g("key_click", -3), step=0.058)
H(W(1, "model") - 0.2, "ui_swipe", g("ui_swipe", 0), rate=1.1, pan=0.4)
H(W(1, "model") + 0.28, "ui_toggle_on", g("ui_toggle_on", 4), rate=0.95, pan=0.4)
H(W(1, "decides") + 0.02, "radar_blip", g("radar_blip", 1))
H(W(1, "decides") + 0.4, "ui_bubble", g("ui_bubble", 0))
H(W(1, "click"), "mouse_click", g("mouse_click", 2))
H(W(1, "click") + 0.02, "ui_confirm", g("ui_confirm", 0))
# v3.4 (N4): the plug is alive from "plug" on (rings run along the wire, the chip bobs, three dots come back): a very soft stream under the words
bed("data_stream", W(1, "model") + 0.4, W(1, "decides") + 0.75, g("data_stream", -7), pan=0.35, fin=0.2, fout=0.3)


# ---- the dives: a rise into the glass that ends on the whoosh, and a ping as the camera crosses the pane it leaves (each dive a little different)
def dive(line, k):
    c = L[line] + 0.17
    p = 0.4 if k % 2 else -0.4
    H(c - 0.03, "rise_short", g("rise_short", 3), pan=-p / 2)
    H(c, "whoosh_long", g("whoosh_long", -1), rate=0.95 + 0.04 * (k % 3), pan=p)
    H(c - 0.05, "sonar_ping", g("sonar_ping", -3), rate=PING[k % 6], pan=-p * 0.75, take=1)
    H(c, "impact_small", g("impact_small", -4), rate=0.85 + 0.03 * k)
    H(L[line] - BP * 0.95, "air_escape", g("air_escape", -4), pan=p)


for k, i in enumerate((2, 3, 4, 5, 7, 8)):
    dive(i, k)

# the open loop in the silent beat before the first dive: FOUR LAYERS. / ONE CATCH. (slamLayers in main.ts: t0 = dep[1] - 0.1)
tfl = DEP[1] - 0.1
H(tfl + 0.02, "impact_medium", g("impact_medium", 0))
H(tfl + 0.02, "whoosh_fast", g("whoosh_fast", 0))
H(tfl + 0.34, "impact_medium", g("impact_medium", 1), rate=0.85)
H(tfl + 0.34, "sub_drop", g("sub_drop", 1))


# ---- layer titles: the kicker types on, the name rises letter by letter (arr - 0.5, as titles() does)
def title(a0, k):
    S.ticks(a0, a0 + 0.45, 5 if k % 2 else 6, "ui_tick", g("ui_tick", -5), 1.0 + 0.05 * k, 1.5 - 0.04 * k)
    H(a0 + 0.12, "ui_swipe", g("ui_swipe", -2), rate=1.1 + 0.05 * k, pan=0.4 if k % 2 else -0.4)


for k, i in enumerate((2, 3, 4, 5)):
    title(ARR[i] - 0.5, k)
title(DEP[5] + 0.35, 4)
title(ARR[7] - 0.5, 5)
title(ARR[8] - 0.5, 6)

# ---- 2 capture: scans and shutters, the counter rolls to 5.74, one third of a frame, "remember that number"
t0 = W(2, "capture") + 0.15
k = 0
while t0 + k * 1.15 + 0.4 < W(2, "milliseconds") + 1.2:
    H(t0 + k * 1.15 + 0.4, "camera_shutter", g("camera_shutter", 0 if k else 2), rate=1.0 + 0.03 * (k % 3))
    k += 1
tk, tm = W(2, "takes"), W(2, "milliseconds")
bed("count_roll", tk, tm + 0.05, g("count_roll", 1), fin=0.05, fout=0.15)
H(tm + 0.08, "success_ding", g("success_ding", -2))
H(tm + 0.08, "impact_small", g("impact_small", 0), rate=1.05)
S.ticks(W(2, "under") - 0.05, W(2, "under") + 0.85, 8, "ui_tick", g("ui_tick", 1), 0.9, 1.4)
H(tm + 0.1, "ui_blip", g("ui_blip", -3), rate=1.2)
H(W(2, "remember"), "deep_ping", g("deep_ping", 0), rate=1.1)
H(W(2, "number"), "ui_ping", g("ui_ping", -3), rate=1.25)

# ---- 3 brain: the socket, three models and three agents plug in, "any model", MCP, "so they can click too"
H(W(3, "brain") - 0.25, "power_up", g("power_up", -3))
PAN3 = [-0.5, -0.4, -0.3, 0.3, 0.4, 0.5]          # the models plug in on the left of the socket, the agents on the right
for j, (w, off) in enumerate((("deepseek", 0.45), ("ollama", 0.45), ("openaicompatible", 0.3), ("claude", 0.45), ("codex", 0.45), ("cursor", 0.45))):
    tw = W(3, w) + off
    H(tw, "ui_toggle_on", g("ui_toggle_on", 4), rate=0.9 + 0.07 * j, pan=PAN3[j])
    H(tw + 0.02, "ui_blip", g("ui_blip", -3), rate=1.0 + 0.08 * j, pan=PAN3[j])
ts = W(3, "any", 0) - 0.05
H(ts - 0.03, "rise_short", g("rise_short", 5))
H(ts, "impact_large", g("impact_large", 1))
H(ts, "hull_knock", g("hull_knock", 3))
H(ts, "whoosh_fast", g("whoosh_fast", 2))
H(ts + 0.02, "glitch_burst", g("glitch_burst", -5))
H(W(3, "mcp") + 0.05, "ui_confirm", g("ui_confirm", 0), rate=1.2, pan=0.4)
for j in range(3):
    tt = W(3, "they") + j * 0.24
    H(tt, "mouse_click", g("mouse_click", 2), rate=1.0 + 0.06 * j, pan=0.3)
    H(tt + 0.02, "ui_tick", g("ui_tick", 2), pan=0.3)

# ---- 4 gate: the pill freezes, the real countdown ticks, MODEL and MCP bounce off, a human presses Confirm
tf = W(4, "destructive")
tp = W(4, "skip") + 0.12
H(W(4, "flags") - 0.2, "whoosh_soft", g("whoosh_soft", -3), rate=1.2)
H(tf, "hull_knock", g("hull_knock", 2))
H(tf + 0.02, "ui_pop", g("ui_pop", 3), rate=0.85)
H(tf + 0.04, "sub_drop", g("sub_drop", 0))
bed("pressure_creak", tf + 0.2, min(tp, tf + 4.5), g("pressure_creak", -4), fin=0.3, fout=0.6)
k = 1
while tf + k < tp - 0.3:
    H(tf + k, "stopwatch_click", g("stopwatch_click", 1.5 if k % 2 else 0.5), rate=1.0 - 0.02 * k)
    k += 1
for word, p in (("model", -0.4), ("mcp", 0.4)):
    tt = W(4, word) + 0.27
    H(tt, "ui_error", g("ui_error", 2), rate=0.9, pan=p)
    H(tt + 0.02, "thump", g("thump", 2), pan=p)
    H(tt + 0.02, "hull_knock", g("hull_knock", 0), rate=1.1, pan=p)
H(tp - 0.03, "rise_short", g("rise_short", 4))
H(tp, "mouse_click", g("mouse_click", 1))
H(tp + 0.02, "ui_confirm", g("ui_confirm", -1))
H(tp + 0.04, "heavy_stamp", g("heavy_stamp", -1))
H(tp + 0.1, "confirm_chime", g("confirm_chime", -10), take=2)                # G6, in key (r3 K1: -6 -> -10 under 'it.')

# ---- 5 hands: three fast clicks, 10-15 ms, Escape twice, the pill says Stopped, STOP ACK
c1 = W(5, "clicks") + 0.2
for j in range(3):
    H(c1 + j * 0.3, "mouse_click", g("mouse_click", 2), rate=1.0 + 0.05 * j)
    H(c1 + j * 0.3 + 0.01, "ui_tick", g("ui_tick", 3))
H(W(5, "ten") - 0.25, "ui_pop", g("ui_pop", 2), rate=0.9)
c2 = W(5, "milliseconds") - 0.2
for j in range(9):                                                            # the agent keeps hopping Build > Test > Ship until Escape stops it (panes2.ts paneHands)
    gh = 0 if j != 6 else -7                                                  # the hop under "Escape" is a ghost
    H(c2 + j * 0.3, "mouse_click", g("mouse_click", gh), rate=1.0 + 0.05 * (j % 3), pan=-0.3)
    H(c2 + j * 0.3 + 0.01, "ui_tick", g("ui_tick", gh), pan=-0.3)
te = W(5, "escape")
H(te, "key_mech", g("key_mech", 10), pan=-0.2)
H(te + 0.43, "key_mech", g("key_mech", 10), rate=0.92, pan=0.2)
H(W(5, "stops"), "power_down", g("power_down", -1))
ta = W(5, "eleven") - 0.35
H(ta - 0.03, "rise_short", g("rise_short", 5))
H(ta, "heavy_stamp", g("heavy_stamp", 2))
H(ta, "impact_medium", g("impact_medium", 1))
H(ta + 0.02, "sub_drop", g("sub_drop", 1))
H(ta + 0.5, "downlifter_short", g("downlifter_short", 0))
# the small mid-video subscribe reminder (bottom right, scenes/main.ts midSub): it enters once the STOP ACK has landed, in the pause before "Now the catch";
# the first click falls in the pause, the second under "Now" and the dive's sub_drop (soft: no chime over the pivot)
tm = W(5, "eleven") + 0.17
for dt, name, db in [(0.02, "whoosh_soft", -27), (0.9, "mouse_click", -23), (0.92, "ui_blip", -28), (1.45, "mouse_click", -27)]:
    H(tm + dt, name, db)

# ---- 6 the catch: the long dive (depth = time), the stopwatch, the boom on "seconds", the real-time replay, the pauses, "Fast hands, slow brain."
d0, d1 = DEP[5], ARR[6]
H(L[6] + 0.1, "sub_drop", g("sub_drop", 2))
H(L[6] + 0.1, "heartbeat", g("heartbeat", -1))
H(L[6] + 0.1, "hull_knock", g("hull_knock", 5), rate=1.15)                    # the catch opens with a body, not only a sub
H(L[6] + 0.1, "impact_medium", g("impact_medium", -2), rate=0.9)
bed("descent_whoosh", d0, d0 + 2.6, g("descent_whoosh", 1), fin=0.05, fout=0.5)
bed("rumble", d0 + 0.5, d1 + 0.4, g("rumble", -2), fin=0.6, fout=0.9)
H(d1 - 0.03, "rise_long", g("rise_long", 5))                                # the 3 s riser now ends on the boom
H(d1 - 0.03, "rise_noise", g("rise_noise", -1))
S.ticks(d0 + 1.0, d1 - 0.2, 52, "ticker_tick", g("ticker_tick", -2), 0.9, 1.8)
n = int((d0 + 0.4) * 0.7)
while (n + 1) / 0.7 < d1 - 0.3:
    n += 1
    H(n / 0.7, "sonar_ping", g("sonar_ping", -3), rate=[0.82, 0.865, 0.97, 0.865][n % 4], pan=0.3 if n % 2 else -0.3, take=1)
kl = W(6, "local")
for j in range(3):
    H(kl - 0.1 + 0.15 * j + 0.12, "ui_blip", g("ui_blip", -4), rate=1.0 + 0.15 * j)       # the three recall chips (5.74 / 10-15 / 10.74)
H(d1, "boom_hit", g("boom_hit", -1))
H(d1, "impact_large", g("impact_large", -3))
H(d1, "hull_knock", g("hull_knock", 3), rate=0.85)
H(d1 + 0.02, "deep_ping", g("deep_ping", 0), rate=0.765)
bed("count_roll", d1 + 0.4, d1 + 0.4 + 1.36, g("count_roll", 1), fin=0.05, fout=0.1)
H(d1 + 0.4 + 1.36, "ui_error", g("ui_error", 1), rate=0.8)
H(d1 + 0.4 + 1.36 + 0.12, "ui_ping", g("ui_ping", -3), rate=0.9)             # ABOUT 237x THE CAPTURE TIME
tm6 = W(6, "multistep") - 0.1
for j in range(3):
    H(tm6 + 0.4 + j * 0.35, "ui_blip", g("ui_blip", -2), rate=0.8 + 0.1 * j)
for j in range(2):
    H(W(6, "pause") + j * 0.38, "stopwatch_tick", g("stopwatch_tick", 4))
tfa = W(6, "fast") - 0.05
H(tfa - 0.03, "reverse_suck", g("reverse_suck", 5))
H(tfa, "impact_medium", g("impact_medium", 1))
H(tfa, "whoosh_fast", g("whoosh_fast", 1))
tsl = W(6, "slow") - 0.04
H(tsl, "heavy_stamp", g("heavy_stamp", 1))
H(tsl, "boom_hit", g("boom_hit", -4))
H(tsl + 0.02, "sub_drop", g("sub_drop", 0))

# ---- 7 what leaves your PC: the sealed machine, NOTHING LEAVES, screenshots go out, billed per use, the microphone streams
tl7 = W(7, "local") - 0.1
for j in range(3):
    H(tl7 + j * 0.28 + 0.15, "ui_pop", g("ui_pop", -1), rate=0.95 + 0.1 * j)
H(W(7, "nothing") + 0.05, "ui_toggle_on", g("ui_toggle_on", 5), rate=0.8)
H(W(7, "nothing") + 0.08, "block_thud", g("block_thud", 1))
H(W(7, "nothing") + 0.08, "hull_knock", g("hull_knock", 5), rate=1.15)
H(W(7, "cloud") - 0.05, "ui_pop", g("ui_pop", 2), rate=0.85)
ts7 = W(7, "screenshots")
bed("data_stream", ts7, ts7 + 2.4, g("data_stream", 0), fin=0.1, fout=0.3)
H(W(7, "bill") - 0.05, "stopwatch_click", g("stopwatch_click", -1), rate=0.9)
H(W(7, "bill") - 0.03, "ui_ping", g("ui_ping", -5), rate=0.8)
H(W(7, "gemini") - 0.05, "ui_pop", g("ui_pop", 2))
bed("data_stream", W(7, "gemini") + 0.1, W(7, "microphone", end=True) + 0.4, g("data_stream", 1), fin=0.1, fout=0.4)
tk7 = W(7, "nothing") - 0.05                                                              # packets bounce off the wall: a soft tick on every bounce
for j in range(3):
    n = 0
    while tk7 + (n + 0.5 - j / 3.0) / 0.55 < W(7, "bill"):
        if n >= 0 and tk7 + (n + 0.5 - j / 3.0) / 0.55 > tk7:
            H(tk7 + (n + 0.5 - j / 3.0) / 0.55, "ui_tick", g("ui_tick", -5), rate=0.8 + 0.07 * j, pan=-0.25 + 0.25 * j)
        n += 1

# ---- 8 try it: the terminal, doctor, bench (the two platform caveats pop in before the first command)
H(W(8, "install") - 0.1, "ui_error", g("ui_error", 1), rate=1.1)
H(W(8, "install") + 0.06, "ui_error", g("ui_error", 1), rate=0.95)
ta8 = W(8, "install") - 0.15
typing("key_click", ta8, W(8, "command", end=True) - 0.05, g("key_click", 2), step=0.05)
H(W(8, "command", end=True) + 0.05, "key_enter", g("key_enter", 0))
tb8 = W(8, "deskdive", 0) - 0.05
typing("key_click", tb8, W(8, "doctor", end=True) - 0.02, g("key_click", 2), step=0.07, start=50)
H(W(8, "doctor", end=True) + 0.05, "key_enter", g("key_enter", 0), rate=0.95)
tc8 = W(8, "deskdive", 1) - 0.05
typing("key_click", tc8, W(8, "bench", end=True), g("key_click", 2), step=0.07, start=90)
H(W(8, "bench", end=True) + 0.05, "key_enter", g("key_enter", 0), rate=0.9)
H(W(8, "doctor") + 0.4, "ui_confirm", g("ui_confirm", 1))
H(W(8, "bench") + 0.3, "ui_confirm", g("ui_confirm", 1), rate=1.1)

# ---- 9 sign-off: the stack fades, the camera rises into the light, the logo, "you bring the brain", the subscribe card, the last bar line
H(L[9] - BP, "whoosh_long", g("whoosh_long", 0), rate=0.9)
H(L[9] + 0.52, "rise_mid", g("rise_mid", 1))                                 # ends on the glass chime of the logo
bed("bubble_stream", L[9] - 0.3, L[9] + 3.0, g("bubble_stream", -4), fin=0.4, fout=1.2)
H(L[9] + 0.55, "glass_chime_mid", g("glass_chime_mid", -2), take=3)           # C6, resolves up to the final D6 bell
H(L[9] + 0.6, "sonar_return", g("sonar_return", -1))
tb9 = W(9, "brain") - 0.1
H(tb9 - 0.08, "refraction_swoosh", g("refraction_swoosh", -5))                # v3.4 (N8): the light sweep across the wordmark on "bring" (main.ts logoSweep), its peak just before the tagline pops
H(tb9, "impact_small", g("impact_small", -2))
H(tb9 + 0.02, "confirm_chime", g("confirm_chime", -7), take=2)                # r3 K1: the tagline pair was -2 / -4 dB too loud under 'the'
H(L[9] + 1.0, "downlifter_long", g("downlifter_long", -2))
tsub = W(9, "subscribe") - 0.1
for dt, name, db in [(0.02, "whoosh_soft", -24), (0.9, "mouse_click", -22), (0.92, "ui_blip", -26), (1.45, "mouse_click", -23), (1.47, "confirm_chime", -25)]:
    H(tsub + dt, name, db, **({"take": 2} if name == "confirm_chime" else {}))
H(LAST_BAR, "glass_chime_mid", g("glass_chime_mid", 6), take=1)               # D6 on the button chord: the ending resolves
H(LAST_BAR + 0.03, "glass_chime_mid", g("glass_chime_mid", 3), take=1, rate=0.5)    # D5
H(LAST_BAR + 0.06, "glass_chime_mid", g("glass_chime_mid", 0), take=1, rate=0.75)   # A5: an open fifth under the bell
