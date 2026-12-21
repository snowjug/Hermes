# The sound cue sheet of the Ladybird video (theme `isocity`), run by analysis/sfx_mix.py or by this episode's ladybird_mix.py (cue, bed, LY, DUR, EP, MODE in scope).
# Every effect sits on something scenes/main.ts shows: the same word anchors, and for the launches the plate's own formula (a 0.40 s light streak leaves the hub,
# the building rises ON the spoken name). Tuned to the music (synthwave, D minor, 100 bpm, bar 1 at 0.3 s, bars every 2.4 s): the hero hits land on bar lines
# (9.9 the name, 24.3 the roll call, 57.9 the release; the crash is the picture's own tCrash, 44.31, after the music's mute 43.5-45.9; the catch stamp is on its word, 70.59).
# The sound of this world: a night city hum (room tone), UI blips for labels and chips, glass chimes for the sandbox domes, data streams on the arcs,
# thunks and heavy stamps for the claims and the catch, power up / down for the crash and the rebuild.
# Levels after the sound reviews: every sound but the typed ticks sits GLOBAL (+2) dB above the catalogue; ladybird_mix.py adds +4 dB to the ordinary cues (not the hero hits, not the ticks)
# and trims each one on any word it would mask; the hero hits carry a 110-650 Hz body layer a phone can play.
# flake8: noqa
import json, math
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
DELTA = {"ui_pop": 3, "ui_tick": 4, "key_click": 5, "ui_blip": 3, "whoosh_soft": -3, "ticker_tick": 4, "thunk_stamp": 1, "glass_chime_mid": -1}
TEXTURE = {"key_click", "ticker_tick"}   # the typed texture stays where it was; everything else is +2 dB (the SFX layer was the quietest on the channel; +5 put its RMS at -12.5 dB re the voice and the hero peaks above the -5 dBFS the linear loudnorm needs)
GLOBAL = 2.0
g = lambda n, d=0.0: _cat[n]["gain_db"] + d + DELTA.get(n, 0.0) + (0.0 if n in TEXTURE else GLOBAL)
H = S.hit
t = S.t
Q = ["Chrome", "It's called", "Look inside", "A UI", "Different sites", "If the compositor", "Inside a renderer", "It even runs", "In the project", "The catch", "Its makers say it", "Subscribe for"]
W = lambda i, w, n=0, end=False: t(Q[i], w, n, end)
BAR = 4 * 60.0 / 100.0
bar = lambda k: 0.3 + (k - 1) * BAR            # start of bar k (1-based): bar(5) = 9.9 (the name), bar(11) = 24.3 (the roll call), bar(19) = 43.5 (the stop), bar(25) = 57.9 (the release), bar(30) = 69.9 (the catch), bar(36) = 84.3 (the outro)
pan = lambda x: max(-0.75, min(0.75, x / 24.0))   # a building's place on the plate -> the stereo field
SPEC = {"ui": (-9.5, 15.1), "gpu": (9.5, 15.1), "ren": (-9.5, 15.1), "net": (9.5, 15.1), "img": (4.6, 14.2), "audio": (-4.6, 14.2), "video": (16.4, 22.0),
        "media": (-4.4, 14.0), "cam": (16.4, 22.0), "rtc": (4.6, 14.2), "renB": (-16.4, 22.0)}
arrive = lambda id, tw: tw + SPEC[id][1] / 20.0 - 0.05         # the plate's riseT: the word time + the route length / 20 u/s - 0.05

# ---- under everything: a quiet night city
bed("room_tone", 0.0, DUR, g("room_tone", 9.0))

# ---- 0 - 9.3 the hook: three dark towers rise and flare as each brand is named, "each runs on its own engine", the makers' claim is typed
H(0.05, "ui_toggle_on", g("ui_toggle_on", 4), rate=0.85)
H(0.07, "sub_drop", g("sub_drop", -2))
H(0.09, "whoosh_soft", g("whoosh_soft", -2), rate=0.8)                              # the zoom settles, the towers rise (0.0-0.9 s)
H(0.29, "rise_short", g("rise_short", -8))                                          # an inhale: the first word lands on the end of it
for w, rt, pn in (("chrome", 0.8, -0.45), ("firefox", 0.95, 0.0), ("safari", 1.1, 0.45)):    # the tag of each brand pops on its name, the tower flares
    H(W(0, w) - 0.08, "thunk_stamp", g("thunk_stamp", 0), rate=rt, pan=pn)
    H(W(0, w) + 0.04, "ui_pop", g("ui_pop", -5), rate=rt + 0.12, pan=pn)
for k, pn in enumerate((-0.45, 0.0, 0.45)):                                                            # ENGINE: BLINK / GECKO / WEBKIT light up
    H(W(0, "each") + 0.34 * k, "ui_blip", g("ui_blip", -6), rate=1.0 + 0.08 * k, pan=pn)
S.ticks(0.03, 0.5, 5, "key_click", g("key_click", -8), 1.0, 1.2)                                     # POWER THE WEB types in (main.ts hookLayer 0.0-0.5 s; "ITS MAKERS SAY: ONLY A FEW ENGINES" is complete on frame 0)
S.ticks(W(0, "built") - 0.05, W(0, "built") + 0.75, 10, "key_click", g("key_click", -3), 0.95, 1.2)   # A NEW ENGINE,
S.ticks(W(0, "from") - 0.05, W(0, "from") + 0.8, 10, "key_click", g("key_click", -3), 1.0, 1.3)       # FROM SCRATCH
S.ticks(W(0, "from") + 0.85, W(0, "from") + 1.55, 8, "key_click", g("key_click", -12), 0.9, 1.1)      # NO CODE FROM BLINK, GECKO OR WEBKIT (the second half)
H(W(0, "new") - 0.1, "ui_ping", g("ui_ping", -2), rate=1.0)                          # the seed on the plot flares on "new one"
H(W(0, "new") - 0.1, "power_up", g("power_up", -9), rate=1.2)

# ---- 9.3 - 16.3 the name: the engines step back, the tower rises on the bar line, the chips pop
H(W(1, "called") + 0.0, "descent_whoosh", g("descent_whoosh", -5))                  # the monoliths step back into the dark (1.5 s)
H(W(1, "called") + 0.1, "rumble", g("rumble", -5))
H(bar(5) - 0.05, "power_up", g("power_up", -2))                                     # the hub rises on "Ladybird"
H(bar(5), "boom_hit", g("boom_hit", -2.5))                                          # the drop of the music (-2.5 dB, thunk -1.5 dB: with the voice on "Ladybird" the true-peak limiter dipped it 1.6-1.9 dB)
H(bar(5), "thunk_stamp", g("thunk_stamp", 0.0), rate=0.7)                           # hero body: 110-650 Hz, a phone can play it
H(bar(5) + 0.02, "impact_small", g("impact_small", 0))
H(bar(5) + 0.02, "sub_drop", g("sub_drop", -1))
S.ticks(W(1, "ladybird") - 0.1, W(1, "ladybird") + 0.55, 8, "key_click", g("key_click", -3), 1.0, 1.3)   # LADYBIRD typed
for w, nth, rt in (("free", 0, 1.0), ("open", 0, 1.05), ("nonprofit", 0, 0.95)):
    H(W(1, w, nth) - 0.02, "ui_pop", g("ui_pop", -3), rate=rt, pan=-0.35)
H(W(1, "open") + 0.3, "ui_swipe", g("ui_swipe", -7), pan=-0.2)                      # the fine print: what "from scratch" means
H(W(1, "alpha") - 0.05, "thunk_stamp", g("thunk_stamp", -6), rate=1.15, pan=-0.35)  # the red ALPHA / LINUX / macOS chip

# ---- 17.1 - 24.3 "a small city ... eleven kinds of process": the counter, the eleven plots, the riser into the roll call
t0 = W(2, "eleven") - 2.4                                                            # the plate lights the plots 0.24 s apart from here
S.ticks(t0, t0 + 10 * 0.24, 11, "ticker_tick", g("ticker_tick", -2), 0.85, 1.7)
H(t0 + 10 * 0.24 + 0.02, "impact_medium", g("impact_medium", -3))                   # the counter lands on 11
H(t0 + 10 * 0.24 + 0.04, "glass_chime_high", g("glass_chime_high", -3), pan=0.5, length=0.55, fade=0.25)   # rung out before "of" (21.0)
for wk, rt, dt in (("kinds", 1.25, -0.05), ("process", 1.0, 0.02)):                   # two waves of light run from the hub through every plot (the second after the short word "of")
    H(W(2, wk) + dt, "data_stream", g("data_stream", -9), rate=rt, pan=0.0)
ts = W(2, "small")                                                                    # "a small city": ten dark boxes grow, 0.07 s apart
H(ts, "rise_mid", g("rise_mid", -8))
S.ticks(ts, ts + 0.63, 10, "block_thud", g("block_thud", -13), 0.8, 1.3)
H(bar(11) - 0.4, "rise_long", g("rise_long", -1))                                  # ends 0.4 s BEFORE the bar line (24.3, "launches"): the roll call (RE-SOUND 22 Dec: see the block at the end of this sheet)
H(bar(11), "rise_noise", g("rise_noise", -4))

# ---- 22.5 - 32.4 the roll call: the UI stands first, then a streak leaves the hub on each name, the building rises when it lands, its label pops
H(bar(11), "impact_large", g("impact_large", -0.5))
H(bar(11), "impact_small", g("impact_small", 0))
H(bar(11) + 0.02, "block_thud", g("block_thud", 0), rate=0.85)
LAUNCH = [("gpu", W(3, "compositor")), ("ren", W(3, "renderers")), ("net", W(3, "network")), ("img", W(3, "images")),
          ("audio", W(3, "audio")), ("video", W(3, "video")), ("media", W(3, "video") + 0.12), ("cam", W(3, "video") + 0.24), ("rtc", W(3, "video") + 0.36)]
tu = W(3, "ui")                                                                      # the plate's riseT.ui: the UI stands on its own
H(tu + 0.05, "voxel_stack", g("voxel_stack", -2), pan=pan(SPEC["ui"][0]))
H(tu + 0.2, "ui_pop", g("ui_pop", -4), rate=1.0, pan=pan(SPEC["ui"][0]))
for k, (id, tw) in enumerate(LAUNCH):                                                # a 0.40 s streak leaves the hub at tw - 0.37, the building rises ON the word
    p = pan(SPEC[id][0])
    H(tw - 0.37, "whoosh_soft", g("whoosh_soft", -2), rate=1.1 + 0.03 * k, pan=p * 0.5)
    H(tw + 0.03, "voxel_stack" if id in ("ui", "gpu", "ren") else "block_thud", g("voxel_stack" if id in ("ui", "gpu", "ren") else "block_thud", -2), pan=p)
    H(tw + 0.17, "ui_pop", g("ui_pop", -4), rate=1.0 + 0.04 * (k % 4), pan=p)
H(W(3, "hub") + 0.2, "ui_pop", g("ui_pop", -4), rate=0.9, pan=0.0)                  # the hub's own label
H(W(3, "launches") + 0.0, "ui_ping", g("ui_ping", -6), rate=0.9)                    # the hub's rings flare on "launches the rest"
H(W(3, "paints") - 0.05, "glass_chime_mid", g("glass_chime_mid", -6), pan=0.4)      # the compositor's plates

# ---- 32.7 - 42.5 site isolation: a second renderer, domes, a hostile page that stops at the wall, every other dome lights
d2 = W(4, "different", 1)
H(d2 + 0.03, "whoosh_soft", g("whoosh_soft", -2), rate=1.0, pan=-0.6)                  # the second renderer is launched (0.40 s) as the camera dives
H(d2 + 0.43, "block_thud", g("block_thud", -2), pan=-0.65)
H(d2 + 0.55, "glass_chime_mid", g("glass_chime_mid", -3), rate=1.0, pan=-0.35)         # the dome of renderer A
H(d2 + 0.95, "glass_chime_low", g("glass_chime_low", -3), rate=1.0, pan=-0.6)         # the dome of renderer B
H(d2 + 0.5, "refraction_swoosh", g("refraction_swoosh", -4), pan=-0.4)
tk = W(4, "compromised")
H(tk, "zap_short", g("zap_short", -3), pan=-0.35)                                      # the hostile page drops in
H(tk + 0.05, "ui_error", g("ui_error", -2), rate=0.8, pan=-0.35)
H(W(4, "reach") - 0.1, "data_stream", g("data_stream", -4), rate=1.5, pan=-0.45)      # its reach grows
th = W(4, "little") - 0.15                                                              # the plate's tHit: the reach meets the wall
H(th, "hull_knock", g("hull_knock", -2), pan=-0.5)
H(th + 0.02, "glass_chime_low", g("glass_chime_low", -2), rate=0.8, pan=-0.5)
H(th + 0.05, "spark_sizzle", g("spark_sizzle", -6), pan=-0.5)
H(W(4, "reach") - 0.4 + 0.12, "heavy_stamp", g("heavy_stamp", -5))                  # THE DOCS' GOAL: REACH AS LITTLE AS POSSIBLE
ev = W(4, "everything")
H(ev + 0.1, "glass_cascade", g("glass_cascade", -3))                                    # every other dome lights, nearest to the hub first
H(ev + 0.1, "rise_tone", g("rise_tone", -4))
H(W(4, "ui", 0) + 0.0, "ui_toggle_off", g("ui_toggle_off", -2), pan=-0.4)             # NOT SANDBOXED YET (UI)
H(W(4, "hub") + 0.0, "ui_toggle_off", g("ui_toggle_off", -2), rate=0.9, pan=0.0)       # NOT SANDBOXED YET (hub)
H(W(4, "sandbox") - 0.05, "confirm_chime", g("confirm_chime", -4))                    # every dome rings once on "sandbox"

# ---- 43.5 - 48.1 the compositor crashes (the music stops on the bar line 43.5), the hub starts a new one, the renderers reconnect
H(W(5, "compositor") + 0.1, "ui_ping", g("ui_ping", -4), pan=0.4)
tc = W(5, "crashes") - 0.05                                                              # the plate's tCrash
H(tc, "boom_hit", g("boom_hit", 0), pan=0.3)
H(tc, "hull_knock", g("hull_knock", 3), pan=0.3)                                      # hero body
H(tc + 0.02, "thunk_stamp", g("thunk_stamp", 1), rate=0.8, pan=0.3)
H(tc + 0.0, "power_down", g("power_down", -2), pan=0.4)
H(tc + 0.05, "falling_pieces", g("falling_pieces", -2), pan=0.4)
H(tc + 0.08, "spark_sizzle", g("spark_sizzle", -4), pan=0.4)
H(tc + 0.3, "sub_drop", g("sub_drop", -2))
td = W(5, "starts") - 0.2                                                                # the white streak leaves the hub
H(td, "whoosh_long", g("whoosh_long", -4), pan=0.2)
H(W(5, "new") - 0.8, "scan_sweep", g("scan_sweep", -5), pan=0.4)                       # the scaffold
tr = W(5, "new") - 0.35                                                                  # the plate's tRebuild
H(tr, "power_up", g("power_up", -2), pan=0.4)
H(tr + 0.05, "voxel_stack", g("voxel_stack", -1), pan=0.4)
H(tr + 1.1, "rise_mid", g("rise_mid", -5))
tb = W(5, "reconnects")
H(tb, "data_stream", g("data_stream", -5), rate=1.3, pan=-0.2)                         # the arcs
H(tb + 0.1, "confirm_chime", g("confirm_chime", -4), pan=-0.4)
H(tb + 0.45, "confirm_chime", g("confirm_chime", -5), rate=1.12, pan=-0.6)
H(tb + 0.9, "success_ding", g("success_ding", -6))

# ---- 48.9 - 56.5 inside a renderer: the page, five sheets
H(W(6, "itself") - 0.1, "ui_swipe", g("ui_swipe", -2), pan=-0.2)
H(W(6, "itself") + 0.2, "glass_chime_mid", g("glass_chime_mid", -6), rate=1.2)
for k, w in enumerate(("read", "work", "lay", "stack", "paint")):
    tt = W(6, w)
    H(tt - 0.2, "whoosh_soft", g("whoosh_soft", -3), rate=1.0 + 0.08 * k, pan=-0.3)
    H(tt + 0.35, "ui_blip", g("ui_blip", -3), rate=0.9 + 0.1 * k, pan=-0.45)
H(W(6, "paint") + 0.33, "success_ding", g("success_ding", -4))                      # in the 0.8 s gap after the word, not on it
H(W(6, "paint") + 0.35, "glass_cascade", g("glass_cascade", -6))
H(W(6, "paint") + 0.75, "reverse_suck", g("reverse_suck", -9))                         # the close-up holds, then the sheets fold back into the page (0.7 s)

# ---- 57.3 - 69.7 the release: the card, the extensions, the notes, the numbers
H(bar(25), "impact_medium", g("impact_medium", 4))
H(bar(25), "thunk_stamp", g("thunk_stamp", 1), rate=0.8)                              # hero body
H(bar(25) + 0.02, "heavy_stamp", g("heavy_stamp", -2))
H(W(7, "extensions") - 0.3, "ui_swipe", g("ui_swipe", -2), pan=0.4)
H(W(7, "ublock") - 0.1, "ui_pop", g("ui_pop", -3), rate=1.0, pan=0.45)
H(W(7, "ublock") + 0.1, "ui_ping", g("ui_ping", -8), rate=1.1, pan=0.45)              # the hero chip rings once
for k, off in enumerate((0.5, 0.85, 1.2)):                                            # Proton Pass, Vimium, DeArrow
    H(W(7, "extensions") + off, "ui_pop", g("ui_pop", -5), rate=1.05 + 0.07 * k, pan=0.5)
H(W(7, "extensions") + 0.7, "ui_blip", g("ui_blip", -6), rate=0.95, pan=0.45)        # the note: the extension API is incomplete
H(W(8, "projects") - 0.3, "ui_swipe", g("ui_swipe", -3), pan=0.4)                    # the card grows: the numbers take over (one idea)
H(W(8, "first"), "count_roll", g("count_roll", -3), rate=0.8, pan=0.4)               # BEFORE counts up to 19.2 s, landing on the word
H(W(8, "now") - 0.1, "thunk_stamp", g("thunk_stamp", -1), rate=1.1, pan=0.4)         # NOW 2.7 s slams in, the city lights up
H(W(8, "now") - 0.1, "count_roll", g("count_roll", -3), rate=1.2, pan=0.4)
H(W(8, "now") + 0.3, "ui_blip", g("ui_blip", -5), rate=1.2, pan=0.4)                 # the Firefox tick (the same PR lists 1.9 s)
H(W(8, "2.7") + 0.5, "success_ding", g("success_ding", -6), pan=0.4)

# ---- 70.5 - 81.1 the catch: the city dims, a stamp, four slabs
H(W(9, "catch") - 0.1, "downlifter_long", g("downlifter_long", -3))
H(W(9, "catch") + 0.0, "heavy_stamp", g("heavy_stamp", 3))
H(W(9, "catch") + 0.02, "impact_medium", g("impact_medium", 1))
H(W(9, "catch") + 0.0, "hull_knock", g("hull_knock", 0))                             # hero body
H(W(9, "promises") - 0.1, "glass_chime_low", g("glass_chime_low", -6), rate=0.8)     # the domes dip when "no promises" lands
# the small subscribe reminder (the plate draws it from "sometimes" + 0.9 s, top right, while the catch rows build on the left)
for dt, nm, db in ((0.02, "whoosh_soft", -26), (0.9, "mouse_click", -20), (0.92, "ui_blip", -24), (1.45, "mouse_click", -21), (1.47, "confirm_chime", -23)):
    H(W(9, "sometimes") + 0.9 + dt, nm, db, pan=0.5)
for w, nth, rt, extra in (("some", 0, 1.0, None), ("crash", 0, 0.95, "spark_sizzle"), ("promises", 0, 0.9, None), ("windows", 0, 0.8, None)):
    tt = W(9, w) - 0.1
    H(tt, "thunk_stamp", g("thunk_stamp", -2), rate=rt, pan=-0.3)
    if extra:
        H(tt + 0.03, extra, g(extra, -7), pan=-0.3)

# ---- 81.3 - 86.6 the makers' verdict over the (silent) roadmap card, 86.7 the outro drop, 87.3 the recap and the end card
H(W(10, "its") - 0.25, "ui_swipe", g("ui_swipe", -2))
H(W(10, "its") - 0.02, "rise_mid", g("rise_mid", -1), mode="end")                          # a low riser fills the 2.4 s hole after the last stamp (78.7) and lands on the verdict (+6 dB: it measured -55 dBFS, inaudible)
H(W(10, "its") + 0.0, "success_ding", g("success_ding", -5), pan=-0.5)              # 2026 ALPHA: done
H(W(10, "its") + 0.7, "ui_chime", g("ui_chime", -5), rate=1.0, pan=0.0)               # 2027 BETA
H(W(10, "its") + 1.4, "ui_chime", g("ui_chime", -5), rate=1.12, pan=0.5)              # 2028 STABLE
H(W(10, "isnt") - 0.15, "ui_swipe", g("ui_swipe", -3), pan=0.0)                       # the FAQ quote
H(bar(37), "rise_tone", g("rise_tone", -6))                                           # ends on the last bar line of the build (86.7): the outro
H(W(10, "explore") - 0.2, "ui_confirm", g("ui_confirm", -3))
H(W(10, "explore") - 0.1, "ui_pop", g("ui_pop", -3), rate=1.1)

# ---- 90.3 - end: the subscribe card, the city lights up
H(W(11, "thats") - 0.1, "ui_swipe", g("ui_swipe", -4), pan=0.0)                      # the end card: LADYBIRD, the sources
S.ticks(W(11, "ladybird") - 0.1, W(11, "ladybird") + 0.45, 8, "key_click", g("key_click", -5), 1.0, 1.3)
H(W(11, "subscribe") - 0.2, "rise_mid", g("rise_mid", -4))
t_sub = W(11, "subscribe") - 0.2
for dt, nm, db in ((0.02, "whoosh_soft", -24), (0.9, "mouse_click", -18), (0.92, "ui_blip", -22), (1.45, "mouse_click", -19), (1.47, "confirm_chime", -21)):
    H(t_sub + dt, nm, db)
# the button: after the last word (92.58), on the beat, with a chime that rings out
H(92.7, "success_ding", g("success_ding", -2))
H(92.7, "glass_chime_mid", g("glass_chime_mid", -2))
H(92.7, "impact_small", g("impact_small", -2))

# ---- RE-SOUND 22 Dec 2026 (RUNBOOK section 18, DAILY-ADDENDUM-sound.md section 3): fewer, better effects. Everything above is the shipped sheet (kept as sfx_cues.dense.py) except the time of rise_long (-0.4 s).
# The sparse profile (analysis/sfx_sparse.py) chooses among equally ranked cues by level and distance to the beat, which cannot see meaning. RESOUND_KEEP is the list of hits that survive: the profile's own result
# (out/resound/scratch/plan_dump.py) with three swaps, each a structural cue in for a worse one out; no cue is added, nothing is made louder. Beds and textures are left to the profile.
#   in : rise_long 23.90      the riser into the roll call (the big reveal). It ended ON the impact (24.30), so the profile merged it into the impact as a "layer of the same event"; it now ends 0.4 s earlier
#        impact_medium 20.30  the counter lands on 11, the key number of the title ("11 kinds of process"); the profile kept four catch-row stamps (-17 dB) over it (-18 dB)
#        heavy_stamp 37.30    the stamp THE DOCS' GOAL: REACH AS LITTLE AS POSSIBLE (same reason)
#   out: ui_swipe 58.02       0.12 s after the release impact: the same event
#        ui_swipe 11.56       the fine print under the name, the quietest transition of the piece (-31 dB)
#        whoosh_soft 75.26    the small subscribe reminder in the corner of the catch plate
RESOUND_KEEP = [
    (0.09, "whoosh_soft"), (0.22, "thunk_stamp"), (1.07, "thunk_stamp"), (2.12, "thunk_stamp"),            # the hook: the zoom settles, one stamp per brand tag
    (9.50, "descent_whoosh"), (9.90, "boom_hit"),                                                           # the name
    (20.30, "impact_medium"), (23.90, "rise_long"), (24.30, "impact_large"),                                 # eleven kinds of process: the counter lands, the riser, the roll call
    (25.25, "whoosh_soft"), (26.80, "whoosh_soft"), (29.69, "whoosh_soft"),                                  # three of the nine streaks of the roll call
    (34.22, "refraction_swoosh"), (37.30, "heavy_stamp"),                                                    # site isolation: the second renderer, the docs' goal
    (44.31, "boom_hit"), (45.46, "whoosh_long"),                                                             # the compositor crashes, the hub starts a new one
    (50.80, "ui_swipe"), (52.94, "whoosh_soft"), (54.87, "whoosh_soft"),                                     # inside a renderer
    (57.90, "impact_medium"), (62.01, "ui_swipe"), (68.27, "thunk_stamp"),                                   # the release: the card, the numbers, NOW
    (70.49, "downlifter_long"), (70.59, "heavy_stamp"),                                                      # the catch
    (72.02, "thunk_stamp"), (73.85, "thunk_stamp"), (76.52, "thunk_stamp"), (78.67, "thunk_stamp"),         # its four slabs
    (81.05, "ui_swipe"), (87.18, "ui_swipe"), (90.25, "whoosh_soft"), (92.70, "impact_small"),               # the verdict, the outro, the end card, the button
]
if not DENSE:
    _used, _left = set(), []
    for _c in CUES:
        if _c["mode"] == "bed" or sfx_sparse.role_of(_c["name"]) == "texture":
            _left.append(_c)
            continue
        _i = next((i for i, (_t, _n) in enumerate(RESOUND_KEEP) if i not in _used and _n == _c["name"] and abs(_c["t"] - _t) < 0.006), None)
        if _i is not None:
            _used.add(_i)
            _left.append(_c)
    _lost = [RESOUND_KEEP[i] for i in range(len(RESOUND_KEEP)) if i not in _used]
    assert not _lost, f"RESOUND_KEEP entries without a cue in the sheet: {_lost}"
    RESOUND = {"sheet_hits_before": sum(1 for _c in CUES if _c["mode"] != "bed" and sfx_sparse.role_of(_c["name"]) != "texture"), "kept_hits": len(RESOUND_KEEP), "keep": RESOUND_KEEP}
    CUES[:] = _left
