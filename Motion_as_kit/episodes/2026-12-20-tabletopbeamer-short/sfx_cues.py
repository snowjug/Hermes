# The sound cue sheet of the TableTop Beamer Short (analysis/sfx_mix.py runs it with cue, bed, typing, LY, DUR, EP in scope).
# "The sound of the world" is the projector's: calibration blips when the alignment grid snaps, a glassy bloom when the fog parts, a low suck when it closes,
# crackle / glass / bubbles for the three brushes, ticks for the ruler, a block landing for the castle, a power-down when the table goes dark, UI ticks for the
# icons and the title's letters, then the kit's subscribe graphic and a riser that ends on frame 0 (the loop). Every cue sits on the SETTLE of something the
# plate draws (scenes/main.ts build() has the same times: the words decide, the beats of the 72 bpm grid only pick the drop / impact).
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items() if k != "room_tone"})
g = lambda n, d=0.0: _cat[n]["gain_db"] + d
t = S.t
bs = S.beats
E = DUR
L0, L1, L2, L3, L4, L5, L6 = "Your players", "Paint fire", "Drag out", "Black cutouts", "The catch", "TableTop Beamer", "Subscribe for"

# ---- the times (the same rules as scenes/main.ts build())
snap = bs[0]
open0, open1 = t(L0, "reveal") - 0.12, t(L0, "reveal", end=True) + 0.08          # the first circle of clear light opens on "what you REVEAL"
real, table1 = t(L0, "real"), t(L0, "table", end=True)
app = t(L0, "a", 0)
hide = t(L0, "put"); closed = hide + 0.62                                         # "put fog of war": the fog closes again
reveal, reveal_end = t(L0, "real"), t(L0, "table", end=True)                      # "on a REAL TABLE": the big reveal
fire, ice, water = t(L1, "fire"), t(L1, "ice"), t(L1, "water")
drag, cone, circle = t(L2, "drag"), t(L2, "cone"), t(L2, "circle")
measured, real2, inches, inches_end = t(L2, "measured"), t(L2, "real"), t(L2, "inches"), t(L2, "inches", end=True)
black, cutouts, keep, off = t(L3, "black"), t(L3, "cutouts"), t(L3, "keep"), t(L3, "off")
terrain_end = t(L3, "terrain", end=True)
castle_land = black - 0.28
catch, need = t(L4, "catch"), t(L4, "need")
proj_land, pi_land = t(L4, "projector") + 0.3, t(L4, "pi") + 0.2
pc_t = t(L4, "pc") + 0.2
pc_land = min(S.downbeats, key=lambda d: abs(d - pc_t))              # the third icon lands on the music's drop
dark0, dark1 = terrain_end - 0.1, catch + 0.2
tt, bm, free2, open2, video = t(L5, "tabletop"), t(L5, "beamer"), t(L5, "free"), t(L5, "open"), t(L5, "video")
sub0 = t(L6, "subscribe") - 0.9
sub1 = t(L6, "day", end=True) - 0.05
fog_back = sub0 - 0.35

# ---- the bed: the room under the projector (very quiet), and frame 0
bed("room_tone", 0.0, DUR, g("room_tone", 3))
S.hit(0.02, "thump", g("thump", 1), rate=0.9)
S.hit(0.02, "thunk_stamp", g("thunk_stamp", -1), take=1)                     # the mid body of the loop's release: a bare thump is all low end and does not reach a phone

# ---- 0.2: the alignment grid snaps to the table's edges: a lock-in blip, the four corner handles clicking home, a glassy ring
S.hit(snap, "radar_blip", g("radar_blip", -1))
for i, dt in enumerate((-0.012, 0.0, 0.012, 0.024)):
    S.hit(snap + dt, "ui_pop", g("ui_pop", -5), rate=1.0 + 0.12 * i, pan=[-0.4, 0.4, -0.25, 0.25][i])
S.hit(snap + 0.02, "lens_clink", g("lens_clink", -6))
# the first circle of clear light opens on "what you reveal": the ring presses, a reverse swell that stops as it is open, the hit, sparks, a shimmer
S.hit(open0 - 0.03, "mouse_click", g("mouse_click", -3), pan=-0.2)
S.hit(open1, "whoosh_reverse", g("whoosh_reverse", -8))
S.hit(open1, "spark_zip", g("spark_zip", -5), pan=0.1)                          # after "reveal": a spark at the onset covered the whole word
S.hit(open0 + 0.08, "impact_small", g("impact_small", -7))
S.hit(open0 + 0.08, "sub_drop", g("sub_drop", -3), rate=1.1)
S.hit(open1 - 0.05, "glass_chime_mid", g("glass_chime_mid", -7))

# ---- "on a real table" (the big reveal below): a glint runs round the table's edge
S.hit(real + 0.1, "whoosh_doppler", g("whoosh_doppler", -12), pan=-0.3)

# ---- "A free app and a projector": the GM's ring leads the hero along the road, the fog parts around it
S.hit(app, "ui_swipe", g("ui_swipe", 3), pan=-0.2)
S.hit(app + 0.08, "data_stream", g("data_stream", -1))
S.hit(t(L0, "projector") - 0.05, "scan_sweep", g("scan_sweep", -8), pan=0.1)                   # the projector icon draws itself above the table
S.hit(t(L0, "projector") + 0.5, "ui_tick", g("ui_tick", -2), pan=0.1)
for k, dt in enumerate((0.45, 0.9, 1.35)):
    S.hit(app + dt, "macro_tick", g("macro_tick", 3), rate=1.0 + 0.07 * k, pan=0.2)       # the hero's steps (a mini slid along the table)

# ---- "put fog of war": the fog closes in (a long fall and a suck), then it holds its breath until "real table"
S.hit(hide - 0.02, "descent_whoosh", g("descent_whoosh", -4), length=0.85, fade=0.3)   # short: the long fall covered "put fog of war on a real table"
S.hit(closed, "reverse_suck", g("reverse_suck", -7))
S.hit(hide + 0.05, "sub_drop", g("sub_drop", 1))
S.hit(closed + 0.02, "heartbeat", g("heartbeat", 3))
# ---- "on a real table": a rise out of the stillness, the hit, glass notes tumbling as the fog parts, sparks
S.hit(reveal + 0.02, "rise_short", g("rise_short", -11))
S.hit(reveal + 0.02, "impact_medium", g("impact_medium", -3))
S.hit(reveal + 0.03, "sub_drop", g("sub_drop", 0), rate=1.2)
S.hit(reveal_end + 0.08, "glass_cascade", g("glass_cascade", -2))          # the glassy shimmer waits for the end of "table": the words stay clear
S.hit(reveal_end + 0.1, "spark_zip", g("spark_zip", -6), rate=0.9, pan=-0.1)

# ---- the three brushes, each on its word: fire crackles, ice rings and crinkles, water blooms
S.hit(fire - 0.08, "whoosh_sub", g("whoosh_sub", 0), rate=1.1)
S.hit(fire - 0.04, "spark_sizzle", g("spark_sizzle", 5))
S.hit(fire + 0.01, "impact_small", g("impact_small", -2), rate=0.8)
S.hit(ice - 0.15, "foil_crinkle", g("foil_crinkle", -5), rate=1.02)               # the audible "ice" starts about 0.1 s before the aligner's time (6.88 s, with the music's drop)
S.hit(ice - 0.10, "glass_chime_high", g("glass_chime_high", -4))
S.hit(ice + 0.22, "lens_clink", g("lens_clink", -6), rate=1.145, pan=0.2)
S.hit(S.downbeats[2], "thunk_stamp", g("thunk_stamp", -6), take=2)               # the music's drop (bar 3, 6.87 s): a mid knock so it reaches a phone
S.hit(water, "bubble_burst", g("bubble_burst", 1))
S.hit(water + 0.1, "ui_bubble", g("ui_bubble", 0), rate=1.1, pan=-0.2)
S.hit(water + 0.28, "ui_bubble", g("ui_bubble", -2), rate=0.9, pan=0.2)
S.hit(water + 0.05, "bubble_stream", g("bubble_stream", -4))

# ---- templates: a cone, a circle (6 in), the ruler snapping (12 in), the grid fading in
S.hit(drag + 0.03, "mouse_click", g("mouse_click", -2), pan=-0.3)
S.hit(cone - 0.35, "refraction_swoosh", g("refraction_swoosh", -6), pan=-0.3)
S.hit(cone + 0.12, "ui_pop", g("ui_pop", -1), pan=-0.3)
S.hit(circle - 0.3, "refraction_swoosh", g("refraction_swoosh", -6), rate=1.1, pan=0.3)
S.hit(circle + 0.12, "ui_pop", g("ui_pop", -1), rate=0.9, pan=0.3)
S.hit(circle + 0.2, "ui_blip", g("ui_blip", -3), rate=1.145)
S.hit(measured + 0.05, "data_stream", g("data_stream", -6), pan=0.0)
S.ticks(real2 + 0.04, real2 + 0.18, 8, "ticker_tick", g("ticker_tick", -2), 0.95, 1.5, pan=0.0)    # after "in": the 12 ticks covered it
S.hit(real2 + 0.02, "thunk_stamp", g("thunk_stamp", -3))
S.hit(inches + 0.02, "ui_ping", g("ui_ping", -3))
S.hit(inches + 0.06, "ui_blip", g("ui_blip", -5), rate=1.285)

# ---- the castle model drops onto the table, then the black cutout is dragged over it
S.hit(castle_land - 0.36, "whoosh_sub", g("whoosh_sub", -3), rate=1.2)
S.hit(castle_land, "block_thud", g("block_thud", 2))
S.hit(castle_land, "thunk_stamp", g("thunk_stamp", -4), take=3)                  # a mid knock over the low thud (phone speakers)
S.hit(castle_land, "thump", g("thump", 2), rate=0.75)
S.hit(castle_land + 0.03, "impact_medium", g("impact_medium", -4), rate=0.85)
S.hit(cutouts - 0.03, "mouse_click", g("mouse_click", 2), pan=-0.2)
S.hit(cutouts, "ui_pop", g("ui_pop", 1), rate=0.9, pan=-0.3)
for k, dt in enumerate((0.1, 0.38, 0.66)):
    S.hit(cutouts + dt, "ui_swipe", g("ui_swipe", 4 - 4 * (k == 2)), rate=0.9 + 0.12 * k, pan=-0.2 + 0.2 * k)   # the last swipe lands on "keep": softer
S.hit(keep + 0.4, "thunk_stamp", g("thunk_stamp", 0))
S.hit(keep + 0.4, "ui_toggle_on", g("ui_toggle_on", 3), rate=0.85)
S.hit(off + 0.01, "ui_ping", g("ui_ping", -2), rate=1.2)

# ---- the table goes dark
S.hit(dark0, "power_down", g("power_down", 1))

# ---- the catch: NEEDED, then three icons drawn on in light, one per word
S.hit(need, "ui_pop", g("ui_pop", 1), rate=0.9, pan=0.3)
S.hit(need + 0.02, "ui_blip", g("ui_blip", -2), rate=0.764, pan=0.3)
S.ticks(catch, catch + 0.27, 8, "ui_tick", g("ui_tick", -1), 0.9, 1.4)                        # the hero line "THE CATCH" ticks in letter by letter
S.hit(catch + 0.45, "impact_small", g("impact_small", -5), rate=0.8)
S.hit(proj_land - 1.4, "scan_sweep", g("scan_sweep", -2))
S.hit(proj_land, "ui_tick", g("ui_tick", 1))
S.hit(proj_land + 0.01, "ui_ping", g("ui_ping", -5), rate=0.9)
S.hit(pi_land - 1.0, "data_stream", g("data_stream", -7), pan=-0.15)
S.hit(pi_land, "ui_tick", g("ui_tick", -2), rate=1.1)
S.hit(pi_land + 0.01, "ui_ping", g("ui_ping", -9), rate=1.0)
S.hit(pc_land - 0.8, "data_stream", g("data_stream", -7), pan=0.15)
S.hit(pc_land, "impact_small", g("impact_small", -2))
S.hit(pc_land + 0.36, "ui_chime", g("ui_chime", -5))                             # after the word "PC." (it ends 20.56 s)
S.hit(pc_land, "ui_tick", g("ui_tick", 1), rate=1.2)

# ---- the title: a rise into it, its letters ticking in, a stamp on each line, the chips and the play mark
S.hit(tt + 0.12, "rise_short", g("rise_short", 0))
S.ticks(tt + 0.12, tt + 0.12 + 0.26, 8, "ui_tick", g("ui_tick", 3), 0.9, 1.5)
S.hit(tt + 0.55, "impact_small", g("impact_small", -2), rate=0.9)
S.ticks(bm + 0.06, bm + 0.06 + 0.17, 6, "ui_tick", g("ui_tick", 3), 1.0, 1.6)
S.hit(bm + 0.5, "impact_small", g("impact_small", -2), rate=0.8)
S.hit(free2, "ui_pop", g("ui_pop", 2), pan=-0.1)
S.hit(free2 + 0.02, "ui_blip", g("ui_blip", -1), rate=1.02)
S.hit(open2 - 0.05, "ui_pop", g("ui_pop", 2), rate=0.9, pan=0.1)
S.hit(open2 - 0.03, "ui_confirm", g("ui_confirm", -2))
S.hit(video, "ui_blip", g("ui_blip", 0), rate=0.857)
S.hit(video + 0.02, "ui_tick", g("ui_tick", 3))

# ---- the fog rolls back; the subscribe graphic (the kit's own cues: scenes/main.ts calls subscribe() from sub0)
S.hit(fog_back - 0.1, "descent_whoosh", g("descent_whoosh", -2))
for dt, name, db in [(0.02, "whoosh_soft", -24), (0.9, "mouse_click", -18), (0.92, "ui_blip", -22), (1.45, "mouse_click", -19), (1.47, "confirm_chime", -21)]:
    S.hit(sub0 + dt, name, db)
S.hit(sub1 + 0.1, "whoosh_soft", g("whoosh_soft", -1), rate=1.15)

# ---- the loop: the grid slips off the table again (the first frame's calibration), a riser that ends on the end of the file; frame 0's thump is its release
for k in range(4):
    S.hit(E - 1.25 + 0.13 * k, "ui_tick", g("ui_tick", 1), rate=1.1 - 0.06 * k, pan=-0.3 + 0.2 * k)
S.hit(E - 0.015, "rise_mid", g("rise_mid", 6))
S.hit(E - 0.015, "rise_tone", g("rise_tone", 3))                                  # a mid-range tone under the (all high-end) riser: it reaches a phone and leads into the thump at 0.02

# ---- RESOUND 21 Dec 2026 (the owner's order: fewer, better effects; RUNBOOK section 18). Everything above is the original sheet (out/resound/dense/sfx_cues.dense.py); only these cues stay.
# analysis/sfx_sparse.py alone also keeps 13 hits, but it ranks every whoosh above an impact and cannot see meaning: it dropped the reveal, THE CATCH and the subscribe chime for five weaker
# transitions (out/resound/profile_asis.json). One hit per beat that matters; the music's own risers and drops carry the rest.
SIGNATURE = "impact_small"              # the piece's landing hit: the fire brush, the PC icon on the music's drop, the title
_keep = [(0.02, "thump"),               # the hook, and the release of the loop's riser
         (3.90, "descent_whoosh"),      # the fog closes over the map
         (5.12, "impact_medium"),       # the fog parts: the reveal
         (6.39, "impact_small"),        # the fire brush lands
         (9.54, "refraction_swoosh"),   # the templates
         (13.24, "thump"),              # the castle lands on the map
         (14.76, "thunk_stamp"),        # the black cutout stamps over it
         (16.17, "power_down"),         # the table goes dark: THE CATCH
         (20.20, "impact_small"),       # the PC icon lands on the music's drop
         (21.78, "impact_small"),       # the title
         (24.69, "descent_whoosh"),     # the fog rolls back for the subscribe card
         (26.61, "confirm_chime"),      # subscribed: the end-card sound
         (E - 0.015, "rise_mid"),       # the riser into frame 0's thump (the loop)
         (4.56, "heartbeat"), (6.34, "spark_sizzle"), (7.53, "bubble_stream")]   # the three textures
if globals().get("CUES") is not None and not globals().get("DENSE"):
    CUES[:] = [c for c in CUES if c["mode"] == "bed" or any(c["name"] == n and abs(c["t"] - t) < 0.02 for t, n in _keep)]
