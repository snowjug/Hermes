# The sound cue sheet of the Cloud Lab video (voxel diorama), run by analysis/sfx_mix.py (cue, bed, typing, LY, DUR, EP, MODE in scope). Every effect sits on
# something scenes/main.ts shows, with the same word anchors: the counter rolling to 2,867,200 (a click at each million), the two pixel scans on "photo" and
# "almost", the picture pixelating and dissolving into blocks, the voxel cloud growing, the monitor booting, the title letters, the eight models popping in, the
# seven suns, the seed dice, "keep the seed" (the picture panel), the lights (one arpeggio note per rig, the music drops on the first one, lightning on the
# storm, a star on the moon), the counter coming back on "three million numbers" and the picture flickering through on "become that", the five stage tabs, the
# 225 ellipsoids, the erosion front, the density view, the sun's rays, the 144 rays arriving on the monitor's pixels, the finish steps, the picture growing out
# of the monitor, the sliders, the strike through "fluid solver", the catch cards, the live-demo and code chips, the terminal on the monitor, the "no build
# step" stamp, the subscribe card and the closing picture.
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
# RE-SOUND (RUNBOOK section 18, 21 Dec 2026). X is H for the cues that mark no change the viewer must notice: SFX_PROFILE=dense still plays them as before, the sparse mix leaves them out.
# The profile ranks every boot / zap / glitch sound as an impact (category power / zap / glitch), above the riser into the drop, and it keeps only every other of the seven light whooshes
# (transitions closer than 1.5 s are one scene change): so the boot / zap / glitch cues (power_up x6, laser_zap x4, glitch_burst) and the seven light whooshes are left out and the riser into the first drop stays.
X = S.hit if globals().get("DENSE") else (lambda *a, **k: None)
SIGNATURE = "whoosh_soft"   # the piece's punctuation is the soft whoosh: one at every scene change (hook pull-back, eight kinds, keep the seed, stage tabs, ray march, demo, outro, end)
Q = ["This cloud", "Eight kinds", "Keep the seed", "So how do three", "One, scaffold", "Two, erosion", "Three, light", "Four, the ray", "Five, the finish",
     "It moves", "Now the catch", "Open the live", "That's Cloud Lab"]
L = [t(q) for q in Q]
W = lambda i, w, n=0, end=False: t(Q[i], w, n, end)
BP = 60.0 / 132.0
DROP = json.loads((Path(EP) / "audio" / "music_meta.json").read_text(encoding="utf-8"))["drop_at"]
DROP2 = next(s["start"] for s in json.loads((Path(EP) / "audio" / "music_meta.json").read_text(encoding="utf-8"))["sections"] if s["name"] == "drop2")

# ---- 0 hook: the counter rolls up (a click per million), two pixel scans, the picture pixelates and dissolves into blocks, the voxel cloud grows, the monitor boots, the title
X(0.03, "power_up", g("power_up", -2))
tm = W(0, "million") + 0.1 - 0.08
bed("count_roll", 0.08, W(0, "million") + 0.1, g("count_roll", -2), fin=0.04, fout=0.08)      # r7 T5: -2 (was +1): the bed masked "a" (1.02)
for p in (0.4176, 0.611):
    H(0.08 + p * tm, "ui_pop", g("ui_pop", 2), rate=1.0 + p * 0.4)
H(W(0, "million") + 0.11, "impact_small", g("impact_small", -2))
H(W(0, "million") + 0.13, "coin_pickup", g("coin_pickup", 1.5))
for w in ("photo", "almost"):
    H(W(0, w) + 0.3, "whoosh_soft", g("whoosh_soft", -3), rate=1.15 if w == "photo" else 0.95)
    H(W(0, w) + 0.3, "ui_blip", g("ui_blip", -4), rate=1.3 if w == "photo" else 1.0)
nm = W(0, "numbers")
for dt, rate in ((0.0, 1.0), (0.1, 1.12), (0.22, 1.26), (0.36, 1.45), (0.5, 1.6)):
    H(nm + dt, "ui_blip", g("ui_blip", -10), rate=rate)      # r6 S8 / r7 T5: the hook's key word "numbers" stays clear (was -2, then -6)
H(nm + 0.55, "block_break", g("block_break", 0))
bed("falling_pieces", nm + 0.6, nm + 1.8, g("falling_pieces", -2), fin=0.05, fout=0.5)
H(nm + 0.3, "voxel_stack", g("voxel_stack", 0))
H(nm + 0.8, "voxel_stack", g("voxel_stack", 0), rate=1.1)
H(nm + 1.4, "block_thud", g("block_thud", -2))
H(nm + 1.85, "whoosh_soft", g("whoosh_soft", 0), rate=0.9)
X(W(0, "free") - 0.3, "power_up", g("power_up", -3), rate=1.25)
H(W(0, "free") + 0.6, "ui_blip", g("ui_blip", -3), rate=1.2)
tt = W(0, "cloud", 1)
S.ticks(tt, tt + 0.42, 9, "ui_blip", g("ui_blip", -3), 0.9, 1.5)
H(W(0, "lab") + 0.12, "level_up", g("level_up", -1))

# ---- 1 eight kinds, seven lights, a seed
H(L[1] + 0.1, "whoosh_soft", g("whoosh_soft", -1), rate=1.05)
te = W(1, "eight")
H(te - 0.05, "ui_blip", g("ui_blip", 0), rate=0.9)
for i in range(8):
    # r6 S7: the eight models pop in where they stand on the screen (two rows of four): the cues pan with them
    H(te + 0.18 * i + 0.3, "voxel_place", g("voxel_place", 0), rate=0.9 + 0.05 * i, pan=[-0.6, -0.3, 0.05, 0.35, -0.6, -0.25, 0.25, 0.6][i])
ts = W(1, "seven")
H(ts - 0.05, "ui_blip", g("ui_blip", 0), rate=1.05)
for i in range(7):
    # r6 S8 / r7 T2: the middle three coins sit on "of" (10.48): -18 (texture), the others -12
    H(ts + 0.14 * i + 0.25, "coin_pickup", g("coin_pickup", -12 - (6 if i in (2, 3, 4) else 0)), rate=0.85 + 0.09 * i, pan=-0.15 + 0.125 * i)
td = W(1, "seed")
H(td - 0.05, "ui_blip", g("ui_blip", 0), rate=1.2)
S.ticks(td, td + 0.68, 12, "ui_tick", g("ui_tick", 0), 0.9, 1.4)
tl1 = W(1, "number", 0, True)           # the line ends: the seed digits lock to 18 with a punch (plate: le(1)-0.12) and the cloud starts to grow (le(1)+0.05)
H(tl1 - 0.12, "pickup", g("pickup", -1))
H(tl1 + 0.05, "voxel_stack", g("voxel_stack", -3), rate=0.9)

# ---- 2 keep the seed (the cloud returns, the picture panel pops up), change the light: a riser into the drop on the first rig, one arpeggio note per rig
H(L[2] + 0.2, "whoosh_soft", g("whoosh_soft", -2), rate=0.9)
H(W(2, "keep") + 0.05, "ui_pop", g("ui_pop", 2), rate=0.9)
H(W(2, "seed") + 0.1, "key_enter", g("key_enter", 2), rate=0.8)
S.ticks(W(2, "keep") + 0.2, W(2, "change") - 0.1, 8, "voxel_place", g("voxel_place", -2), 0.9, 1.3)
H(W(2, "change") - 0.05, "ui_blip", g("ui_blip", 0), rate=1.1)
# re-sound: the riser is registered by its START (raw): placed as before (it ends on the drop), but the profile would otherwise see it at the drop's own time as a layer of the impact
H(DROP - len(takes("rise_long")[0]) / SR, "rise_long", g("rise_long", -1), take=1, mode="raw")
H(DROP, "impact_medium", g("impact_medium", 5))       # r6 S1: lands with the bed's own impact; it was 14 dB under the word "High" and masked
H(DROP, "thump", g("thump", -3))
# r7 T7: the second drop (the finish stage opens on it) is an event too: the bed's own impact sits under the duck and there was no SFX impact (LF step +0.1 dB)
H(DROP2, "impact_medium", g("impact_medium", 1))
H(DROP2, "thump", g("thump", -5))
# r6 S2: one arpeggio note per light, on the picture's colour swaps (the plate's 8th-note grid: 14.86 15.98 17.12 18.48 19.39 20.53 21.66). Take 1 = a C major arpeggio, the rates
# put C G D C G F C6 over the bed's chords C C G Am Am F F (all chord extensions, no clash; the old rates 0.85 + 0.09 i were chromatic and 30-50 cents out of tune)
# r7 T4: notes 2-7 at -5 dB (the re-timed arp 4 rang over "hour."), the first one cut to 0.3 s (it rang over "altitude.")
for i, (tw, r) in enumerate([(DROP, 1.000), (15.982, 1.498), (17.118, 1.122), (18.482, 1.000), (19.391, 1.498), (20.527, 1.335), (21.664, 2.000)]):
    H(tw, "arp_pickup", g("arp_pickup", -1 if i == 0 else -5), take=1, rate=r, **({"length": 0.3} if i == 0 else {}))
    H(tw + 0.05, "ui_tick", g("ui_tick", 1), rate=1.1)
    X(tw + 0.12, "whoosh_soft", g("whoosh_soft", -6), rate=1.0 + 0.04 * i)
tst = W(2, "storm")
H(tst + 0.05, "zap_short", g("zap_short", -2), rate=0.8)
H(tst + 0.06, "thump", g("thump", -2), rate=0.9)
H(tst + 0.3, "zap_short", g("zap_short", -5), rate=0.7)
for dt in (0.25, 0.55, 0.85):
    H(W(2, "moonlight") + dt, "coin_pickup", g("coin_pickup", -9), rate=1.5 + dt * 0.5)
H(W(2, "stays") - 0.05, "block_thud", g("block_thud", -4), rate=1.15)

# ---- 3 how do three million numbers become that: the counter comes back, the picture flickers through, the five stage tabs pop in
H(W(3, "three"), "ui_blip", g("ui_blip", -1), rate=1.1)
H(W(3, "million") + 0.2, "ui_pop", g("ui_pop", 1), rate=1.1)
tb = W(3, "become") + 0.05
X(tb, "glitch_burst", g("glitch_burst", -3))
H(tb + 0.2, "ui_blip", g("ui_blip", -2), rate=1.4)
H(tb + 0.7, "block_break", g("block_break", -3), rate=1.2)
ts3 = W(3, "stages") - 0.35
H(ts3 + 0.2, "whoosh_soft", g("whoosh_soft", -2), rate=0.95)
for i in range(5):
    # r6 S7: the five stage tabs run left to right across the top
    H(ts3 + 0.11 * i + 0.12, "voxel_place", g("voxel_place", 1), rate=0.95 + 0.08 * i, pan=-0.6 + 0.3 * i)

# ---- 4 scaffold: 225 ellipsoids as blocks, then blended
H(L[4] - 0.02, "ui_tick", g("ui_tick", 1), rate=0.9)      # r9 G9: the tab swap is on the line start (was -0.12: a pre-echo)
H(L[4] + 0.1, "voxel_stack", g("voxel_stack", 0))
H(L[4] + 0.9, "voxel_stack", g("voxel_stack", -1), rate=1.1)
H(L[4] + 1.7, "voxel_stack", g("voxel_stack", -2), rate=0.95)
te4 = W(4, "ellipsoids")
S.ticks(L[4] + 0.3, te4, 24, "ui_tick", g("ui_tick", 0), 0.9, 1.7)
H(te4 + 0.05, "coin_pickup", g("coin_pickup", 1))
X(W(4, "blends") - 0.1, "power_up", g("power_up", -2), rate=1.1)
H(W(4, "blends") - 0.12, "ui_tick", g("ui_tick", 1), rate=0.9)

# ---- 5 erosion: the front carves the coarse blocks into the fine voxels, the counter rolls to 2,867,200 on "cells", the density view
e0, e1 = W(5, "erosion") + 0.2, W(5, "cells") + 0.4
H(L[5] - 0.02, "ui_tick", g("ui_tick", 1), rate=1.0)
H(e0, "block_break", g("block_break", -1))
bed("data_stream", e0, W(5, "cells") - 0.1, g("data_stream", -2), fin=0.1, fout=0.4)      # r7 T1: the bed ends before the word "cells"
# r6 S4 / r7 T1: "cells" (37.76) is the payoff word of the stage: no ticks inside it, two stacks, no pop, no beds under it, the jingle follows the word by 0.34 s and is short
S.ticks(e0, W(5, "cells") - 0.05, 24, "ui_tick", g("ui_tick", -1), 0.9, 1.7)
for k in range(2):
    H(e0 + (e1 - e0) * (k + 0.5) / 3, "voxel_stack", g("voxel_stack", -1 - k), rate=1.1 - 0.05 * k)
bed("count_roll", W(5, "noise") - 0.1, W(5, "cells") + 0.2, g("count_roll", -4), fin=0.05, fout=0.3)
H(W(5, "cells") + 0.34, "level_up", g("level_up", -3), length=0.5)
X(W(5, "dense") - 0.1, "power_up", g("power_up", -8), rate=1.15)      # r6 S8: was -3, it covered "is"

# ---- 6 light: the cache turns the cloud to false colour, the sun's rays cross it
H(L[6] - 0.02, "ui_tick", g("ui_tick", 1), rate=1.0)
X(W(6, "smaller") - 0.2, "power_up", g("power_up", -2), rate=1.0)
bed("data_stream", W(6, "smaller") - 0.1, W(6, "spot") + 0.3, g("data_stream", 1), fin=0.2, fout=0.4)
for k, w in enumerate(["stores", "sun", "reaches"]):
    X(W(6, w) + 0.02, "laser_zap", g("laser_zap", -4), rate=1.0 + 0.12 * k)
H(L[7] - 0.35, "pickup", g("pickup", -3))

# ---- 7 ray march: the monitor turns, 144 rays arrive on its pixels
H(L[7] - 0.02, "ui_tick", g("ui_tick", 1), rate=1.1)
H(L[7] + 0.25, "whoosh_soft", g("whoosh_soft", 0), rate=0.85)
tr0, tr1 = W(7, "every") + 0.1, W(7, "adds") + 0.9
bed("data_stream", W(7, "every") - 0.5, tr1, g("data_stream", 2), fin=0.2, fout=0.5)
S.ticks(tr0, tr1, 40, "ui_tick", g("ui_tick", -2), 0.85, 1.7)

# ---- 8 finish: the mosaic sharpens in six steps, shafts / bloom / grain, the picture grows out of the monitor and fills the frame
for k, (tw, rate) in enumerate([(W(8, "finish") - 0.05, 0.8), (W(8, "light"), 0.95), (W(8, "shafts"), 1.1), (W(8, "bloom"), 1.25), (W(8, "grain"), 1.4), (W(8, "thats") - 0.3, 1.6)]):
    H(tw, "ui_blip", g("ui_blip", -1), rate=rate)
for w in ["shafts", "bloom", "grain"]:
    H(W(8, w) + 0.03, "coin_pickup", g("coin_pickup", -1), rate=1.2)
tp = W(8, "thats") + 0.05    # the picture lands on "that's" (hero2: grows from thats-0.25, lands at thats+0.05)
H(tp, "rise_short", g("rise_short", 0))
H(W(8, "thats") - 0.1, "whoosh_soft", g("whoosh_soft", -1), rate=0.9)
# r6 S5: the landing hit and the first note of the jingle only (0.25 s): the 1.2 s jingle and the ring covered "the picture" (54.38-54.98)
H(tp, "impact_small", g("impact_small", 0), length=0.25)
H(tp + 0.02, "level_up", g("level_up", -3), length=0.25)

# ---- 9 it moves: the picture shrinks into the panel, the sliders move the cloud, "no fluid solver"
H(W(9, "moves") - 0.1, "whoosh_reverse", g("whoosh_reverse", -2))
H(W(9, "moves") + 0.85, "ui_pop", g("ui_pop", 0), rate=0.9)
for k, w in enumerate(["wind", "shear", "lift", "swirl"]):
    # r6 S7: the four sliders sit left to right in the right half of the screen
    H(W(9, w) - 0.03, "ui_blip", g("ui_blip", 0), rate=0.9 + 0.1 * k, pan=[0.15, 0.3, 0.45, 0.6][k])
    H(W(9, w) + 0.1, "whoosh_soft", g("whoosh_soft", -8), rate=0.8 + 0.1 * k, pan=[0.15, 0.3, 0.45, 0.6][k])
tu = W(9, "upfront")
H(tu - 0.12, "block_break", g("block_break", -3), rate=1.2)
H(tu + 0.1, "ui_pop", g("ui_pop", 0))
X(W(9, "solver") - 0.1, "laser_zap", g("laser_zap", -2), rate=0.8)
H(W(9, "warp") - 0.05, "ui_blip", g("ui_blip", -2), rate=1.1)
# the small mid-video subscribe reminder (plate: subscribe(m0 = swirl - 0.3, s 0.42, top left)): the kit's own soft cues, no boost; the bell chime lands in the pause after "clouds."
tmid = W(9, "swirl") - 0.3
for dt, name, db in [(0.02, "whoosh_soft", -24), (0.9, "mouse_click", -18), (0.92, "ui_blip", -22), (1.45, "mouse_click", -19), (1.47, "confirm_chime", -21)]:
    H(tmid + dt, name, db)

# ---- 10 the catch: the light goes to storm; three cards land, the fine print
H(L[10] - 0.25, "power_down", g("power_down", -1))
tc = W(10, "catch")
H(tc - 0.08, "thump", g("thump", 0))
H(tc - 0.05, "block_thud", g("block_thud", 0), rate=0.85)
# the storm light flashes on each card as it thumps in (the plate's flash(): catch-0.08, webgl-0.1, opaque-0.15, realtime-0.15)
for tz, dbz, rz in ((tc - 0.08, -7, 0.8), (W(10, "webgl") - 0.1, -10, 0.9), (W(10, "opaque") - 0.15, -10, 0.85), (W(10, "realtime") - 0.15, -9, 0.75)):
    H(tz, "zap_short", g("zap_short", dbz), rate=rz)
H(W(10, "webgl") - 0.1, "block_thud", g("block_thud", -1), rate=1.0)
H(W(10, "opaque") - 0.15, "block_thud", g("block_thud", -1), rate=0.95)
H(W(10, "realtime") - 0.15, "block_thud", g("block_thud", -1), rate=0.9)
H(W(10, "realtime") + 0.1, "ui_pop", g("ui_pop", 0), rate=0.9)
H(W(10, "frame") - 0.1, "ui_pop", g("ui_pop", 0), rate=0.8)
for b in S.beats_between(W(10, "frame"), L[11] - 0.4, every=2):
    H(b, "ui_tick", g("ui_tick", -2), rate=0.8)

# ---- 11 try it: the live demo and the code chips, the terminal on the monitor (two commands typed, the README's lines pop in), the stamp
H(L[11] + 0.6, "whoosh_soft", g("whoosh_soft", -2), rate=1.1)
X(L[11] + 0.12, "power_up", g("power_up", -4), rate=1.3)
H(W(11, "demo") - 0.1, "ui_pop", g("ui_pop", 1), rate=1.1)
H(W(11, "demo") + 0.25, "voxel_stack", g("voxel_stack", -6), rate=0.7)     # the catch cloud packs away as the camera leaves it (plate: eroGrow demo+0.2 -> copy)
H(W(11, "copy") - 0.1, "ui_pop", g("ui_pop", 1), rate=0.95)
for (a, b), nchar in zip([(W(11, "copy") - 0.05, W(11, "folder") + 0.3), (W(11, "serve") - 0.05, W(11, "http") + 0.5)], (38, 46)):
    # r6 S10: key_mech sat under the voice's F0 (263 Hz centroid, inaudible); ui_tick at the picture's character rate (the terminal types 38 / 46 characters in these windows)
    typing("ui_tick", a, b, -29, step=(b - a) / nchar)
H(W(11, "folder") + 0.3, "key_enter", g("key_enter", 0))
H(W(11, "http") + 0.5, "key_enter", g("key_enter", 0))
tcl, tf = W(11, "call"), W(11, "functions")
for k, tp2 in enumerate([tcl - 0.1, tcl + 0.25, tcl + 0.55, tf - 0.05, tf + 0.3]):
    H(tp2, "ui_pop", g("ui_pop", -14 if k in (1, 2) else 0), rate=1.0 + 0.08 * k)      # r6 S8 / r7 T3: k = 1, 2 sat on "a few" (-14)
tb11 = W(11, "build") - 0.05
H(tb11 + 0.2, "heavy_stamp", g("heavy_stamp", -3))
H(tb11 + 0.22, "block_thud", g("block_thud", -2), rate=0.8)

# ---- 12 outro: the title with the addresses, the subscribe card, the picture grows out of the monitor and holds
tt2 = W(12, "cloud")
H(L[12] + 1.0, "whoosh_soft", g("whoosh_soft", -4), rate=0.8)      # the dolly out from the monitor (82.98 -> 86.08)
H(L[12] + 0.3, "voxel_stack", g("voxel_stack", -5), rate=0.95)     # the cloud grows back behind the title (plate: eroGrow L(12)+0.1 -> +1.0)
S.ticks(tt2, tt2 + 0.42, 9, "ui_blip", g("ui_blip", -3), 0.9, 1.5)
H(W(12, "lab") + 0.12, "level_up", g("level_up", -2))
tsub = W(12, "subscribe") - 0.1
# r6 S6 / r7 T6: the card's clicks and the bell chime (88.73 / 89.28 / 89.30) sat on "tool" / "every day.": the kit's own levels -3 dB (the chime -9 dB and 0.2 s, the second click -7 dB); the card cannot start later (the closing picture grows at end-1.95)
for dt, name, db in [(0.2, "whoosh_soft", -24), (0.9, "mouse_click", -18), (0.92, "ui_blip", -22), (1.45, "mouse_click", -19), (1.47, "confirm_chime", -21)]:
    H(tsub + dt, name, db + (3 if name == "whoosh_soft" else -9 if name == "confirm_chime" else -7 if (name, dt) == ("mouse_click", 1.45) else -3), **({"length": 0.2} if name == "confirm_chime" else {}))
H(DUR - 1.65, "whoosh_soft", g("whoosh_soft", -2), rate=0.85)
H(DUR - 1.3, "rise_tone", g("rise_tone", -2))
H(DUR - 1.1, "power_down", g("power_down", -6), rate=1.2)
