# The sound cue sheet of the Ladybird Short (analysis/sfx_mix.py runs it with cue, bed, typing, LY, DUR, EP in scope; short_mix.py is the mixer that renders it).
# The sound of the world is CONCRETE AND FORMWORK: slabs slam in (hull_knock + block_thud bodies, heavy_stamp / thunk_stamp on every stamp and plate, and since the sound review
# a block_break CRACK on top of the hero hits: the bodies are 95 % below 250 Hz, a phone plays the crack), typed keys for the headline, an odometer of ticks for the star counter,
# locks clicking shut, a rising alarm for the hostile page, the walls of the sealed cell closing, the subscribe card's own clicks and a riser that ends at the end of the piece
# so that the hit of frame 0 is its release (the loop).
# EVERY time below comes from data/events.json (node tools/dump_events.mjs: tl.ts, the plate's own timeline) or data/lyrics.json: a moved picture event moves its sound.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_EP = Path(EP)
_cat = json.loads((_EP.parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items() if k != "room_tone"})
EV = json.loads((_EP / "data" / "events.json").read_text(encoding="utf-8"))
T, BEATS, ROOMS, PUSH = EV["T"], {b["id"]: b for b in EV["beats"]}, EV["rooms"], EV["pushes"]
E = DUR
assert abs(float(EV["E"]) - DUR) < 0.03, "data/events.json and data/audio.json disagree on the duration: run node tools/dump_events.mjs"
g = lambda n, d=0.0: _cat[n]["gain_db"] + d
bs = S.beats
P = bs[1] - bs[0] if len(bs) > 1 else 0.5556

# ---- 0: the bed and the opening hit (frame 0 has sound: the hit is the release of the riser that ends the loop)
bed("room_tone", 0.0, DUR, g("room_tone", 2))
S.hit(0.02, "impact_medium", g("impact_medium", 1), rate=0.95)
S.hit(0.02, "hull_knock", g("hull_knock", 5), rate=0.9)
S.hit(0.03, "thunk_stamp", g("thunk_stamp", -1), rate=0.9)
S.hit(0.02, "block_break", -2.5, take=2, length=0.15, fade=0.06)        # the grab a phone can play (ABSOLUTE dB, the takes are peak-normalised); it ends at 0.17 s, before 'What' (0.18); -2.5 dB keeps the 0-150 ms phone band within about 12 dB of 'What'

# ---- 1: the hook: the question is TYPED (a key per letter, on the word the letter belongs to); the poster inverts on 'turns' and the red band is slammed behind HOSTILE?
HK = EV["hk"]
LENS = [4, 2, 1, 7, 5, 8]
k = 0
for i, (a, b) in enumerate(zip(HK["start"], HK["end"])):
    a = max(a, 0.05)
    n = LENS[i]
    for j in range(n):
        tj = a + (b - a - 0.05) * (j + 0.4) / n
        S.hit(tj, "key_mech", g("key_mech", 6), rate=[1.0, 0.94, 1.07, 0.98, 1.04][k % 5], pan=-0.2 + 0.1 * (k % 5))     # +4 dB: the keys were 27 dB under the voice; the mixer's per-word budget keeps them out of the syllables
        k += 1
S.hit(T["hostile"] - 0.28, "whoosh_fast", g("whoosh_fast", -3), rate=0.9)
S.hit(T["hostile"] + 0.03, "hull_knock", g("hull_knock", 3), rate=0.85)
S.hit(T["hostile"] + 0.03, "thunk_stamp", g("thunk_stamp", 0), rate=0.9)
S.hit(T["hostile"] + 0.03, "block_break", -11.0, take=1, length=0.12, fade=0.05)   # the slam of the stake word, with a crack a phone can play (hero bus by name)
S.hit(T["hostile"] + 0.05, "ui_error", g("ui_error", -3), rate=0.8)
# the poster inverts on "turns": boards slam across, a body on the settle
S.hit(T["hook2"] + 0.12, "whoosh_sub", g("whoosh_sub", 0), rate=1.1)
S.hit(T["hook2"] + 0.44, "hull_knock", g("hull_knock", 1), rate=1.0)
S.hit(T["hook2"] + 0.44, "block_thud", g("block_thud", -2), rate=1.05)

# ---- 2: the card (a browser window): boards slam across (a whoosh, a slam at the settle), the window drops, the name types in on 'Ladybird', FREE stamps on 'free'
B = BEATS["card"]
S.hit(B["t0"] + 0.20, "whoosh_sub", g("whoosh_sub", 1))
S.hit(B["t0"] + 0.50, "hull_knock", g("hull_knock", 2), rate=0.95)
for j in range(4):
    S.hit(B["t0"] + 0.05 + j * 0.11, "block_thud", g("block_thud", -4), rate=1.1 - 0.05 * j, pan=-0.3 + 0.2 * j)
S.hit(B["t0"] + 0.62, "heavy_stamp", g("heavy_stamp", -1))
S.hit(B["t0"] + 0.62, "thunk_stamp", g("thunk_stamp", -2), rate=0.9)
for j in range(11):
    S.hit(T["url"] + 0.05 + j * 0.045, "key_click", g("key_click", 4), rate=0.95 + 0.02 * (j % 4), pan=-0.3)
S.hit(T["name"], "impact_small", g("impact_small", 1), rate=0.9)
S.hit(T["name"] + 0.02, "hull_knock", g("hull_knock", 0), rate=0.85)
S.hit(T["free"] - 0.02, "ui_pop", g("ui_pop", 4), rate=1.1, pan=-0.2)
S.hit(T["free"] - 0.02, "thunk_stamp", g("thunk_stamp", -4), rate=1.1)

# ---- 2a: the docs quote: a pour from below; its four lines slam in on 'designed' / 'for' / 'that' / 'its', HOSTILE is red from the start, ITS DOCS SAY is stamped on 'docs'
B = BEATS["docs"]
S.hit(B["t0"] + 0.10, "whoosh_sub", g("whoosh_sub", 1), rate=1.1)
for j, tq in enumerate((T["q0"], T["q1"], T["q2"], T["q3"])):
    soft = -4 if j == 3 else 0                # the last line lands on the 0.2 s word 'its'
    S.hit(tq + 0.04, "thunk_stamp", g("thunk_stamp", -1 + soft), rate=1.05 - 0.06 * j, pan=-0.2 + 0.15 * j)
    S.hit(tq + 0.04, "block_thud", g("block_thud", -3 + soft), rate=1.0 - 0.05 * j)
S.hit(T["qDocs"] + 0.02, "ui_pop", g("ui_pop", 3), rate=0.9, pan=0.2)
S.hit(T["qDocs"] + 0.04, "ui_error", g("ui_error", -4), rate=0.75)

# ---- 2b: the stats slab: an orange flood with a hit, the licence ringed on 'source', the star number rolls and lands and is ringed, NON-PROFIT stamped
B = BEATS["stats"]
for i in range(26):                      # the odometer of the stars
    u = (i + 0.5) / 26
    S.hit(T["cnt0"] + (T["cnt1"] - T["cnt0"]) * (1 - (1 - u) ** (1 / 3)), "ticker_tick", g("ticker_tick", 0), rate=0.85 + 0.7 * u)
S.hit(T["cnt1"], "rise_mid", g("rise_mid", 2))
S.hit(T["cnt1"], "heavy_stamp", g("heavy_stamp", 1))
S.hit(T["cnt1"], "hull_knock", g("hull_knock", 4), rate=0.95)
S.hit(T["cnt1"] + 0.03, "ui_ping", g("ui_ping", -2), rate=1.2)
S.hit(B["t0"] + 0.32, "rise_short", g("rise_short", 0))          # the build ends where the tape arrives
S.hit(B["t0"] + 0.20, "whoosh_fast", g("whoosh_fast", -2), rate=0.95, pan=-0.2)   # the tape's swipe, loudest mid-way
S.hit(B["t0"] + 0.32, "impact_medium", g("impact_medium", 0))
S.hit(B["t0"] + 0.32, "hull_knock", g("hull_knock", 3), rate=0.9)
S.hit(B["t0"] + 0.44, "ui_blip", g("ui_blip", 1), rate=1.3)
S.hit(T["ringLic"], "whoosh_soft", g("whoosh_soft", -4), rate=1.5, pan=-0.2)
S.hit(T["ringLic"] + 0.36, "ui_tick", g("ui_tick", -1), rate=1.2)
S.hit(T["ringStar"], "whoosh_soft", g("whoosh_soft", -9), rate=1.6, pan=0.2)
S.hit(T["ringStar"] + 0.36, "ui_tick", g("ui_tick", -1), rate=1.3)
S.hit(T["npStamp"] + 0.13, "heavy_stamp", g("heavy_stamp", 2))
S.hit(T["npStamp"] + 0.13, "hull_knock", g("hull_knock", 3), rate=0.9)
S.hit(T["npStamp"] + 0.14, "thunk_stamp", g("thunk_stamp", 0))

# ---- 3: the rooms: boards slam in, then twelve slabs slam into the grid in a diagonal wave (a thud each, a low knock on the diagonal), a sweep of ticks
B = BEATS["rooms"]
S.hit(B["t0"] + 0.20, "whoosh_sub", g("whoosh_sub", 0))
S.hit(B["t0"] + 0.50, "hull_knock", g("hull_knock", 1), rate=0.9)
for i, ta in enumerate(ROOMS):
    r, c = divmod(i, 3)
    q = -4 if r >= 2 else 0                  # the last rows land on the 0.1 s word 'in': softer
    S.hit(ta + 0.12, "block_thud", g("block_thud", 1 + q), rate=[1.08, 1.0, 0.92][c] - 0.03 * r, pan=[-0.35, 0.0, 0.35][c])
    if (r + c) % 2 == 0:
        S.hit(ta + 0.12, "hull_knock", g("hull_knock", -3 + q), rate=0.9 + 0.05 * c)
S.hit(ROOMS[-1] - 0.06, "heavy_stamp", g("heavy_stamp", -3), rate=1.1)         # the grid is complete: on 'run' (9.31-9.56), not on the 0.1 s word 'in' that follows
sw0 = T["roomsGo"] + 1.0
for j, tt in enumerate(b for b in bs if sw0 <= b <= BEATS["lock"]["t0"] - 0.12):   # the sweep through the rooms ticks on the beat only (a tick on a short word costs the word)
    S.hit(tt, "ui_tick", g("ui_tick", -4), rate=0.95 + 0.06 * (j % 4), pan=-0.3 + 0.3 * (j % 3))

# ---- 3b: lights out on "sandboxed" (a power-down and a thump on the blink), a lock clicks shut on every room in a wave
B = BEATS["lock"]
S.hit(B["t0"] - 0.02, "power_down", g("power_down", -1))
S.hit(B["t0"] + 0.06, "thump", g("thump", 1), rate=0.9)
S.hit(B["t0"] + 0.06, "hull_knock", g("hull_knock", 2), rate=0.85)
for i in range(12):
    r, c = divmod(i, 3)
    S.hit(B["t0"] + 0.34 + c * 0.05 + r * 0.04, "mouse_click", g("mouse_click", 1 + (((i * 3) % 4) - 1.5) * 0.7), rate=0.95 + 0.03 * ((i * 7) % 5), pan=[-0.35, 0.0, 0.35][c])   # (i * 5) % 5 was always 0: twelve identical clicks
S.hit(B["t0"] + 0.34 + 2 * 0.05 + 3 * 0.04 + 0.06, "vcr_clunk", g("vcr_clunk", -2), rate=1.1)
for tw in (T["lockW0"], T["lockW1"]):   # two more seal waves on the beat grid: the walls thicken, the padlocks pulse
    S.hit(tw, "block_thud", g("block_thud", -2), rate=0.9)
    S.hit(tw, "mouse_click", g("mouse_click", -3), rate=1.1)

# ---- 4a: the alarm: a red flood on the beat, one room turns hostile on the word, swells on 'takes', names its renderer; the alarm pulses rise and the camera dives into the room
B = BEATS["alarm"]
S.hit(B["t0"] - 0.02, "impact_medium", g("impact_medium", 0), rate=0.9)
S.hit(B["t0"] - 0.02, "hull_knock", g("hull_knock", 2), rate=0.8)                # body for the hit: 110-650 Hz that a phone can play
S.hit(B["t0"] - 0.02, "block_thud", g("block_thud", 0), rate=0.85)
S.hit(B["t0"], "ui_error", g("ui_error", -1), rate=0.7)
S.hit(T["wHostile"], "ui_error", g("ui_error", 0), rate=0.75)
S.hit(T["wHostile"], "impact_medium", g("impact_medium", -1), rate=0.9)
S.hit(T["wHostile"], "hull_knock", g("hull_knock", 1), rate=0.85)
S.hit(T["wHostile"] + 0.02, "sub_drop", g("sub_drop", 1))
S.hit(T["takes"] + 0.04, "hull_knock", g("hull_knock", 1), rate=0.8)
S.hit(T["renderer"] + 0.0, "ui_pop", g("ui_pop", 0), rate=0.9, pan=0.1)
nclose = BEATS["close"]["t0"]
S.hit(nclose, "rise_tone", g("rise_tone", -1))
S.hit(nclose, "rise_noise", g("rise_noise", -7))
S.hit(nclose - 0.06, "whoosh_sub", g("whoosh_sub", 2), rate=1.15)          # the dive peaks as the room fills the frame
al = [b for b in bs if B["t0"] + 0.25 <= b < nclose - 0.2]
for j, b in enumerate(al):
    S.hit(b, "ui_error", g("ui_error", -5 + min(j, 3)), rate=0.8 + 0.08 * j)

# ---- 4b: the close-up (the room arrives from the dive with a hit); three pushes ON the beat (a creak of wind-up, a whip out, a knock where the reach stops at the wall, a buzz: BLOCKED); the third cracks the wall; the verdict is stamped
B = BEATS["close"]
S.hit(B["t0"], "impact_medium", g("impact_medium", 1), length=0.8, fade=0.25)         # the tails (1.0 s / 1.4 s) ran into 'as' (14.44): trimmed
S.hit(B["t0"], "hull_knock", g("hull_knock", 2), rate=0.85)
S.hit(B["t0"] + 0.02, "sub_drop", g("sub_drop", 2), length=0.7, fade=0.3)
for i, p in enumerate(PUSH):
    S.hit(p - 0.2, "whoosh_soft", g("whoosh_soft", -10), rate=0.8, pan=-0.2)
    S.hit(p - 0.06, "whoosh_fast", g("whoosh_fast", -7), rate=1.1 + 0.08 * i, pan=-0.2)
    S.hit(p - 0.01, "hull_knock", g("hull_knock", 3), rate=1.0 - 0.06 * i, pan=0.1)
    S.hit(p - 0.01, "block_thud", g("block_thud", 1), rate=0.95 - 0.05 * i)
    S.hit(p, "spark_zip", g("spark_zip", -5), rate=1.0 + 0.1 * i, pan=0.25)
    S.hit(p + 0.03, "ui_error", g("ui_error", -4), rate=0.7 + 0.05 * i)
S.hit(PUSH[2] + 0.01, "impact_small", g("impact_small", 0), rate=1.3)
S.hit(T["stampLP"] + 0.13, "heavy_stamp", g("heavy_stamp", 3))
S.hit(T["stampLP"] + 0.13, "hull_knock", g("hull_knock", 4), rate=0.85)
S.hit(T["stampLP"] + 0.14, "thunk_stamp", g("thunk_stamp", 0))

# ---- 5: the helper: a pour from below; the renderer room slams in, a photo lands in its page, the decoder appears in the page, bytes run to it; it SPLITS OFF the room; the cell opens a dark world (a circle), four walls slam, a lock, a stamp
B = BEATS["pipe"]
S.hit(B["t0"] + 0.12, "whoosh_sub", g("whoosh_sub", 1))
S.hit(T["pipeRoom"] + 0.22, "hull_knock", g("hull_knock", 1), rate=0.9)
S.hit(T["pipeRoom"] + 0.22, "block_thud", g("block_thud", 1), rate=0.95)
S.hit(T["pipePhoto"] + 0.10, "paper_slap", g("paper_slap", 2))
S.hit(T["pipeCell"] + 0.10, "heavy_stamp", g("heavy_stamp", -2), rate=1.05, length=0.5, fade=0.2)    # its tail ran into the 0.16 s word 'is' (17.64)
S.hit(T["pipeCell"] + 0.10, "lens_clink", g("lens_clink", 3), rate=1.1)
S.hit(T["pipeBits"], "data_stream", g("data_stream", 3), pan=0.1, length=0.5, fade=0.2)
for j in range(7):
    S.hit(T["pipeBits"] + 0.04 + j * 0.055, "ui_tick", g("ui_tick", 0), rate=0.9 + 0.05 * j, pan=0.2)
S.hit(T["split"] + 0.02, "whoosh_sub", g("whoosh_sub", 0), rate=1.2)
S.hit(T["split"] + 0.22, "vcr_clunk", g("vcr_clunk", 1), rate=1.1)
S.hit(T["split"] + 0.22, "hull_knock", g("hull_knock", 2), rate=0.95)
B = BEATS["seal"]
S.hit(B["t0"] + 0.02, "thump", g("thump", 1), rate=1.0)
S.hit(B["t0"] + 0.02, "whoosh_sub", g("whoosh_sub", 1), rate=0.9)
for i in range(4):
    S.hit(B["t0"] + 0.12 + i * 0.07 + 0.16, "hull_knock", g("hull_knock", 3), rate=1.0 - 0.05 * i, pan=[0.0, 0.3, 0.0, -0.3][i])
    S.hit(B["t0"] + 0.12 + i * 0.07 + 0.16, "block_thud", g("block_thud", 1), rate=0.95 - 0.04 * i, pan=[0.0, 0.3, 0.0, -0.3][i])
S.hit(B["t0"] + 0.60, "vcr_clunk", g("vcr_clunk", 3), rate=1.0)
S.hit(B["t0"] + 0.64, "mouse_click", g("mouse_click", 3), rate=0.9)
S.hit(T["sandboxed4"] + 0.15, "heavy_stamp", g("heavy_stamp", 3))
S.hit(T["sandboxed4"] + 0.15, "hull_knock", g("hull_knock", 3), rate=0.85)
S.hit(T["sandboxed4"] + 0.16, "thunk_stamp", g("thunk_stamp", 0))

# ---- 6: the catch: a caution flood, THE CATCH pops, the platforms pop, ALPHA slams in letter by letter ON the word 'alpha'; two plates of the project's own words slam in, a red cross stamps on each
B = BEATS["alpha"]
S.hit(B["t0"] - 0.02, "rise_short", g("rise_short", 0))
S.hit(B["t0"], "impact_medium", g("impact_medium", 1), rate=0.9)
S.hit(B["t0"], "hull_knock", g("hull_knock", 3), rate=0.85)
S.hit(T["catchPop"] + 0.08, "thunk_stamp", g("thunk_stamp", -4), rate=1.2)          # the chip pops on 'catch', not on the 0.1 s word 'The'
S.hit(T["platforms"] + 0.10, "ui_pop", g("ui_pop", 0), rate=1.0, pan=-0.2)
S.hit(T["platforms"] + 0.18, "ui_pop", g("ui_pop", 0), rate=1.12, pan=0.2)
for i in range(5):
    S.hit(T["alphaIn"] + i * 0.06 + 0.12, "thunk_stamp", g("thunk_stamp", -4), rate=1.1 - 0.06 * i, pan=-0.3 + 0.15 * i)
S.hit(T["alphaIn"] + 4 * 0.06 + 0.14, "heavy_stamp", g("heavy_stamp", 0))
S.hit(T["alphaIn"] + 4 * 0.06 + 0.14, "hull_knock", g("hull_knock", 1), rate=0.85)
B = BEATS["some"]
S.hit(B["t0"] + 0.05, "whoosh_sub", g("whoosh_sub", 0))
S.hit(B["t0"] + 0.14 + 0.20, "heavy_stamp", g("heavy_stamp", 0))
S.hit(B["t0"] + 0.14 + 0.20, "hull_knock", g("hull_knock", 1), rate=0.95)
S.hit(T["wont"] + 0.14, "thunk_stamp", g("thunk_stamp", 1), rate=0.95)
S.hit(T["wont"] + 0.15, "ui_error", g("ui_error", -3), rate=0.8)
B = BEATS["nopro"]
S.hit(B["t0"] + 0.02, "whoosh_sub", g("whoosh_sub", 0), rate=0.95)
for i in range(5):                       # the rows of the plate flip one after the other (a split-flap): a click and a thud each, a stamp on the last
    S.hit(B["t0"] + i * 0.05 + 0.09, "mouse_click", g("mouse_click", 0), rate=0.95 + 0.04 * i, pan=-0.2 + 0.1 * i)
    S.hit(B["t0"] + i * 0.05 + 0.09, "block_thud", g("block_thud", -4), rate=1.05 - 0.04 * i)
S.hit(B["t0"] + 0.38, "heavy_stamp", g("heavy_stamp", 0), rate=0.95)          # the last row has flipped (24.69): on 'makers', not on the 0.13 s word 'its'
S.hit(B["t0"] + 0.38, "hull_knock", g("hull_knock", 1), rate=0.9)
S.hit(T["promises"] + 0.14, "thunk_stamp", g("thunk_stamp", 1), rate=0.9)
S.hit(T["promises"] + 0.15, "ui_error", g("ui_error", -3), rate=0.75)

# ---- 7: the question: an orange flood and a rising build into it, one slam per line of the poster; the end card's clicks; the riser into the loop
B = BEATS["ask"]
S.hit(B["t0"] + 0.34, "rise_short", g("rise_short", 1))
S.hit(B["t0"] + 0.18, "whoosh_fast", g("whoosh_fast", -2), rate=0.9, pan=0.25)   # the tape swipes in from the right
S.hit(B["t0"] + 0.34, "impact_medium", g("impact_medium", 0), rate=0.95)
S.hit(B["t0"] + 0.34, "hull_knock", g("hull_knock", 1), rate=0.85)
S.hit(B["t0"] + 0.34, "thunk_stamp", g("thunk_stamp", -2), rate=0.8)
for i, key in enumerate(("would", "try", "alpha7", "browser")):
    S.hit(T[key] - 0.12 + 0.14, "thunk_stamp", g("thunk_stamp", -2), rate=[1.0, 1.06, 0.94, 0.88][i], pan=-0.2 + 0.1 * i)
    S.hit(T[key] - 0.12 + 0.14, "hull_knock", g("hull_knock", -5), rate=[1.0, 0.95, 0.9, 0.82][i])
S.hit(T["browser"] + 0.04, "heavy_stamp", g("heavy_stamp", 1))
# the second question: the tape again (from the left), a slam per line, the labels pop in as a wave of soft ticks, the cursor picks one
B = BEATS["ask2"]
S.hit(B["t0"] + 0.30, "rise_short", g("rise_short", 1))
S.hit(B["t0"] + 0.16, "whoosh_fast", g("whoosh_fast", -2), rate=1.0, pan=-0.25)
S.hit(B["t0"] + 0.30, "impact_small", g("impact_small", 0), rate=0.95)
S.hit(B["t0"] + 0.30, "hull_knock", g("hull_knock", 0), rate=0.9)
for i, key in enumerate(("which", "would8", "open8")):
    S.hit(T[key] - 0.12 + 0.14, "thunk_stamp", g("thunk_stamp", -2), rate=[1.0, 0.95, 0.88][i], pan=-0.15 + 0.1 * i)
    S.hit(T[key] - 0.12 + 0.14, "hull_knock", g("hull_knock", -5), rate=[1.0, 0.92, 0.84][i])
for i in range(0, 12, 2):                # the labels land in the same diagonal wave as the rooms did: every other one is heard
    r, cc = divmod(i, 3)
    S.hit(T["which"] + 0.06 + (r * 1.0 + cc * 0.8) * 0.05 + 0.10, "ui_tick", g("ui_tick", -5), rate=1.05 + 0.04 * i / 2, pan=-0.3 + 0.3 * cc)
S.hit(T["first"] + 0.04, "mouse_click", g("mouse_click", -2), rate=1.0)
S.hit(T["first"] + 0.05, "ui_pop", g("ui_pop", 0), rate=1.2, pan=0.2)
B = BEATS["end"]
S.hit(B["t0"] + 0.04, "thump", g("thump", 0), rate=0.95)
S.hit(B["t0"] + 0.10, "whoosh_soft", g("whoosh_soft", 0), rate=0.9)
K = T["subK"]
for dt, name, db in [(0.02, "whoosh_soft", -24), (0.9, "mouse_click", -18), (0.92, "ui_blip", -22), (1.45, "mouse_click", -19), (1.47, "confirm_chime", -21)]:
    S.hit(T["sub0"] + dt / K, name, db)
S.hit(E - 0.52, "whoosh_soft", g("whoosh_soft", -1), rate=1.1)
tb0, tb1 = E - 1.75, E - 0.62            # the end headline is typed away (17 characters, accelerating): a key click per deleted character
for j in range(1, 18):
    S.hit(tb0 + (tb1 - tb0) * (j / 17) ** 0.5, "key_click", g("key_click", 1), rate=0.9 + 0.012 * j, pan=-0.2)
S.hit(E - 0.05, "rise_mid", g("rise_mid", 16))                    # the riser that the hit of frame 0 releases (sound review S7: +4 dB, it is on the hero bus by time): audible as a build into the loop
S.hit(E - 0.05, "rise_noise", g("rise_noise", 10))

# ---- the crack layer (sound review S1): the slab / impact takes keep 78-99 % of their energy below 250 Hz, which a phone does not play; block_break (a crunch, 48 % of its first 150 ms above 250 Hz,
# on the hero bus by name; ABSOLUTE dB: the takes are peak-normalised) goes on every hero hit (impact_*, heavy_stamp) except the ones that land on the first phoneme of a thin word: 'Open' 5.81,
# 'run' 9.35, 'possible' 15.21 (the /s/), 'decoding' 16.97 (its tail runs into 'is') and 'Would' 27.36; the frame-0 and 'hostile' slams have their own crack above. The 0.1 s word 'a' (11.64) gets
# its crack 50 ms later, on 'hostile'. The slabs of the rooms (9.2-9.5, on 'sites run in') get a soft one on the first four of every other slab: the later ones would cover 'in'.
_NO_CRACK = (5.81, 9.35, 15.21, 16.97, 27.36)
_CR_SHIFT = {11.69: 0.05}
_CR_OWN = (0.02, T["hostile"] + 0.03)
_CR_HT = sorted({round(c["t"], 2) for c in list(S.cues) if c["name"] in ("impact_medium", "impact_small", "heavy_stamp")})
_CR_DONE, _CR_N = [], 0                     # (the sheet runs in the mixer's namespace: `_n` is its own per-name counter)
for t_ in _CR_HT:
    if any(abs(t_ - x) < 0.04 for x in _NO_CRACK + _CR_OWN) or (_CR_DONE and t_ - _CR_DONE[-1] < 0.06):
        continue
    _CR_DONE.append(t_)
    S.hit(t_ + _CR_SHIFT.get(t_, 0.0), "block_break", -11.0, take=(_CR_N % 3) + 1, length=0.15, fade=0.06)
    _CR_N += 1
for i in (0, 3, 4, 5):                       # four slabs of the wave, 55-70 ms apart (9.21, 9.28, 9.34, 9.39); the later slabs would cover 'in'
    S.hit(ROOMS[i] + 0.12, "block_break", -15.0, take=i % 3 + 1, length=0.1, fade=0.05, pan=[-0.35, 0.0, 0.35][i % 3])

# ---- RE-SOUND 22 Dec 2026 (RUNBOOK section 18, DAILY-ADDENDUM-sound.md section 3): fewer, better effects. Everything above is the shipped sheet (kept as sfx_cues.dense.py), unchanged.
# The sparse profile (analysis/sfx_sparse.py) allows 15 hits in this Short (28 a minute at most) and chooses among equally ranked cues by level and distance to the beat, which cannot see meaning: it kept 7 cracks and 8
# whooshes and dropped THE CATCH (the ALPHA slam), the key number (the stars landing) and the riser into the loop. RESOUND_KEEP is the list of hits that survive: the profile's own result
# (out/resound/scratch/plan_dump.py) with three swaps, each a structural cue in for a worse one out; no cue is added, nothing is made louder. Beds and textures are left to the profile.
#   in : block_break 20.94  the ALPHA slam, THE CATCH (the Short's thesis)       out: whoosh_fast 28.86  the second question's tape swipe (the same gesture as 27.20)
#        block_break  6.54  the star number lands (the key number of the slab)    out: whoosh_soft 30.90  the end card's swipe-in (33.43 and the riser cover the end)
#        rise_mid    33.90  the riser into the loop that the hit of frame 0 releases   out: whoosh_soft 33.43  the end headline's swipe (the riser fills the same second)
# block_break is the sound this Short is built around (the crack on every slab slam): declared, so the 3 a minute limit of one sound does not apply to it.
SIGNATURE = "block_break"
RESOUND_KEEP = [
    (0.02, "block_break"), (1.29, "block_break"),                                  # the hook: frame 0 (the loop's release), the HOSTILE? slam
    (2.06, "whoosh_sub"),                                                           # the card: boards slam across
    (5.69, "whoosh_fast"), (6.54, "block_break"),                                   # the stats slab: the tape, the star number lands
    (11.29, "block_break"),                                                         # the alarm: the red flood
    (13.47, "whoosh_sub"), (13.53, "block_break"),                                  # the dive into the room, its arrival
    (16.35, "whoosh_sub"), (19.09, "block_break"),                                  # the helper: the pour, the SANDBOXED stamp
    (20.94, "block_break"), (24.69, "block_break"),                                 # THE CATCH: ALPHA, ITS MAKERS make no promises
    (27.20, "whoosh_fast"), (28.38, "block_break"),                                 # the question
    (33.90, "rise_mid"),                                                            # the riser into the loop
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
