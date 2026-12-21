# The sound cue sheet of the Stellarium video, run by analysis/sfx_mix.py (cue, bed, typing, LY, DUR, EP, MODE in scope). Every effect sits on something
# scenes/main.ts and the beat_*.ts modules show, with the same word anchors: the hook's date roll and the three observatories, the dome folding and the
# title, the zoom ride (eyes, binoculars, telescope), the dragged clock and the two year stamps, the Dipper, the shooting star / comet / eclipse, the catalogue
# ladder, the cultures (figure, folder ticker, 40+, six panels, the Potawatomi sky), the dome fold with the fisheye lens and the mirror, the script and the web
# API (typing, RUN, the Mars path, curl), the red catch (title, installer counter, the stamp, the date-range chart, the Moon, the second stamp) and the end card.
# The world's sound: a quiet dome (room tone), glass and airy sweeps; every tonal cue is on a white key, so it sits in E phrygian (the music's key):
#   glass_chime_low 1/2/3 = A5 B5 G5, glass_chime_mid 1/2/3 = D6 E6 C6, glass_chime_high 1/2/3 = G6 A6 F6, station_chime 1/2/3 = E5 D5 F5, ui_ping 1/2 = A6 B6,
#   confirm_chime 1/2 = A6 C7 (measured with an FFT); sonar_ping and deep_ping are not on a key, so they are not used for pitch.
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
if "HALL" not in globals():   # run by the standard analysis/sfx_mix.py (no hall send, no moving pan): keep the sheet valid there; sound_v2/mix_v2.py defines HALL and gets everything
    _hit = S.hit

    def H(t, name, db, **kw):
        kw.pop("send", None)
        if isinstance(kw.get("pan"), (tuple, list)):
            kw["pan"] = sum(kw["pan"]) / len(kw["pan"])
        return _hit(t, name, db, **kw)
Q = ["Rewind the clock", "It's called", "Now drag the clock", "Run it far enough", "It simulates", "Its default catalogue", "The sky isn't only Greek", "It can fill a real", "The catch", "Stellarium: free"]
L = [t(q) for q in Q]
W = lambda i, w, n=0, end=False: t(Q[i], w, n, end)
BAR = 2.4
LAST_BAR = 0.3 + 37 * BAR            # 89.1: the button chord of the music, and the ending's chord
clamp = lambda x: max(0.0, min(1.0, x))
# v2 (round-2 sound review): CRACK = a mid-range layer under every big hit (the sub-only impacts do not exist on a phone); RISE = risers end 0.06 s BEFORE the hit they announce
_CK = {"n": 0}
_CK_ROT = [("camera_shutter", 1.0), ("block_break", 1.0), ("camera_shutter", 0.9), ("mouse_click", 1.0), ("camera_shutter", 1.14), ("block_break", 1.08), ("camera_shutter", 1.05)]


def CRACK(t, db=0.0, take=1, name=None, rate=None, **kw):
    """The mid-range crack layer of a hit. Without a name the sound and its pitch alternate along _CK_ROT (the same shutter click on 13 hits became a tic)."""
    if name is None:
        name, r0 = _CK_ROT[_CK["n"] % len(_CK_ROT)]
        _CK["n"] += 1
        rate = r0 if rate is None else rate
    H(t, name, g(name, db), take=take, rate=(1.0 if rate is None else rate), **kw)

# ---- under everything: a quiet dome
bed("room_tone", 0.0, DUR, g("room_tone", 3))

# ---- 0 hook: the Milky Way over Atacama, the date rolls back, three observatories
H(0.0, "whoosh_soft", g("whoosh_soft", 2), rate=0.8, mode="raw", pan=(-0.4, 0.4))   # a breath of air out of silence (the mix fades in over 100 ms)
H(0.14, "glass_chime_low", g("glass_chime_low", -2.5), take=2)                       # B5
H(0.5, "spark_zip", g("spark_zip", 2.5), pan=(0.55, -0.55))                         # the first meteor over Atacama: it crosses the frame from the right to the left
H(0.52, "whoosh_doppler", g("whoosh_doppler", 1), rate=1.3, pan=(0.55, -0.55))
tN0, tBorn = 1.0, W(0, "born", end=True)                                          # the rewind starts at 1.0 s
bed("count_roll", tN0, tBorn - 0.04, g("count_roll", 11), fin=0.04, fout=0.05)     # the digits spin
H(tBorn - 0.05, "thunk_stamp", g("thunk_stamp", 4))                                # ...and land on "born"
CRACK(tBorn - 0.05, -4, name="camera_shutter")
H(tBorn - 0.03, "ui_ping", g("ui_ping", -1), take=2)                                 # B6
H(W(0, "free") - 0.05, "ui_pop", g("ui_pop", 3))
bed("scan_sweep", W(0, "draw") - 0.1, W(0, "from") + 0.2, g("scan_sweep", -2), fin=0.1, fout=0.2)
for i, (w, r) in enumerate((("anywhere", 1.0), ("earth", 1.12))):
    tc = W(0, w) - 0.04
    pn = (-0.6, 0.6) if i == 0 else (0.6, -0.6)
    H(tc, "ui_swipe", g("ui_swipe", 9), rate=r, pan=pn)
    H(tc, "whoosh_fast", g("whoosh_fast", 2), rate=r, pan=pn)                   # the whip itself: its peak lands on the cut
    H(tc + 0.01, "lens_clink", g("lens_clink", -1), rate=r, take=i + 1)

# ---- 1 the dome and the title, the zoom ride
tf = L[1] - 0.2
H(tf, "whoosh_long", g("whoosh_long", 4), rate=0.9)
bed("scan_sweep", L[1] + 0.1, L[1] + 1.6, g("scan_sweep", -2), fin=0.1, fout=0.4)                    # the ring draws
S.ticks(L[1] + 0.7, L[1] + 0.7 + 9 * 0.045, 10, "ui_tick", g("ui_tick", 1), 0.9, 1.3)              # STELLARIUM, letter by letter
tl = L[1] + 1.35
H(tl, "impact_small", g("impact_small", 2))
H(tl, "sub_drop", g("sub_drop", 0))
CRACK(tl, 2, take=2)
H(tl + 0.02, "glass_chime_mid", g("glass_chime_mid", -1), take=2)                                  # E6: the name lands
for dt, nm, r in ((-0.08, "free", 0.95), (-0.08, "open-source", 1.0), (0.05, "planetarium", 1.08)):
    H(W(1, nm) + dt, "ui_pop", g("ui_pop", 2), rate=r)
tE, tB, tT = W(1, "eyes"), W(1, "binoculars"), W(1, "telescope")
bed("focus_whirr", tE - 0.3, tT + 0.7, g("focus_whirr", 3), fin=0.1, fout=0.4)
H(tB - 0.05, "lens_clink", g("lens_clink", 0), take=1)
H(tT - 0.05, "lens_clink", g("lens_clink", 0), take=2, rate=1.1)
H(tT + 0.35, "glass_chime_high", g("glass_chime_high", -5), take=1)                                # G6: the eyepiece opens
H(L[2] - 0.06, "rise_short", g("rise_short", 8))                                                   # ends 60 ms before the drop (the take peaks on its last sample)

# ---- 2 drag the clock: the drop, day into night, the wheel, +-200,000 years
H(L[2], "impact_large", g("impact_large", 2))
H(L[2], "sub_drop", g("sub_drop", 3))
CRACK(L[2], 4, take=1)                                                                              # the mid-range body of the drop (phones)
CRACK(L[2] + 0.01, 1, take=1, name="block_break")
H(L[2], "whoosh_fast", g("whoosh_fast", 0), rate=0.8)
H(L[2] + 0.02, "glitch_burst", g("glitch_burst", -2), take=1, pan=(0.5, -0.5))
H(W(2, "drag") - 0.1, "mouse_click", g("mouse_click", 1))
H(W(2, "drag") + 0.05, "whoosh_sub", g("whoosh_sub", -1), rate=1.1)
H(W(2, "day") - 0.1, "descent_whoosh", g("descent_whoosh", 0))
H(W(2, "night", end=True) + 0.1, "glass_chime_low", g("glass_chime_low", -2), take=3)             # G5: night
H(W(2, "night", end=True) + 0.45, "ui_pop", g("ui_pop", 1), rate=1.1)                              # the F5 keycap
H(W(2, "night", end=True) + 0.63, "ui_ping", g("ui_ping", -3), take=1)                             # A6: the Date and Time window opens
bed("scan_sweep", W(2, "stars") - 0.1, W(2, "overhead", end=True), g("scan_sweep", 0), fin=0.1, fout=0.4)
H(W(2, "wheel") - 0.05, "whoosh_doppler", g("whoosh_doppler", -1), rate=0.9)
tj = W(2, "jump")
H(tj + 0.95 - 0.06, "rise_short", g("rise_short", 9))
H(tj + 0.95, "heavy_stamp", g("heavy_stamp", 2))                                                    # -200,000
H(tj + 0.95, "boom_hit", g("boom_hit", -4))
CRACK(tj + 0.95, -3, take=2, name="camera_shutter", rate=1.05)
H(tj + 0.97, "glass_chime_low", g("glass_chime_low", 0), take=1)                                  # A5
tw = W(2, "way") + 0.12
H(tw - 0.06, "rise_short", g("rise_short", 4), rate=1.1)
H(tw, "heavy_stamp", g("heavy_stamp", -5), rate=1.05)                                               # +200,000 (it lands inside the word 'way.': lighter so the word stays clear)
H(tw, "boom_hit", g("boom_hit", -10))
CRACK(tw, -5, take=1)
H(tw + 0.30, "glass_chime_mid", g("glass_chime_mid", -4), take=3)                                  # C6 (over the F sus2 bar the E6 was a semitone clash)

# ---- 3 the Dipper bends
tD = W(3, "dipper") + 0.35
H(W(3, "far") - 0.3, "whoosh_soft", g("whoosh_soft", 0), rate=0.9)
bed("count_roll", W(3, "far") - 0.1, tD + 0.9, g("count_roll", 0), fin=0.05, fout=0.1)
H(tD + 0.9, "thump", g("thump", 1), rate=0.8)
CRACK(tD + 0.9, 0, take=2, name="mouse_click")
H(W(3, "bends") - 0.2, "whoosh_reverse", g("whoosh_reverse", -1))
H(W(3, "shape", end=True) + 0.1, "glass_cascade", g("glass_cascade", -3))

# ---- 4 shooting stars, comet tails, eclipses
H(L[4] + 0.02, "whoosh_soft", g("whoosh_soft", -1), rate=0.85)                                    # the camera pulls back from the Dipper's sky
H(W(4, "shooting") + 0.15, "whoosh_doppler", g("whoosh_doppler", 1), rate=1.2, pan=0.4)
H(W(4, "shooting") + 0.2, "spark_zip", g("spark_zip", -2), pan=0.4)
H(W(4, "comet") - 0.1, "rise_noise", g("rise_noise", -1))
H(W(4, "tails") + 0.05, "air_escape", g("air_escape", -3), rate=0.9)
H(W(4, "eclipses") - 0.1, "sub_drop", g("sub_drop", -2), rate=0.9)
bed("rumble", W(4, "eclipses") - 0.1, W(4, "too", end=True) + 0.5, g("rumble", -4), fin=0.3, fout=0.6)
H(W(4, "too") + 0.05, "glass_chime_high", g("glass_chime_high", -1), take=2)                       # A6: the diamond ring
H(L[5] - 0.42, "whoosh_reverse", g("whoosh_reverse", -2))                                           # the Moon's disc opens like an iris onto the catalogue's sky
H(L[5] + 0.0, "glass_chime_low", g("glass_chime_low", -2), take=1)                                # A5: the window is open

# ---- 5 the catalogue ladder
rows = [W(5, "default") + 0.1, W(5, "catalogue") + 0.15, W(5, "holds") + 0.0, W(5, "about") + 0.05, W(5, "optional") + 0.15, W(5, "downloads") + 0.25, W(5, "the") + 0.0, W(5, "biggest") + 0.25, W(5, "biggest") + 0.7]
for i, r in enumerate(rows):
    H(r, "ui_tick", g("ui_tick", 2), rate=0.9 + 0.045 * i, pan=0.25)
H(W(5, "600,000") - 0.05, "impact_small", g("impact_small", 3))
CRACK(W(5, "600,000") - 0.05, 7, take=1, name="block_break")
H(W(5, "1.8") - 0.05, "thump", g("thump", 0), rate=0.9)
H(W(5, "200", 0) - 0.05, "impact_medium", g("impact_medium", 3))
CRACK(W(5, "200", 0) - 0.05, 7, take=2, name="mouse_click")
H(L[6] - 0.06, "rise_short", g("rise_short", 8))                                                    # ends 60 ms before the cut into the cultures

# ---- 6 the cultures
H(L[6] - 0.02, "whoosh_fast", g("whoosh_fast", -1))
H(L[6] + 0.12, "whoosh_long", g("whoosh_long", -4), rate=1.0)                                      # the deep field zooms out into Orion's sky
H(L[6] + 0.02, "glass_chime_low", g("glass_chime_low", -1), take=3)                               # G5 (over the F/G/C bar the B5 was a tritone)
bed("scan_sweep", L[6] + 0.5, L[6] + 2.1, g("scan_sweep", -1), fin=0.1, fout=0.3)                 # Orion draws
S.ticks(L[6] + 0.8, L[6] + 1.9, 5, "ui_tick", g("ui_tick", 7), 0.9, 1.2)
tOff, tFor, tHeres = W(6, "offers"), W(6, "forty-plus"), W(6, "Orion")
# the folder list rushes past and slows to a stop (beat_cultures.ts: 33 rows over 2.6 s, outCubic): one tick per row
for j in range(1, 34):
    if j % 3:   # every 3rd row only, and audible (the 33 ticks at 24/s fused into a hiss under the voice)
        continue
    x = 1 - (1 - j / 33) ** (1 / 3)
    H(tOff + 2.6 * x, "ticker_tick", g("ticker_tick", 8 - 4 * (1 - clamp(x / 0.4))), rate=1.15 - 0.25 * x)
H(tFor - 0.02, "impact_small", g("impact_small", 3))
CRACK(tFor - 0.02, 2, take=1)
H(tFor + 0.02, "glass_chime_high", g("glass_chime_high", -2), take=1)                             # G6
for i in range(6):
    H(tHeres + i * 0.14 + 0.06, "ui_pop", g("ui_pop", 1), rate=0.9 + 0.05 * i, pan=-0.3 + 0.12 * i)
tNew = W(6, "26.3") - 0.12
H(tNew - 0.02, "whoosh_long", g("whoosh_long", -1), rate=1.0)
H(tNew + 0.15, "ui_pop", g("ui_pop", 2))
bed("scan_sweep", tNew + 0.3, tNew + 2.1, g("scan_sweep", -1), fin=0.1, fout=0.4)
S.ticks(tNew + 0.55, tNew + 2.0, 7, "ui_tick", g("ui_tick", 6), 0.9, 1.3)
tPot = W(6, "potawatomi")
H(tPot - 0.06, "rise_tone", g("rise_tone", 0.5))                                                    # ends just before the word is said
H(tPot + 0.85, "glass_chime_mid", g("glass_chime_mid", -2.5), take=3)                               # C6 (F sus2 bar)
H(tPot - 0.04, "impact_small", g("impact_small", -4))

# ---- 7 the dome fold, the fisheye lens and the mirror; the script and the web API
H(L[7] - 0.04, "whoosh_fast", g("whoosh_fast", -2))
tF7 = L[7] + 0.05
H(tF7, "whoosh_long", g("whoosh_long", 0), rate=0.85)
H(L[7] + 0.1, "projector_run", g("projector_run", 1))
H(L[7] + 3.0, "projector_run", g("projector_run", 0))
H(L[7] + 1.2, "thunk_stamp", g("thunk_stamp", 2), rate=0.9)                                       # the dome stands, on the music's hit
CRACK(L[7] + 1.2, 7, take=1, name="camera_shutter", rate=0.92)
H(L[7] + 1.2, "sub_drop", g("sub_drop", 0), rate=1.0)
H(L[7] + 1.25, "ui_pop", g("ui_pop", 2), rate=0.9)                                                  # the title lands
H(W(7, "dome") + 0.06, "glass_chime_low", g("glass_chime_low", -2), take=1)                       # A5
tFish = W(7, "fisheye") - 0.05
H(tFish, "ui_pop", g("ui_pop", 3))
H(tFish + 0.02, "lens_clink", g("lens_clink", 1), take=1)
H(tFish + 0.1, "glass_cascade", g("glass_cascade", -5))
tMir = W(7, "spherical") - 0.05
H(tMir, "ui_pop", g("ui_pop", 3), rate=1.1)
H(tMir + 0.02, "lens_clink", g("lens_clink", 1), take=3, rate=1.1)
H(tMir + 0.3, "ui_blip", g("ui_blip", -2), rate=0.9)
# the small subscribe reminder (the Potawatomi corner: the card starts 0.5 s after the cut, quiet)
tR = tNew + 0.5
for dt, name, db, kw in [(0.02, "whoosh_soft", -27, {}), (0.9, "mouse_click", -25, {}), (0.92, "ui_blip", -29, {}), (1.45, "mouse_click", -26, {}), (1.47, "confirm_chime", -28, {"take": 2})]:
    H(tR + dt, name, db, **kw)
# the script
tA = W(7, "And") - 0.04
H(tA, "whoosh_soft", g("whoosh_soft", 1), rate=1.1)
H(tA + 0.02, "ui_swipe", g("ui_swipe", 1))
tTy0, tRun = W(7, "script") - 0.05, W(7, "javascript") + 0.7
typing("key_click", tTy0, tRun - 0.1, g("key_click", 3), step=0.11)                               # <= 9 strikes per second (at 20-35 per second it fused into a buzz)
H(tRun - 0.02, "key_enter", g("key_enter", 2))
H(tRun, "ui_confirm", g("ui_confirm", 0), rate=1.1)
H(tRun + 0.02, "power_up", g("power_up", -4), rate=1.1)
tEnd7 = L[8]
bed("data_stream", tRun + 0.1, tEnd7 - 0.6, g("data_stream", 1), fin=0.1, fout=0.4)
import math
runlen = tEnd7 - 0.55 - tRun
for day in (75, 160):
    r = math.acos(1 - 2 * day / 250.0) / math.pi
    H(tRun + r * runlen, "ui_blip", g("ui_blip", 2), rate=1.0 if day == 75 else 0.9)
tDr, tApi = W(7, "drive") - 0.35, W(7, "API")
H(tDr, "whoosh_soft", g("whoosh_soft", 0), rate=0.9)
typing("key_click", W(7, "drive"), tApi - 0.1, g("key_click", 3), step=0.11, start=40)
H(tApi + 0.04, "key_enter", g("key_enter", 2), rate=0.95)
H(tApi + 0.1, "ui_ping", g("ui_ping", -2), take=2)                                                 # B6

# ---- 8 the catch (red): "The catch?", the installer, the guide's warning and its stamp, the date range, the Moon and its stamp
H(L[8] + 0.0, "impact_large", g("impact_large", 3))
H(L[8] + 0.0, "sub_drop", g("sub_drop", 3), rate=0.85)
H(L[8] + 0.02, "boom_hit", g("boom_hit", -5))
CRACK(L[8], 3, take=2)
CRACK(L[8] + 0.01, 1, take=3, name="block_break")
H(L[8], "whoosh_fast", g("whoosh_fast", 0), rate=0.75)
H(L[8] + 0.02, "glitch_burst", g("glitch_burst", -2), take=2, pan=(-0.5, 0.5))
bed("rumble", L[8] - 0.1, L[9] + 0.4, g("rumble", -7), fin=0.6, fout=1.8)
H(W(8, "catch") + 0.3, "hull_knock", g("hull_knock", 4))
tWin = W(8, "windows") - 0.15
H(tWin, "whoosh_soft", g("whoosh_soft", 0), rate=0.9)
typing("key_click", W(8, "installer") - 0.1, W(8, "installer") + 0.55, g("key_click", 3), step=0.11)
tN, tMB = W(8, "490") - 0.1, W(8, "megabytes")
bed("count_roll", tN, tMB + 0.15, g("count_roll", 2), fin=0.04, fout=0.06)
H(tMB + 0.12, "thump", g("thump", 3))
CRACK(tMB + 0.12, 1, take=1, name="mouse_click")
H(tMB + 0.12, "ui_confirm", g("ui_confirm", -1), rate=0.9)
for i in range(3):
    H(tMB - 0.05 + i * 0.12, "ui_pop", g("ui_pop", 0), rate=0.9 + 0.08 * i, pan=0.2 + 0.15 * i)
tG = W(8, "guide", 0) - 0.25
H(tG, "whoosh_soft", g("whoosh_soft", 0), rate=0.85)
typing("key_click", tG + 0.3, tG + 1.6, g("key_click", 2), step=0.11, start=80)
H(W(8, "not") - 0.25, "whoosh_soft", g("whoosh_soft", -2), rate=1.3, pan=-0.2)                      # the marker starts
tMiss = W(8, "not") - 0.05 + 0.2
H(tMiss, "heavy_stamp", g("heavy_stamp", -2))
H(tMiss, "boom_hit", g("boom_hit", -8))
H(tMiss + 0.02, "hull_knock", g("hull_knock", 0), rate=0.9)
CRACK(tMiss, 1, take=2)
CRACK(tMiss + 0.01, -2, take=1, name="block_break")
tDa = W(8, "Dates") - 0.2
H(tDa, "scan_sweep", g("scan_sweep", 0))
H(W(8, "only") - 0.1, "ui_pop", g("ui_pop", 0), rate=0.85)
H(W(8, "only") + 0.12, "ui_pop", g("ui_pop", 0), rate=0.8)
H(W(8, "only") + 0.34, "ui_pop", g("ui_pop", 0), rate=0.75)
H(W(8, "drifting") - 0.1, "whoosh_soft", g("whoosh_soft", 1), rate=1.1)
H(W(8, "drifting") - 0.08, "glass_cascade", g("glass_cascade", -4))
H(W(8, "Earth's") - 0.15, "whoosh_soft", g("whoosh_soft", 1), rate=1.2)
H(W(8, "Earth's") - 0.12, "glass_chime_low", g("glass_chime_low", -2), take=2)                    # B5
H(W(8, "Ask") - 0.2, "glass_chime_low", g("glass_chime_low", -3), take=3)                         # G5: the Moon
tFar = W(8, "far", 1)
H(tFar - 0.3, "whoosh_long", g("whoosh_long", -4.5), rate=0.8)
H(tFar + 1.5, "rise_long", g("rise_long", 5))                                                       # ends as the picture settles
H(tFar + 0.15, "whoosh_doppler", g("whoosh_doppler", 0), rate=0.85)
tNon = W(8, "nonsense") - 0.05 + 0.22
# the stamp lands with the picture (82.62) inside the first syllable of 'nonsense.': lighter than before in the lows (it covered the punchline), with a mid crack so it still exists on a phone
H(tNon - 0.12, "sub_drop", g("sub_drop", -4), rate=0.8)
H(tNon, "heavy_stamp", g("heavy_stamp", -3), rate=0.92)
H(tNon, "boom_hit", g("boom_hit", -11))
H(tNon + 0.03, "hull_knock", g("hull_knock", -2), rate=0.85)

# ---- 9 sign-off: the sky comes back, the name, free / open source / GPL-2.0 / donations, the subscribe card, the last chord
H(L[9] - 0.06, "rise_short", g("rise_short", 8))                                                    # ends 60 ms before the cut
H(L[9] - 0.02, "whoosh_fast", g("whoosh_fast", -5), rate=0.9)
H(L[9], "impact_small", g("impact_small", -1))
CRACK(L[9], -8, take=1, name="camera_shutter")                                                      # barely there: 'Stellarium:' starts on this beat
H(L[9] + 0.52, "glass_chime_mid", g("glass_chime_mid", -4), take=3)                                # C6 (F sus2 bar), after the word's onset (84.30)
bed("scan_sweep", L[9] + 0.1, L[9] + 1.0, g("scan_sweep", -3), fin=0.1, fout=0.3)
S.ticks(L[9] + 0.15, L[9] + 0.15 + 9 * 0.045, 6, "ui_tick", g("ui_tick", 4), 0.9, 1.3)
H(W(9, "free") - 0.08, "ui_pop", g("ui_pop", 2), rate=0.95)
H(W(9, "open") - 0.08, "ui_pop", g("ui_pop", 2), rate=1.0)
H(W(9, "source") - 0.02, "ui_pop", g("ui_pop", 2), rate=1.08)
H(W(9, "supported") - 0.05, "ui_pop", g("ui_pop", 2), rate=0.9)
H(W(9, "open") + 0.2, "ui_swipe", g("ui_swipe", 1), rate=1.1)
tsub = W(9, "Subscribe") - 0.15
for dt, name, db, kw in [(0.02, "whoosh_soft", -24, {}), (0.9, "mouse_click", -22, {}), (0.92, "ui_blip", -26, {}), (1.45, "mouse_click", -23, {}), (1.47, "confirm_chime", -25, {"take": 1})]:
    H(tsub + dt, name, db, **kw)
# the ending resolves on an open fifth: E5, B5, E6 on the last bar line (the music's button chord)
tEndC = W(9, "day.", end=True) - 0.03                                                                # 90.72: after the call to action
H(tEndC, "station_chime", g("station_chime", -3), take=1, send=-3)                                  # E5
H(tEndC + 0.03, "glass_chime_low", g("glass_chime_low", -4), take=2, send=-3)                       # B5
H(tEndC + 0.06, "glass_chime_mid", g("glass_chime_mid", -3), take=2, send=-3)                       # E6
H(tEndC, "sub_drop", g("sub_drop", -4), rate=0.9)

# ---- RE-SOUND of 21 Dec 2026 (RUNBOOK section 18, owner feedback: "many, sometimes unnecessary, sound effects"): the SPARSE CUT. Everything above is the full design (the shipped dense mix; kept as sfx_cues.dense.py);
# the sparse mix keeps only the cues listed here, ONE per moment: a transition per scene cut, an impact on each reveal / stamp / key number, one riser, the hook hit and the end-card chord. The beds (room tone,
# rolls, sweeps, rumble) are not effects and stay. Why a list: analysis/sfx_sparse.py ranks every transition above every impact and sees layers by cue time only, so left alone it keeps 23 whooshes and drops the
# '-200,000' / '+200,000' / 'not' / 'nonsense.' stamps, the title and the end chord (and always the risers, which sit 60 ms before their hit). Nothing is added and no level is changed: every line below is a cue of the sheet.
# (time of the cue in the sheet, sound): the line it marks.
RESOUND_KEEP = [
    (0.50, "spark_zip"),          # hook: the first meteor crosses the sky on "Rewind" (the hook hit)
    (2.97, "thunk_stamp"),        # the date rolls back and lands on "born." (reveal)
    (6.70, "whoosh_long"),        # cut: the three observatories -> the dome ("It's called Stellarium")
    (8.25, "impact_small"),       # "Stellarium:" the name lands (title)
    (17.04, "rise_short", "riser"),   # the riser into the drop on "Now drag the clock" (see below: it keeps its place, only its cue time becomes its start)
    (17.10, "impact_large"),      # the drop (first big reveal)
    (17.10, "whoosh_fast"),       # cut into the clock demo
    (23.37, "heavy_stamp"),       # "-200,000" (key number)
    (24.52, "heavy_stamp"),       # "+200,000" on "way." (key number)
    (25.53, "whoosh_soft"),       # cut: "Run it far enough, and even the Big Dipper bends"
    (30.51, "whoosh_doppler"),    # cut: "It simulates shooting stars" (the camera pulls back, the meteors cross)
    (33.48, "whoosh_reverse"),    # cut: the eclipse Moon opens like an iris onto the catalogue sky
    (36.11, "impact_small"),      # "about 600,000 stars" (key number)
    (42.49, "impact_medium"),     # "200 million" (the biggest download)
    (44.08, "whoosh_fast"),       # cut: "The sky isn't only Greek" (the deep field zooms out into the cultures)
    (48.73, "impact_small"),      # "forty-plus" (key number)
    (52.74, "whoosh_long"),       # "Version 26.3" (the new section)
    (56.66, "whoosh_fast"),       # cut: "It can fill a real planetarium dome"
    (57.90, "thunk_stamp"),       # the dome stands on "planetarium"
    (61.38, "whoosh_soft"),       # cut to the script: "And a script..."
    (66.30, "impact_large"),      # THE CATCH (the red title)
    (66.30, "whoosh_fast"),       # cut into the catch
    (70.16, "thump"),             # "about 490 megabytes" (the counter lands)
    (72.79, "heavy_stamp"),       # the guide's warning: "NOT for spacecraft" (stamp)
    (82.62, "heavy_stamp"),       # "nonsense." (second stamp)
    (83.76, "whoosh_fast"),       # cut: the sign-off "Stellarium: free, open source ..."
    (88.27, "whoosh_soft"),       # the subscribe card
    (90.72, "station_chime"),     # the end card: the last chord (E5) after "...every day."
]
if "CUES" in globals() and not globals().get("DENSE"):   # the standard analysis/sfx_mix.py and sound_v2/mix_v2.py; SFX_PROFILE=dense plays the whole sheet as shipped
    _keep, _used = [], set()
    _all = [(i, round(c["t"], 2), c["name"]) for i, c in enumerate(CUES) if c["mode"] != "bed"]
    for _e in RESOUND_KEEP:
        _hits = [i for i, c in enumerate(CUES) if c["mode"] != "bed" and c["name"] == _e[1] and abs(c["t"] - _e[0]) < 0.02 and i not in _used]
        if not _hits:
            raise KeyError(("RESOUND_KEEP: no such cue in the sheet", _e))
        _used.add(_hits[0])
        _c = CUES[_hits[0]]
        if len(_e) > 2 and _e[2] == "riser":
            # the profile sees layers by cue time, and a riser's cue time is its END (mode 'end': it stops 60 ms before the hit it announces), so it would always be thrown out as a layer of that hit.
            # The same take, placed by its start (mode 'raw') plays exactly the same samples at exactly the same time; only the cue time that the profile and out/sfx_cues.json report is the true start.
            _c["take"] = _c["take"] or _c["k"] % len(takes(_c["name"])) + 1   # the take the shipped mix used (k = how many cues of this sound came before it in the sheet)
            _x = resample(takes(_c["name"])[(_c["take"] - 1) % len(takes(_c["name"]))], _c["rate"])
            _c["t"], _c["mode"] = _c["t"] - len(_x) / SR, "raw"
        _keep.append(_hits[0])
    # what the cut removed, for out/sound_report.json (the profile's own report starts after this cut; the shipped dense mix had 261 hits: out/resound/dense/sfx_cues.json)
    RESOUND_STATS = {"effects_in_sheet_before_the_cut": len(_all), "kept_by_hand": len(_keep), "cut_by_hand": [[t, n] for i, t, n in _all if i not in _keep]}
    CUES[:] = [c for i, c in enumerate(CUES) if c["mode"] == "bed" or i in _keep]
