# The sound cue sheet of the Meshtastic video, run by analysis/sfx_mix.py (cue, bed, typing, LY, DUR, EP, MODE in scope). Every effect sits on something
# scenes/main.ts shows (same word anchors; the radio event times are the plate's own: hop() / flashes, copied from its console log), and the tonal ones
# are tuned to the music (A major, 88 bpm, bar 1 at 0.3 s): a radio that lights up plays the next note of an A-major pentatonic run, so the mesh
# lighting up IS a little melody; stamps and impacts land on bar lines (5.755 KM, 8.482 the name, 43.936 the record, 73.936 the revival).
# The sound of this world: a quiet workshop (room tone), laser sizzle on the engraving, radar blips and sonar pings for the radios, thunks for the punches,
# paper sliding for the plaques, a clunk when the antenna seats.
# flake8: noqa
import json, math
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
g0 = lambda n, d=0.0: _cat[n]["gain_db"] + d                                          # the catalogue gain plus an absolute offset
# round-2 sound review (A5): the small sounds sat 12 dB under voice + music and the big whooshes/pages/swooshes stuck out: rebalanced per sound
DELTA = {"key_click": 6, "ui_tick": 4, "radar_blip": 3, "ui_pop": 2, "whoosh_soft": -3, "page_turn": -5, "refraction_swoosh": -6, "vcr_clunk": -3, "power_down": -3, "success_ding": -4}
g = lambda n, d=0.0: _cat[n]["gain_db"] + d + DELTA.get(n, 0.0)
# (A6) the music was wallpaper: 16 dB under the voice with a 3.9 dB swell between lines. Louder in the gaps, a deeper duck under speech (sfx_mix.py reads this dict, episode.json stays as it was)
CONFIG["music"]["db"] = -9.5
CONFIG["music"]["duck"] = 11
t = S.t
H = S.hit
Q = ["Your phone says", "It's called", "Your phone talks", "Here's the clever", "Each repeat", "How far?", "To start", "Now the catch", "Messages are short", "That's Meshtastic"]
L = [t(q) for q in Q]
W = lambda i, w, n=0, end=False: t(Q[i], w, n, end)
BAR = 4 * 60.0 / 88.0
B0 = 0.3
bar = lambda k: B0 + (k - 1) * BAR            # start of bar k (1-based)
LAST_BAR = bar(30)                              # 79.39

# ---- tuning: measured fundamentals (Hz) of the takes, rate = target / measured; A major notes
F0 = {("radar_blip", 1): 1100.1, ("radar_blip", 2): 1200.1, ("sonar_ping", 1): 1436.3, ("sonar_ping", 2): 1496.0, ("glass_chime_low", 1): 880.7, ("glass_chime_low", 2): 988.4,
      ("glass_chime_mid", 1): 1175.9, ("glass_chime_mid", 2): 1318.7, ("glass_chime_high", 1): 1568.1, ("glass_chime_high", 2): 1760.4, ("ui_ping", 1): 1760.0, ("ui_ping", 2): 1971.3,
      ("confirm_chime", 1): 1760.0, ("success_ding", 2): 1646.5, ("ui_confirm", 1): 1319.8, ("ui_blip", 1): 1369.6, ("ui_blip", 2): 1628.5, ("success_ding", 1): 1568.1, ("ui_confirm", 2): 1452.0, ("confirm_chime", 2): 2092.9, ("station_chime", 1): 659.2, ("station_chime", 2): 587.4, ("deep_ping", 1): 814.1, ("deep_ping", 2): 863.9}
NOTE = {"A4": 440.0, "B4": 493.9, "C#5": 554.4, "D5": 587.3, "E5": 659.3, "F#5": 740.0, "G#5": 830.6, "A5": 880.0, "B5": 987.8, "C#6": 1108.7, "D6": 1174.7, "E6": 1318.5, "F#6": 1480.0,
        "G#6": 1661.2, "A6": 1760.0, "B6": 1975.5, "C#7": 2217.5}
PENT = ["A5", "B5", "C#6", "E6", "F#6", "A6"]


def tuned(name, note):
    best = None
    for (n, tk), f in F0.items():
        if n != name:
            continue
        r = NOTE[note] / f
        if best is None or abs(math.log(r)) < abs(math.log(best[0])):
            best = (r, tk)
    return best


def P(tt, name, note, db, pan=0.0):
    r, tk = tuned(name, note)
    H(tt, name, db, rate=r, take=tk, pan=pan)


PAN = {0: -0.75, 1: -0.6, 2: -0.55, 3: -0.4, 4: -0.35, 5: -0.08, 6: 0.2, 7: 0.28, 8: 0.62, 9: 0.65, 10: -0.05, 11: -0.8}

# ---- under everything: a quiet workshop at night
bed("room_tone", 0.0, DUR, g("room_tone", 4.5))

# ---- 0 hook (0 - 7.1): the phone, the radio lights up, its wave crosses the model, 354 km
H(0.0, "ui_toggle_on", g("ui_toggle_on", 5), rate=0.9, pan=-0.25)                    # the workbench lamp clicks on (the plate's dim ramp 0 - 0.55 s)
H(0.04, "ui_pop", g("ui_pop", 2), rate=0.9, pan=0.5)
H(0.06, "whoosh_soft", g("whoosh_soft", -3), rate=1.1, pan=0.5)
H(W(0, "service") + 0.02, "ui_error", g("ui_error", 2), rate=0.82, pan=0.5)          # "No Service" / Not Delivered
H(W(0, "this") - 0.08, "whoosh_soft", g("whoosh_soft", -2), rate=1.25, pan=0.5)      # the phone shrinks into the corner
P(W(0, "texts") + 0.08, "ui_confirm", "E6", g("ui_confirm", -2), 0.6)                # the text goes through: Delivered (the phone flips, a lime ring)
H(W(0, "texts") - 0.04, "ui_pop", g("ui_pop", -2), rate=1.1, pan=-0.4)              # the hero word TEXTS. pops in (STILL rides the transmit hit at t0)
P(W(0, "this") + 0.2, "radar_blip", "A5", g("radar_blip", 1), PAN[0])                # the radio's LED: the first note of the run
t0 = W(0, "still") - 0.05                                                            # it transmits (the plate's hop(YOU, t0))
H(t0 - 0.02, "sonar_ping", g("sonar_ping", 2), rate=NOTE["E6"] / 1436.3, take=1)
H(t0, "whoosh_sub", g("whoosh_sub", 0), rate=1.0)
D0 = t0 - 2.43                                                                       # the plate's hook chain is relative to t0 (it was copied from the console log when t0 was 2.43)
FL = [(2.81, 1, "B5"), (2.97, 2, "C#6"), (3.62, 3, "E6"), (4.17, 4, "F#6"), (4.69, 5, "A6"), (5.48, 6, "E6"), (5.78, 10, "C#6"), (5.91, 7, "B5"), (6.37, 7, "E6"), (6.77, 9, "F#6"), (6.87, 8, "A6")]
for tt, n, nt in FL:
    P(tt + D0, "radar_blip", nt, g("radar_blip", -1), PAN[n])
for (tt, n), nt, d in zip(((3.9, 3), (4.94, 5), (5.7, 6), (6.11, 7)), ("A6", "B6", "C#7", "B6"), (-7, -7, -16, -7)):   # the repeats: a soft tuned ping each (A3, A4)
    P(tt + D0, "ui_ping", nt, g("ui_ping", d), PAN[n])
t354 = W(0, "354")
bed("count_roll", t354 - 1.0, t354 + 0.62, g("count_roll", 2), fin=0.03, fout=0.08)  # the odometer rolls 3.6 - 5.25 s (the plate's inOutCubic roll)
H(W(0, "kilometers") - 0.01, "impact_large", g("impact_large", 0))                  # KM lands on the first drop, bar 3 (5.755)
H(W(0, "kilometers") - 0.01, "sub_drop", g("sub_drop", 2), take=1)
H(W(0, "kilometers") - 0.01, "heavy_stamp", g("heavy_stamp", 6.5), rate=0.85)         # a body above 150 Hz: the sub alone does not play on a phone (A1; the same recipe as THE CATCH slam; mix_custom.py lets it skip the voice ducker)
H(W(0, "kilometers") + 0.01, "hull_knock", g("hull_knock", 7))
P(W(0, "kilometers") + 0.03, "glass_chime_mid", "E6", g("glass_chime_mid", -2))
H(bar(3) - 0.02, "rise_mid", g("rise_mid", 0))                                       # ends on the bar line (a riser is placed by its END: A2)

# ---- 1 what it is (7.12 - 15.3): the name is laser-engraved, the chips, the links of the mesh, NO INTERNET / NO CELL SERVICE
H(L[1] - 0.12, "paper_slide", g("paper_slide", 1), rate=0.95, pan=0.0)
tn = W(1, "meshtastic")
H(tn - 0.02, "laser_zap", g("laser_zap", 0), rate=0.8)
H(tn, "spark_sizzle", g("spark_sizzle", 3), rate=1.0, pan=0.0)                       # the laser burns the letters in (1.05 s sweep)
bed("scan_sweep", tn, tn + 1.05, g("scan_sweep", -5), fin=0.05, fout=0.1)
H(tn + 1.1, "ui_tick", g("ui_tick", -8), rate=0.8)                                     # done: only a soft tick (a second stamp 0.12 s after the bar-line hit made a flam: A11)
H(bar(4), "impact_medium", g("impact_medium", -2))                                   # bar 4 downbeat (8.482)
P(bar(4) + 0.02, "glass_chime_low", "A5", g("glass_chime_low", -1))
for w, nt in (("free", "E6"), ("opensource", "F#6"), ("firmware", "A6")):
    P(W(1, w) - 0.05, "ui_ping", nt, g("ui_ping", -2), 0.0)
P(W(1, "firmware") + 0.6, "ui_ping", "B6", g("ui_ping", -5), 0.0)                    # the stars chip
H(W(1, "turns") - 0.15, "whoosh_soft", g("whoosh_soft", -1), rate=1.0)               # the plaque leaves
lt0 = W(1, "lora") - 0.4
S.ticks(lt0, lt0 + 17 * 0.07 + 0.2, 17, "ui_tick", g("ui_tick", 3), 0.9, 1.7)         # the 17 links draw in
P(W(1, "mesh") - 0.02, "glass_chime_mid", "D6", g("glass_chime_mid", -2))
H(W(1, "mesh") + 0.02, "rise_short", g("rise_short", -2), rate=1.0)
for w, rt in (("internet", 0.9), ("cell", 0.8)):
    H(W(1, w) - 0.08, "thunk_stamp", g("thunk_stamp", -2), rate=rt)
    H(W(1, w) - 0.06, "ui_error", g("ui_error", -1), rate=rt)

# ---- 2 the phone talks to the radio (15.98 - 22.67)
H(L[2] - 0.05, "whoosh_soft", g("whoosh_soft", -1), rate=1.1, pan=-0.6)
H(L[2] + 0.12, "ui_pop", g("ui_pop", 1), rate=0.9, pan=-0.6)
tb = W(2, "bluetooth")
H(tb - 0.1, "ui_toggle_on", g("ui_toggle_on", 5), rate=0.95, pan=-0.3)
P(tb + 0.02, "radar_blip", "E6", g("radar_blip", 0), -0.3)
P(tb + 0.2, "radar_blip", "A6", g("radar_blip", -2), -0.3)
bed("data_stream", tb, W(2, "over", 1) - 0.1, g("data_stream", -4), pan=-0.4, fin=0.1, fout=0.2)
tl = W(2, "over", 1) - 0.02                                                           # the radio broadcasts (20.14)
H(tl - 0.02, "sonar_ping", g("sonar_ping", 2), rate=NOTE["E6"] / 1436.3, take=1, pan=-0.6)
H(tl, "whoosh_sub", g("whoosh_sub", -1), pan=-0.5)
for tt, n, nt in ((20.539, 1, "A6"), (20.699, 2, "E6"), (21.382, 3, "C#6")):
    P(tt, "radar_blip", nt, g("radar_blip", -1), PAN[n])
for tt, n, nt in ((22.39, 1, "E6"), (22.45, 3, "A6"), (22.51, 2, "C#6")):            # the neighbours repeat (kept under 'hears it can repeat it': A4)
    H(tt - 0.03, "ui_pop", g0("ui_pop", -5), rate=1.0 + 0.05 * n, pan=PAN[n])
    P(tt, "ui_ping", nt, g("ui_ping", -9), PAN[n])
H(bar(9) - 0.02, "rise_short", g("rise_short", -3))                                  # into the clever part: it ENDS on the bar line 22.118

# ---- 3 the clever part (23.48 - 31.98): each node waits a random time, shorter for a weaker signal; the far node repeats first
H(L[3] - 0.1, "whoosh_soft", g("whoosh_soft", -1), rate=0.95, pan=-0.2)
tx = W(3, "waits") - 0.08                                                             # YOU transmits (25.12)
H(tx - 0.02, "sonar_ping", g("sonar_ping", 1), rate=NOTE["C#6"] / 1436.3 * 1.0, take=1, pan=-0.6)
for tt, n, nt in ((25.595, 1, "A5"), (25.786, 2, "B5"), (26.598, 3, "C#6")):
    P(tt, "radar_blip", nt, g("radar_blip", -1), PAN[n])
tr = 29.55                                                                            # the far node repeats first (the plate's tR: 'repeat' - 0.15)
bed("tick_tock", 25.6, tr - 0.06, g("tick_tock", 3), pan=-0.3, fin=0.2, fout=0.1)     # the three timers
for tt in (W(3, "signal") + 0.05, W(3, "signal") + 0.35, W(3, "signal") + 0.65):          # the SNR bars appear at the three radios
    P(tt, "ui_blip", "E6", g("ui_blip", -3), -0.2)
H(W(3, "shorter") - 0.2, "paper_slide", g("paper_slide", 0), rate=1.05, pan=0.5)      # WEAKER SIGNAL TENDS TO WAIT LESS
H(tr - 0.03, "sonar_ping", g("sonar_ping", -3), rate=NOTE["F#6"] / 1496.0, take=2, pan=-0.4)
H(tr, "whoosh_sub", g("whoosh_sub", 0), pan=-0.3)
P(tr + 0.05, "confirm_chime", "A6", g("confirm_chime", -9), -0.3)
for tt in (tr + 0.29, tr + 0.64):                                                     # the others cancel
    H(tt, "ui_toggle_off", g("ui_toggle_off", 4), rate=0.9, pan=-0.5)
for tt, n, nt in ((29.826, 4, "E6"), (30.364, 5, "C#6"), (30.339, 1, "A5"), (30.619, 2, "B5")):
    P(tt, "radar_blip", nt, g("radar_blip", -2), PAN[n])

# ---- 4 the hop limit (32.34 - 39.8): the ticket loses a punch per repeat
H(L[4] - 0.08, "paper_slide", g("paper_slide", 0), rate=1.0, pan=-0.7)
H(L[4] + 0.2, "ui_pop", g("ui_pop", 1), rate=0.95, pan=-0.7)
TC = [32.56, 33.21, 33.86, 34.51]
for i, tc in enumerate(TC):
    H(tc + 0.02, "whoosh_fast", g("whoosh_fast", -5 - i), rate=1.0 + 0.05 * i, pan=PAN[(0, 3, 5, 6)[i]])   # the ticket flies to the next radio
    if i:
        H(tc + 0.02, "thunk_stamp", g("thunk_stamp", 0), rate=1.0 - 0.06 * (i - 1))                          # a punch: one hop less
        H(tc + 0.02, "ui_tick", g("ui_tick", 4), rate=0.8)
FLH = [0.5645, 0.414, 0.307, 0.631]                                                   # the LED flash of the receiving radio: distance / 11 u/s after each hop starts
P(TC[0] + FLH[0], "radar_blip", "A5", g("radar_blip", -2), PAN[3])
P(TC[1] + FLH[1], "radar_blip", "C#6", g("radar_blip", -2), PAN[5])
P(TC[2] + FLH[2], "radar_blip", "E6", g("radar_blip", -2), PAN[6])
P(TC[3] + FLH[3], "radar_blip", "A6", g("radar_blip", -2), PAN[9])
tz = TC[3] + 0.85                                                                     # zero: not repeated
H(tz, "ui_error", g("ui_error", 1), rate=0.85, pan=0.6)
H(tz + 0.02, "stamp", g("stamp", -2), rate=0.9, pan=0.5)
t3 = W(4, "three", 0) - 0.05                                                          # the 3 lands on its word
H(t3, "impact_small", g("impact_small", 0), rate=0.8, pan=0.6)
H(t3 + 0.01, "sub_drop", g("sub_drop", -2))
H(t3 + 0.45, "ui_pop", g("ui_pop", 1), rate=1.1, pan=0.6)                             # MAX 7
tq = W(4, "really") - 0.08
H(tq, "page_turn", g("page_turn", 0), rate=1.0, pan=0.0)
P(tq + 0.04, "glass_chime_mid", "E6", g("glass_chime_mid", -4))
H(W(5, "how") - 0.06, "rise_mid", g("rise_mid", 1))                                     # into HOW FAR?: it ENDS on the slam (39.79; the line is on beat 3 of bar 15)

# ---- 5 how far (39.85 - 49.4)
th = W(5, "how") - 0.04
H(th, "impact_medium", g("impact_medium", 0))
H(th + 0.01, "sub_drop", g("sub_drop", 1))
H(W(5, "several") - 0.1, "ui_pop", g("ui_pop", 1), rate=0.95, pan=-0.6)
H(W(5, "several") + 0.5, "radar_blip", g("radar_blip", 0), pan=-0.6)
tr0 = W(5, "record", 0) - 0.12                                                        # the ruler draws, the towers rise
bed("scan_sweep", tr0 + 0.3, tr0 + 1.9, g("scan_sweep", -3), pan=0.0, fin=0.1, fout=0.2)
H(tr0 + 0.25, "rise_short", g("rise_short", 0), pan=-0.5)
H(tr0 + 0.5, "rise_short", g("rise_short", 0), pan=0.5, rate=1.1)
t354b = W(5, "354")
bed("count_roll", t354b - 0.4, t354b + 0.62, g("count_roll", 2), fin=0.03, fout=0.08)
H(bar(17), "impact_large", g("impact_large", 1))                                      # the record: bar 17 downbeat (43.936); its crack is low-passed in mix_custom.py (it sat on "lists", A19)
H(bar(17) + 0.01, "sub_drop", g("sub_drop", 3), take=2, rate=0.92)
H(bar(17), "heavy_stamp", g("heavy_stamp", 6.5), rate=0.85)
H(bar(17) + 0.02, "hull_knock", g("hull_knock", 5))
H(t354b + 0.62, "impact_medium", g("impact_medium", -1), rate=1.05)                   # the number lands
P(t354b + 0.64, "glass_chime_high", "A6", g("glass_chime_high", -1))
for w, pn in (("between", -0.6), ("towers", 0.6)):
    H(W(5, w) - 0.02, "ui_pop", g("ui_pop", 1), rate=1.0 if pn < 0 else 1.1, pan=pn)
H(W(5, "argentina") - 0.05, "ui_pop", g("ui_pop", 1), rate=1.2)
P(W(5, "argentina") + 0.3, "glass_chime_low", "E5" if False else "A5", g("glass_chime_low", -3))
td = W(5, "riding") - 0.1                                                             # the duct
H(td - 0.7, "rise_mid", g("rise_mid", -2))
H(td, "refraction_swoosh", g("refraction_swoosh", 2))
bed("data_stream", td + 0.2, W(5, "duct", 0, True), g("data_stream", -6), fin=0.2, fout=0.3)
H(W(5, "duct") - 0.2, "ui_pop", g("ui_pop", 0), rate=1.3, pan=0.4)                    # AIR RECORD chip

# ---- 6 how to start (50.07 - 58.4): the antenna first, flash, region, pair
H(L[6] - 0.45, "whoosh_soft", g("whoosh_soft", 0), rate=0.9)                          # the plate leaves, the macro of the radio
H(L[6] - 0.3, "whoosh_sub", g("whoosh_sub", -3), rate=1.0)
ta = W(6, "attach") - 0.1
H(ta + 0.0, "ui_error", g("ui_error", -1), rate=0.9, pan=0.5)                         # the warning card
H(ta + 0.02, "ui_pop", g("ui_pop", 1), rate=0.9, pan=0.5)
tz2 = W(6, "antenna", 0, True) - 0.02                                                  # the antenna seats (the plate: s('antenna', 0.45) = 51.73; the cues were 60-120 ms late: A10)
H(W(6, "attach") + 0.05, "slide_click", g("slide_click", 2), rate=0.8)
H(tz2 - 0.05, "vcr_clunk", g("vcr_clunk", 2), rate=1.1)
H(tz2, "mouse_click", g("mouse_click", -5), rate=0.9)
H(tz2 + 0.01, "hull_knock", g("hull_knock", -1))
for w, nm in (("flash", 0), ("region", 1), ("pair", 2)):
    H(W(6, w) - 0.12, "ui_pop", g("ui_pop", 1), rate=0.95 + 0.07 * nm, pan=0.5)
bed("data_stream", W(6, "flash") - 0.1, W(6, "flash") + 1.8, g("data_stream", -5), pan=0.5, fin=0.1, fout=0.2)
P(W(6, "region") + 0.2, "ui_confirm", "E6", g("ui_confirm", -1), 0.5)
P(W(6, "pair") + 0.2, "ui_confirm", "F#6", g("ui_confirm", -1), 0.5)
P(L[7] - 0.35, "success_ding", "A6" if False else "G#6", g("success_ding", -1), 0.5)
# the small subscribe reminder at the top right (L6 + 1.1 = 51.17): the card's own cues, very soft
RT = L[6] + 1.1
for dt, nm, d in ((0.02, "whoosh_soft", -24), (0.9, "mouse_click", -18), (0.92, "ui_blip", -22), (1.45, "mouse_click", -19), (1.47, "confirm_chime", -21)):
    if nm in ("ui_blip", "confirm_chime"):
        P(RT + dt, nm, "A6", d - 9.0, 0.6)                                             # tuned: A major (these two were G# -34 cents and C natural: A3)
    else:
        H(RT + dt, nm, d - 9.0, pan=0.6)

# ---- 7 the catch (58.93 - 65.4)
tc = W(7, "catch") - 0.05 + 0.22                                                      # THE CATCH slams in
H(tc - 0.03, "rise_short", g("rise_short", 1))                                         # ends on the slam (A2)
H(tc, "heavy_stamp", g("heavy_stamp", 0), rate=0.85)
H(tc + 0.01, "sub_drop", g("sub_drop", 2), take=1)
H(tc + 0.02, "hull_knock", g("hull_knock", 2))
H(W(7, "default") - 0.12, "paper_slide", g("paper_slide", 0), rate=0.9)
H(W(7, "default") + 0.1, "ui_pop", g("ui_pop", 1), rate=0.85)
tp = W(7, "published") - 0.05
H(tp + 0.1, "ui_toggle_off", g("ui_toggle_off", 5), rate=0.8)                           # the padlock opens
H(tp + 0.32, "thunk_stamp", g("thunk_stamp", 1), rate=0.85)                             # PUBLISHED
H(tp + 0.34, "ui_error", g("ui_error", 0), rate=0.75)
H(W(7, "anyone") - 0.1, "ui_pop", g("ui_pop", 1), rate=0.8)
H(W(7, "anyone") + 0.3, "ui_error", g("ui_error", 1), rate=0.9, pan=0.3)
tq2 = W(7, "docs") - 0.1
H(tq2, "page_turn", g("page_turn", 0), rate=0.9)
H(tq2 + 0.03, "pressure_creak", g("pressure_creak", -6), rate=1.2)
# the typed lines: AQ== (4 keys, 85 ms apart), the docs' answer (37 characters in 1.04 s, a key on every third), "Really, 3 is fine." (20 characters in 0.6 s)
S.ticks(W(7, "default") + 0.15, W(7, "default") + 0.49, 4, "key_click", g("key_click", 5), 0.95, 1.05)
S.ticks(W(7, "docs"), W(7, "docs") + 1.04, 12, "key_click", g("key_click", 3), 0.9, 1.1)
S.ticks(W(4, "really"), W(4, "really") + 0.6, 7, "key_click", g("key_click", 3), 0.9, 1.1)

# ---- 8 short messages, a slow pipe, nobody there (65.75 - 73.9)
H(W(8, "short") - 0.25, "ui_pop", g("ui_pop", 1), rate=0.95, pan=-0.5)
H(W(8, "messages") + 0.05, "key_burst", g("key_burst", 2), rate=0.95, pan=-0.4)
H(W(8, "200") - 0.1, "impact_small", g("impact_small", 0), rate=1.0, pan=-0.4)
H(W(8, "preset") - 0.3, "ui_pop", g("ui_pop", 1), rate=1.05, pan=0.5)
bed("tick_tock", W(8, "preset") - 0.2, W(8, "kilobit") + 0.8, g("tick_tock", 1), pan=0.5, fin=0.1, fout=0.2)
H(W(8, "kilobit") - 0.2, "impact_small", g("impact_small", -1), rate=0.9, pan=0.5)
td0 = W(8, "bytes") + 0.9                                                              # the radios go dark one by one
# (A16) one power-down per radio, on the plate's cadence (td + 0.4 + (i * 0.37) % 2.6): 69.65 ... 71.88 every ~0.37 s
for k, tt in enumerate((69.65, 70.03, 70.40, 70.77, 71.14, 71.51, 71.88)):
    H(tt, "power_down", g0("power_down", -6 - k / 2 - (4 if k == 1 else 0)), rate=1.0 + 0.05 * k, pan=-0.6 + 0.17 * k)   # the 70.03 one sat on a word (A21)
H(td0 + 0.3, "downlifter_long", g("downlifter_long", 1))
H(W(8, "no", 0) - 0.1, "thump", g("thump", -1), rate=0.8)
H(W(8, "no", 0) - 0.08, "ui_error", g("ui_error", 1), rate=0.8)
for tt in (72.0, 73.0):                                                                # the lone radio calls into the silence
    H(tt - 0.02, "sonar_ping", g("sonar_ping", -2), rate=NOTE["A5"] / 1436.3, take=1, pan=-0.7)
H(bar(28) - 0.03, "reverse_suck", g("reverse_suck", 3))                                  # the silence is cut by the revival: the suck ENDS on the downbeat (A2)

# ---- 9 the revival, the name, the subscribe card (73.9 - 82.55)
H(bar(28), "impact_large", g("impact_large", 0))
H(bar(28) + 0.01, "sub_drop", g("sub_drop", 2), take=2, rate=0.85)
H(bar(28), "heavy_stamp", g("heavy_stamp", 6.5), rate=0.85)                             # a body above 150 Hz (A1); 6.5 like the other two hits (8.5 gave a -3.8 dB limiter dip on "That's", A20)
H(bar(28) + 0.02, "hull_knock", g("hull_knock", 8.5))
P(bar(28) + 0.03, "glass_chime_low", "A5", g("glass_chime_low", 0))
H(bar(28) + 0.04, "glass_cascade", g("glass_cascade", 1))
H(bar(28) + 0.26, "sonar_ping", g("sonar_ping", 2), rate=NOTE["A6"] / 1496.0, take=2, pan=-0.7)
# (A3) the radios relight as a tuned run: E-major pentatonic over bar 28, the last note rises into the A chord of bar 29 (76.66); it was free-pitched (5 notes out of key)
for k, (tt, nt) in enumerate(zip((74.58, 74.72, 74.88, 75.03, 75.17, 75.33, 75.47, 75.62, 75.77, 75.92, 76.08, 76.22), ("B5", "C#6", "E6", "F#6", "G#6", "B6", "G#6", "F#6", "E6", "C#6", "E6", "G#6"))):
    P(tt, "radar_blip", nt, g0("radar_blip", -3), -0.3 + 0.6 * k / 11)
tn9 = W(9, "meshtastic")
H(tn9 - 0.15, "paper_slide", g("paper_slide", 0), rate=1.0)
H(tn9 + 0.1, "spark_sizzle", g("spark_sizzle", 2), rate=1.0)
H(tn9 + 1.05, "thunk_stamp", g("thunk_stamp", 0))
for w, nt in (("free", "E6"), ("opensource", "F#6"), ("mesh", "A6")):
    P(W(9, w) - 0.05, "ui_ping", nt, g("ui_ping", -2))
H(W(9, "places") - 0.2, "ui_pop", g("ui_pop", 0), rate=0.95)
SUB = W(9, "subscribe") - 0.1
for dt, nm, d in ((0.02, "whoosh_soft", -24), (0.9, "mouse_click", -18), (0.92, "ui_blip", -22), (1.45, "mouse_click", -19), (1.47, "confirm_chime", -21)):
    if nm in ("ui_blip", "confirm_chime"):
        P(SUB + dt, nm, "A6", d)                                                       # tuned (79.17 was F natural: A3)
    else:
        H(SUB + dt, nm, d)
H(LAST_BAR + 0.68, "glass_chime_high", g("glass_chime_high", -1), take=2)                 # the button: the final bell just after "day." (80.07 = beat 2 of bar 30), not under the voice (A12)
H(LAST_BAR + 0.70, "sub_drop", g("sub_drop", -3), take=2, rate=0.85)

# ---- RE-SOUND 22 Dec 2026 (RUNBOOK section 18: fewer, better effects; the dense sheet above is kept untouched as sfx_cues.dense.py: 246 hits in 82.5 s = 179 a minute).
# analysis/sfx_sparse.py picks by rank (every transition first, then the loudest impacts) and does not see meaning: its own plan for this sheet kept 18 whooshes and slides, among them five that sit on a plaque
# that slides in or out inside a scene, and dropped the laser-engraved name landing on the bar line (8.48), the stamp on "zero: not repeated" (35.38) and the closing bell (80.07). So the sheet itself now keeps
# only the effects that mark a change the viewer must notice (everything else of the sheet above is cut; the beds: see KEEP_BEDS below):
#   a transition per scene (7.00 plaque / 10.34 plaque leaves / 15.93 phone-radio / 23.36 the clever part / 32.26 hop limit / 49.77 how to start), the camera's own moves with the radio's transmissions
#   (2.23, 20.14, 29.55 whoosh_sub), the impact on every reveal / stamp / key number (KILOMETERS 5.76, the name 8.48, zero 35.38, the default 3 36.85, HOW FAR 39.81, THE RECORD 43.94, THE CATCH 59.39, PUBLISHED 61.08,
#   200 bytes 67.28, kilobit 70.47, no nodes 71.83, the revival 73.94), the duct (47.78), the radios going dark (69.19), the end card (78.27 card, 80.07 bell). Risers are the MUSIC's: audio/music_events.json has its own
#   riser, reverse cymbal and impact at 3.03-5.75 (into KILOMETERS), 22.12-24.85 (the clever part), 38.48-41.21 (HOW FAR?) and 71.21-73.94 (into the revival), so a riser effect on top of them is the same event twice.
#   Removed on purpose: the plaque slides (26.34, 59.98, 74.05), the quote-card page turns (38.08, 63.32) and the creak (63.35), every pop / tick / blip / ping / key click, the radios' note run, the layers under each impact.
SIGNATURE = "heavy_stamp"   # the body of the reveals (KILOMETERS, THE RECORD, THE CATCH, the revival): the one sound the piece is built around
KEEP = [(0.06, "whoosh_soft"), (2.23, "whoosh_sub"), (5.76, "heavy_stamp"), (7.0, "paper_slide"), (8.4818, "impact_medium"), (10.34, "whoosh_soft"), (15.93, "whoosh_soft"), (20.14, "whoosh_sub"),
        (23.36, "whoosh_soft"), (29.55, "whoosh_sub"), (32.26, "paper_slide"), (35.38, "stamp"), (36.85, "impact_small"), (39.81, "impact_medium"), (43.9364, "heavy_stamp"), (47.78, "refraction_swoosh"),
        (49.77, "whoosh_sub"), (59.39, "heavy_stamp"), (61.08, "thunk_stamp"), (67.28, "impact_small"), (69.19, "downlifter_long"), (70.47, "impact_small"), (71.83, "thump"), (73.9364, "heavy_stamp"),
        (78.27, "whoosh_soft"), (80.0709, "glass_chime_high")]
KEEP_TEXTURES = [(7.5, "spark_sizzle"), (74.3, "spark_sizzle")]   # the laser sizzle on the name (the world's sound): the two textures that stay
# the beds: this sheet used bed() for rolls and streams too, which the profile does not count; RUNBOOK S1 allows 6 textures a minute (loops, room tone, tape runs), so the beds that repeat the event of an effect that
# stays are cut (scan_sweep 7.5 = the laser sizzle, scan_sweep 43.28 = the counter and the stamp, data_stream 47.98 = the duct swoosh) and so is the one that marks nothing (data_stream 55.12): 12 textures in 82.5 s -> 8
KEEP_BEDS = [(0.0, "room_tone"), (3.63, "count_roll"), (17.66, "data_stream"), (25.6, "tick_tock"), (43.76, "count_roll"), (68.92, "tick_tock")]
CUES[:] = [c for c in CUES if any(c["name"] == n and abs(c["t"] - t0) < 0.01 for t0, n in (KEEP_BEDS if c["mode"] == "bed" else KEEP + KEEP_TEXTURES))]
