# The sound cue sheet of the Meshtastic Short (analysis/sfx_mix.py runs it with cue, bed, typing, LY, DUR, EP in scope).
# The sound of the world is a ticket office: a punch that thunks and clicks, paper that slides and slaps, a gate that clacks, a station chime, a rubber stamp.
# Every sound sits on something scenes/main.ts draws, on its SETTLE (the landing of a hop, the last frame of a flip, the thunk of a plate), and the times
# below are the SAME rules as the plate's build(): bs[k] = the k-th beat of the 152 bpm grid (data/audio.json), nb(x) = the beat nearest to a word's time x.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items() if k != "room_tone"})   # the catalogue's placement modes (raw / end / peak): without them every roll is trimmed to its first half-peak
# mix balance: the voice must stay >= 10 dB over the music; ticks, clicks and chimes sit under it, the world's thunks are the loudest sounds of the bed
BOOST = {}
g = lambda n, d=0.0: _cat[n]["gain_db"] + d + BOOST.get(n, 0)
bs = S.beats
P = bs[1] - bs[0]
E = DUR
nb = lambda x: min(bs, key=lambda b: abs(b - x))
L0, L1, L2, L3, L4, L5 = "Three hops", "That's Meshtastic", "Every repeat", "Why not seven", "The catch", "Full video"
t = S.t

# ---- the times (the plate's build(): the same words, the same beats)
fl = 0.30                                              # one flight per beat in the hook
h1, h2, h3, h4, stop1 = bs[1], bs[2], bs[3], bs[4], bs[5]
title = nb(t(L1, "thats"))
free, opn, gpl, radios = nb(t(L1, "free")), nb(t(L1, "software")), nb(t(L1, "lets")), nb(t(L1, "radios"))
bub0 = radios
b1 = nb(t(L1, "pass"))
b_hops = [b1 + i * P for i in range(5)]               # the message passes A-B-C-D-E-F
no_net, no_cell = nb(t(L1, "internet")), nb(t(L1, "cell"))
plate_out = t(L1, "service") + 0.01
bub_back = plate_out + 0.15
coin = nb(t(L2, "every"))
g0 = max(bub_back + 0.3, coin - 0.4)
m1, m2, m3, m4 = nb(t(L2, "repeat")), nb(t(L2, "limit")), nb(t(L2, "zero")), nb(t(L2, "no"))
stop2 = m4 + P
why, seven, docs = nb(t(L3, "why")), nb(t(L3, "seven")), nb(t(L3, "docs"))
board_out, real = nb(t(L3, "advice")), nb(t(L3, "really") - 0.1)
catch, key_in, lock_open = nb(t(L4, "catch") - 0.05), nb(t(L4, "default")), nb(t(L4, "published") + 0.2)
anyone = nb(t(L4, "anyone"))
cta = nb(t(L5, "full"))
reset = [b for b in bs if b <= E - 1.05][-1]
sub0 = t(L5, "subscribe") - 0.9
sub1 = t(L5, "day", end=True) + 0.1

bed("room_tone", 0.0, DUR, g("room_tone", 1))


def punch(tl, k, pan=0.0, db=0.0):
    """a station punches a cell: the thunk, the snick of the die and the paper that falls out"""
    S.hit(tl, "thunk_stamp", g("thunk_stamp", 1 + db), rate=[0.92, 1.0, 1.1][k], pan=pan)
    S.hit(tl, "scissor_snip", g("scissor_snip", 1 + db), rate=1.45, take=k % 3 + 1, pan=pan)
    S.hit(tl + 0.03, "ui_click", g("ui_click", 4 + db), rate=1.0 + 0.12 * k, pan=pan)
    S.hit(tl + 0.09, "soft_tap", g("soft_tap", 1 + db), rate=1.5 + 0.1 * k, pan=pan * -1)    # the chad lands
    S.hit(tl + 0.0, "radar_blip", g("radar_blip", -2 + db), rate=0.9 + 0.12 * k, pan=pan * 0.5)   # the station repeats it


def hop(t1, dur, db=0.0, rate=1.8, pan=0.0):
    """the flight of the ticket (or the bubble): a short airy pass whose peak is in the middle of the flight"""
    S.hit(t1 - dur / 2, "whoosh_soft", g("whoosh_soft", -1 + db), rate=rate, pan=pan)


def flip(tl, db=0.0, rate=1.0, pan=0.0):
    """the coin lands (its last bounce): a bright little ring"""
    S.hit(tl, "lens_clink", g("lens_clink", 1 + db), rate=rate, pan=pan)
    S.hit(tl - 0.12, "card_flip", g("card_flip", 0 + db), rate=0.85 * rate, pan=pan)


# ---- 0: the loop's first downbeat: the origin transmits, the coin pops, the wound-up ticket is let go
S.hit(0.0, "thump", g("thump", -4), rate=1.0)
S.hit(0.2, "radar_blip", g("radar_blip", 1), rate=0.8, pan=-0.1)
S.hit(0.2, "thunk_stamp", g("thunk_stamp", -3), rate=0.8)
S.hit(h1 - fl - 0.04, "ui_swipe", g("ui_swipe", 3), rate=1.1)            # the spring uncoils into the first flight

# ---- the hook: "Three hops." one flight per beat, three punches on the beats (each lands with a REPEAT -1 chip), the fourth hop lands dead (nobody repeats it), the STOP
for k, th in enumerate((h1, h2, h3)):
    hop(th, fl, db=1, rate=1.7 + 0.1 * k, pan=-0.1 + 0.1 * k)
    punch(th, k, pan=-0.1 + 0.1 * k)
    flip(th + 0.1, db=-1 - 0.5 * k, rate=1.0 - 0.1 * k, pan=0.15)
    S.hit(th + 0.08, "ui_pop", g("ui_pop", -1), rate=1.25 - 0.1 * k, pan=0.3)   # the REPEAT -1 chip
hop(h4, fl, db=0, rate=1.55, pan=0.1)
S.hit(h4, "thump", g("thump", -2), rate=0.9)                          # a dull landing: no hole, no confetti, no waves
S.hit(h4 + 0.01, "ui_toggle_off", g("ui_toggle_off", -1), rate=0.8)
S.hit(stop1 - 0.45, "downlifter_short", g("downlifter_short", -2))     # the line goes dead from the last station
S.hit(stop1, "heavy_stamp", g("heavy_stamp", 1))
S.hit(stop1, "sub_drop", g("sub_drop", -4), rate=1.2)

# ---- "That's Meshtastic": the ticket flies off, the plate slams down with its name, FREE / OPEN SOURCE / GPL-3.0, the stations grow radios, the message hops from node to node,
# two prohibition signs are stamped on "no internet" and "cell service"
tn = max(t(L1, "meshtastic") - 0.05, title + 0.2)                      # the name's first letter (plate())
S.hit(title, "station_chime", g("station_chime", -8))
S.hit(title + 0.02, "whoosh_fast", g("whoosh_fast", -5), rate=1.1, pan=0.4)
S.hit(title + 0.16, "impact_small", g("impact_small", 2))
S.hit(title + 0.16, "paper_slap", g("paper_slap", 4))
S.ticks(tn + 0.02, tn + 0.40, 10, "key_click", g("key_click", 1), 0.9, 1.35)   # the name's letters pop in on the word
S.hit(bub0, "ui_bubble", g("ui_bubble", 3), rate=1.0)
S.hit(bub0, "radar_blip", g("radar_blip", 0), rate=0.85, pan=-0.2)
S.hit(free, "ui_pop", g("ui_pop", 1), rate=1.2, pan=-0.3)
S.hit(opn, "ui_pop", g("ui_pop", 1), rate=0.95, pan=-0.1)
S.hit(gpl, "ui_pop", g("ui_pop", 1), rate=0.85, pan=0.1)              # GPL-3.0
for i in range(6):
    S.hit(radios - 0.02 + 0.06 * i, "ui_blip", g("ui_blip", -2), rate=0.9 + 0.1 * i, pan=-0.1 + 0.04 * i)
for i, th in enumerate(b_hops):
    hop(th, 0.3, db=-6, rate=1.25, pan=0.1)
    S.hit(th, "ui_bubble", g("ui_bubble", -1), rate=1.0 + 0.08 * i, pan=-0.1)
    S.hit(th, "radar_blip", g("radar_blip", -4), rate=0.9 + 0.08 * i, pan=0.15)
S.hit(no_net, "heavy_stamp", g("heavy_stamp", 0), rate=1.05, pan=0.3)
S.hit(no_net + 0.2, "ui_toggle_off", g("ui_toggle_off", 3), rate=0.85, pan=0.3)
S.hit(no_cell, "stamp", g("stamp", 1), rate=0.95, pan=0.35)
S.hit(no_cell + 0.2, "ui_toggle_off", g("ui_toggle_off", 3), rate=0.75, pan=0.35)
S.hit(plate_out, "whoosh_soft", g("whoosh_soft", -1), rate=1.2, pan=-0.2)
S.hit(bub_back, "whoosh_fast", g("whoosh_fast", -4), rate=1.3, pan=0.0)
S.hit(coin, "rise_mid", g("rise_mid", -3))                            # the riser builds into the downbeat the coin lands on

# ---- "Every repeat lowers the hop limit by one": the bubble becomes a ticket, three punches on the beats (-1 each), the coin counts down, the last hop lands dead
S.hit(g0, "paper_slide", g("paper_slide", 2), rate=1.15)
S.hit(coin, "paper_slap", g("paper_slap", 4), rate=0.95)
S.hit(coin, "station_chime", g("station_chime", -9))
S.hit(coin - 0.04, "lens_clink", g("lens_clink", 1), rate=0.9, pan=0.1)   # the coin lands
S.hit(coin - 0.42, "whoosh_reverse", g("whoosh_reverse", -2))
for k, (tm, dur) in enumerate(((m1, 0.27), (m2, 0.46), (m3, 0.46))):
    hop(tm, dur, db=-1, rate=1.35 - 0.05 * k, pan=-0.1)
    punch(tm, k, pan=-0.15 + 0.1 * k, db=0)
    flip(tm + 0.17, db=-1, rate=0.95 - 0.08 * k, pan=0.15)
    S.hit(tm + 0.1, "ui_pop", g("ui_pop", 0), rate=1.3, pan=0.3)       # the REPEAT -1 chip
hop(m4, 0.30, db=-1, rate=1.2, pan=0.1)
S.hit(m4, "thump", g("thump", -2), rate=0.85)
S.hit(m4 + 0.01, "ui_toggle_off", g("ui_toggle_off", -1), rate=0.75)
S.hit(m4 - 0.2, "downlifter_short", g("downlifter_short", -2), rate=1.0)
S.hit(stop2, "heavy_stamp", g("heavy_stamp", -2))
S.hit(stop2, "sub_drop", g("sub_drop", -7), rate=1.15)

# ---- "Why not seven?": the coin flips to 7, the dead line wakes up and every node repeats at once, the notice board is hung on "docs", the docs' words light up,
# "network issues" shakes the 7 and sends three red rings out
sv = t(L3, "seven")
S.hit(why - 0.16, "whoosh_soft", g("whoosh_soft", 0), rate=1.0)
flip(sv + 0.08, db=0, rate=1.1)                                        # the 7 lands (its flip runs from seven - 0.22)
S.hit(why + 0.02, "ui_pop", g("ui_pop", 0), rate=0.8)                  # the STOP pops away
S.hit(why + 0.05, "rise_mid", g("rise_mid", -5), rate=1.0)
for i in range(3):
    S.hit(seven + 0.12 * i, "radar_blip", g("radar_blip", 0), rate=0.9 + 0.2 * i, pan=-0.1 + 0.1 * i)
S.hit(seven + 0.12, "ui_pop", g("ui_pop", 1), rate=1.0, pan=0.3)       # MAX 7
S.hit(docs - 0.35, "paper_slide", g("paper_slide", 3), rate=0.9)
S.hit(docs, "paper_slap", g("paper_slap", 5), rate=0.85)
S.hit(docs, "thunk_stamp", g("thunk_stamp", 0), rate=0.8)
S.hit(docs + 0.05, "ui_ping", g("ui_ping", -3), rate=1.2)
for i, w in enumerate(["unnecessarily", "high", "hop", "counts", "often", "lead", "to", "network", "issues"]):
    S.hit(t(L3, w), "ticker_tick", g("ticker_tick", 1), rate=0.95 + 0.03 * (i % 4), pan=0.0)
for i, tr in enumerate((t(L3, "network"), t(L3, "issues"), t(L3, "issues", end=True) - 0.12)):
    S.hit(tr, "ui_error", g("ui_error", -6), rate=1.1 - 0.1 * i, pan=-0.2)   # the red rings
S.hit(board_out, "whoosh_soft", g("whoosh_soft", 0), rate=1.15, pan=-0.3)

# ---- "Their advice: really, three is fine.": the coin rolls to the middle, a bar slides across it, the coin flips back to 3
S.hit(real - 0.22, "whoosh_sub", g("whoosh_sub", 2))
S.hit(real, "heavy_stamp", g("heavy_stamp", -3), rate=0.95)
S.hit(real + 0.30, "paper_slide", g("paper_slide", 2), rate=1.3, pan=0.3)
S.hit(real + 0.34, "thunk_stamp", g("thunk_stamp", 0), rate=0.9)
S.hit(real + 0.2, "ui_pop", g("ui_pop", 1), rate=1.0, pan=0.3)         # MAX 7
S.hit(t(L3, "three") + 0.03, "lens_clink", g("lens_clink", 3), rate=1.0)
S.hit(t(L3, "three") + 0.03, "confirm_chime", g("confirm_chime", -2))
S.hit(t(L3, "fine"), "thunk_stamp", g("thunk_stamp", -3), rate=1.0)     # the sign settles on "fine"

# ---- "The catch": the coin flips red with a padlock, the sign leaves, the key on an ink ticket, the lock opens on "published", the banner slams in and is stamped word by word
S.hit(catch + 0.1, "whoosh_soft", g("whoosh_soft", 0), rate=0.9)       # the sign leaves
S.hit(catch, "impact_medium", g("impact_medium", -3))
S.hit(catch, "sub_drop", g("sub_drop", -5), rate=1.0)
flip(catch + 0.32, db=1, rate=0.85)                                    # the padlock lands (its flip runs from catch + 0.02)
S.hit(catch + 0.34, "ui_error", g("ui_error", -7), rate=0.9)
S.hit(key_in - 0.1, "paper_slide", g("paper_slide", 2), rate=1.0)
S.hit(key_in + 0.22, "thunk_stamp", g("thunk_stamp", 1), rate=0.85)
for i, tc in enumerate([t(L4, "default"), t(L4, "default") + 0.2, t(L4, "key"), t(L4, "key") + 0.14]):
    S.hit(tc, "key_click", g("key_click", 3), rate=0.95 + 0.1 * i, take=i % 3 + 1)
    S.hit(tc, "key_enter", g("key_enter", 0), rate=1.0 + 0.06 * i)
S.hit(lock_open, "slide_click", g("slide_click", 3), rate=0.9)
S.hit(lock_open + 0.02, "ui_toggle_on", g("ui_toggle_on", 3), rate=0.8)
S.hit(lock_open + 0.08, "lens_clink", g("lens_clink", 0), rate=1.2)
S.hit(anyone - 0.3, "whoosh_soft", g("whoosh_soft", 1), rate=0.85, pan=-0.3)     # the banner comes in (0.22 s, outExpo)
S.hit(anyone - 0.08, "impact_medium", g("impact_medium", -2), rate=0.9)          # and slams (the 8 px shake)
S.hit(anyone - 0.08, "paper_slap", g("paper_slap", 3), rate=0.8)
S.hit(t(L4, "anyone"), "heavy_stamp", g("heavy_stamp", -3), rate=0.9)
S.hit(t(L4, "can"), "thunk_stamp", g("thunk_stamp", -2), rate=0.95)
S.hit(t(L4, "read"), "thunk_stamp", g("thunk_stamp", -2), rate=0.9)
S.hit(t(L4, "your"), "thunk_stamp", g("thunk_stamp", -3), rate=0.85)
S.hit(t(L4, "texts"), "heavy_stamp", g("heavy_stamp", -4), rate=0.8)
S.hit(t(L4, "texts"), "ui_bubble", g("ui_bubble", 2), rate=1.0)               # the speech bubble pops behind "texts"
S.hit(t(L4, "texts"), "sub_drop", g("sub_drop", -7), rate=1.1)

# ---- "Full video: how far it reaches. Subscribe ...": the red goes, the coin flips back to the line's orange, the end-card ticket, the card (the kit's own sounds), the loop's reset
S.hit(cta - 0.15, "whoosh_sub", g("whoosh_sub", -9), rate=1.2)
S.hit(cta + 0.1, "whoosh_soft", g("whoosh_soft", -6), rate=1.0, pan=0.2)      # both plates leave
flip(cta + 0.25, db=0, rate=1.05)                                      # the coin is back (its flip runs from cta - 0.05)
S.hit(cta + 0.3, "whoosh_soft", g("whoosh_soft", -2), rate=1.3, pan=-0.2)     # the end-card ticket
S.hit(cta + 0.3 + 0.16, "paper_slap", g("paper_slap", 3), rate=1.0)
S.hit(cta + 0.3 + 0.16, "ui_pop", g("ui_pop", 1), rate=1.1, pan=0.2)          # and the DEFAULT tag
for dt, name, db in [(0.02, "whoosh_soft", -24), (0.9, "mouse_click", -18), (0.92, "ui_blip", -22), (1.45, "mouse_click", -19), (1.47, "confirm_chime", -24)]:
    S.hit(sub0 + dt, name, db)
S.hit(sub1 + 0.1, "whoosh_soft", g("whoosh_soft", -2), rate=1.15)
S.hit(reset - 0.32, "paper_slide", g("paper_slide", 3), rate=1.5)       # the ticket slides out of the coin
S.hit(reset, "paper_slap", g("paper_slap", 5), rate=1.0)
S.hit(reset, "thunk_stamp", g("thunk_stamp", 2), rate=0.9)
S.hit(reset, "radar_blip", g("radar_blip", 1), rate=0.8, pan=-0.1)
for k in range(2):
    S.hit(reset + k * P, "macro_tick", g("macro_tick", 3), rate=1.0 + 0.1 * k, pan=-0.2 + 0.1 * k)
S.hit(E - 0.02, "rise_mid", g("rise_mid", -6))                         # the riser ends at the loop point: the thump of frame 0 is its release

# ---- RE-SOUND 22 Dec 2026 (RUNBOOK section 18: fewer, better effects; the dense sheet above is kept untouched as sfx_cues.dense.py: 205 hits in 31.7 s = 388 a minute).
# analysis/sfx_sparse.py picks by rank (every transition first, then the loudest impacts) and does not see meaning: its own plan for this sheet (14 hits) kept the downlifter before the second STOP but not the STOP,
# a whoosh into the REALLY, 3 IS FINE sign but not the sign's hit, a whoosh into the banner but not its slam, and dropped THE CATCH (the coin flipping to the red padlock) altogether. So the sheet itself now keeps only the
# effects that mark a change the viewer must notice (everything else of the sheet above is cut); the music bed carries the rest (room tone under everything, and audio/music_events.json: a riser, a reverse cymbal
# and an impact into the name plate 3.36, the 7 at 14.41, the sign 20.73 and the banner 25.46, so the sheet's own risers would be the same event twice):
#   the ticket office's two hop sequences are ONE burst each (three punches and a dead fourth hop): one hit at the start of the burst, the STOP slam at its end (the first punch 0.59 + the STOP 2.17 in the hook,
#   the first punch 10.07 + the STOP at "no one repeats your message" 13.23); the name plate lands (whoosh 3.38 + hit 3.52); NO INTERNET stamped (8.09); the cut to the mechanism (9.30); the sign REALLY, 3 IS FINE
#   (20.73); THE CATCH (22.31); the banner ANYONE CAN READ slams (24.62); the subscribe card's click (28.84, the card's own chime); the ticket slides out of the coin = the loop (30.27).
#   Cut on purpose: the ticket-flight whooshes, the plate and board slides and slaps, the pops of the chips, the radios' blips and bubble hops, the 7's flip, the second prohibition stamp, the key clicks and the 7 buzzes.
# heavy_stamp is the one sound the piece is built around (the rubber stamp of the ticket office: STOP, NO INTERNET, STOP, the sign, the banner) and is declared its signature.
SIGNATURE = "heavy_stamp"
KEEP = [(0.5947, "thunk_stamp"), (2.1737, "heavy_stamp"), (3.3779, "whoosh_fast"), (3.5179, "impact_small"), (8.0947, "heavy_stamp"), (9.3, "paper_slide"), (10.0684, "thunk_stamp"), (13.2263, "heavy_stamp"),
        (20.7263, "heavy_stamp"), (22.3053, "impact_medium"), (24.62, "heavy_stamp"), (28.84, "confirm_chime"), (30.2747, "paper_slide")]
CUES[:] = [c for c in CUES if c["mode"] == "bed" or any(c["name"] == n and abs(c["t"] - t0) < 0.01 for t0, n in KEEP)]
