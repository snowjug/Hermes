# The sound cue sheet of the Stellarium Short (analysis/sfx_mix.py runs it with cue, bed, typing, LY, DUR, EP in scope; mix_short.py (the v2 mix) also gives it HALL, `send=` and moving pans).
# The sound of the world is a brass instrument on a desk: watch-movement ticks and odometer clicks, a lens clink for every star that lights, the stamp, paper, the sweep of the arm.
# Every time below is the SAME rule as the plate (scenes/main.ts build()): T.go = the beat of "always", T.land14 / T.n47 / T.stamp = the bar lines nearest to their words, the labels are
# lit as the pole nears the star (closest pass of the simplified model, tools/pole_model.py), the counter's thousands settle when the pole's years cross a multiple of 1,000.
# v2 (round-2 sound review, applied to the Short): every cue sat 25-45 dB under the voice, so LIFT replaces BOOST; every hit gets a mid-range CRACK layer (the sub-only thud does not exist on a phone);
# risers END 0.06 s before the hit they announce; the structural hits (14,000, 47, the stamp, home) are the loudest things in the piece; pans move with the picture.
# flake8: noqa
import json, math, sys
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items() if k != "room_tone"})
# dB added to the catalog gain (the old BOOST + the round-2 lift): ticks and clinks are the sync track of the hook, whooshes and swipes carry the camera
LIFT = {"macro_tick": 13, "ticker_tick": 12, "ui_tick": 10, "lens_clink": 10, "stopwatch_click": 9, "mouse_click": 4, "ui_blip": 4,
        "paper_slide": 9, "paper_slap": 7, "paper_flip": 8, "paper_rustle": 7, "printer_feed": 6, "scan_sweep": 6,
        "whoosh_long": 8, "whoosh_doppler": 6, "whoosh_soft": 7, "whoosh_sub": 6, "ui_swipe": 8,
        "success_ding": 5, "ui_ping": 5, "ui_confirm": 5, "confirm_chime": 5,
        "thump": 6, "hull_knock": 6, "heavy_stamp": 6, "thunk_stamp": 6, "stamp": 6, "camera_shutter": 0,
        "rise_short": 5, "rise_tone": 5, "rise_mid": 5}
g = lambda n, d=0.0: _cat[n]["gain_db"] + d + LIFT.get(n, 0)
t = S.t
H = S.hit
if "HALL" not in globals():   # run by the standard analysis/sfx_mix.py (no hall send, no moving pan): keep the sheet valid there; mix_short.py defines HALL and gets everything
    _hit = S.hit

    def H(t, name, db, **kw):
        kw.pop("send", None)
        if isinstance(kw.get("pan"), (tuple, list)):
            kw["pan"] = sum(kw["pan"]) / len(kw["pan"])
        return _hit(t, name, db, **kw)
bs, down = S.beats, S.downbeats
E = DUR
L0, L1, L2, L3, L4 = "The North Star", "Earth's axis", "project's own guide", "The catch", "Full video"


def CRACK(t, db=0.0, name="camera_shutter", take=1, rate=1.0, **kw):
    """the mid-range layer under a hit (250 Hz - 4 kHz): without it the body of a stamp is a sub-only thud that a phone speaker drops"""
    H(t, name, g(name, db), take=take, rate=rate, **kw)


def nearest(xs, x):
    return min(xs, key=lambda v: abs(v - x))


# ---- the plate's anchors (scenes/main.ts build(): same rules)
T = {}
T["go"] = nearest(bs, t(L0, "always"))
T["land14"] = nearest(down, t(L2, "14000") + 0.7)
T["measure0"] = t(L2, "says", end=True) + 0.1
T["n47"] = nearest(down, t(L2, "47") + 0.05)
T["stamp"] = nearest(down, t(L3, "catch"))
T["wob0"] = t(L3, "wobble") - 0.05
T["home"] = max(d for d in down if d <= E - 0.5)
T["title"] = nearest(down, t(L4, "full") - 0.3)
T["sub0"] = t(L4, "subscribe") - 0.34
T["sub1"] = t(L4, "day", end=True) + 0.55
T["lap0"], T["lap1"] = t(L1, "once") - 0.04, t(L1, "years", end=True) + 0.05


def trap(x, t0, t1, D, ta, tb):
    Tt, xx = t1 - t0, x - t0
    if xx <= 0: return 0.0
    if xx >= Tt: return D
    v = D / (Tt - (ta + tb) / 2)
    if xx < ta: return v * xx * xx / (2 * ta)
    if xx < Tt - tb: return v * (ta / 2 + (xx - ta))
    y = Tt - xx
    return D - v * y * y / (2 * tb)


def time_at_years(y):
    lo, hi = T["go"], T["land14"]
    for _ in range(40):
        m = (lo + hi) / 2
        if trap(m, T["go"], T["land14"], 14000, 0.45, 1.5) < y: lo = m   # RAMP_A, RAMP_B of scenes/main.ts
        else: hi = m
    return (lo + hi) / 2


# the model (tools/pole_model.py is the reference; this is the same maths on the chart's star positions)
sys.path.insert(0, str(Path(EP) / "tools"))
import numpy as np
EPS = math.radians(23.4393); PERIOD = 25772.0
AX = np.array([0.0, -math.sin(EPS), math.cos(EPS)])
def pole(yr):
    th = -2 * math.pi * yr / PERIOD
    v = np.array([0.0, 0.0, 1.0])
    return v * math.cos(th) + np.cross(AX, v) * math.sin(th) + AX * np.dot(AX, v) * (1 - math.cos(th))
chart = json.loads((Path(EP) / "data" / "chart.json").read_text(encoding="utf-8"))
def star_vec(h):
    n = chart["named"][h]; ra, de = math.radians(n["ra"]), math.radians(n["dec"])
    return np.array([math.cos(de) * math.cos(ra), math.cos(de) * math.sin(ra), math.sin(de)])
def closest(h):
    v = star_vec(h)
    best = min(range(0, 14001, 10), key=lambda yr: -float(np.dot(pole(yr), v)))
    return best
lab_times = {h: time_at_years(closest(h) - 650) for h in ("116727", "105199", "102098", "91262")}

# ---- frame 0: the wheel set down on the desk (the loop's thump), a watch movement ticking in the macro, the brass ring's clink
H(0.02, "thump", g("thump", 1), rate=0.896, take=1)                                       # 51.6 Hz x 0.896 = F#1: the root of the bass (the loop starts and ends on F#)
CRACK(0.02, 3, name="mouse_click", rate=0.8)                                              # the tock of the thump
H(0.04, "lens_clink", g("lens_clink", -2), rate=0.7, take=1, pan=0.1)                     # C#7: the fifth of the F# bar (the tonal cues below are tuned to the music's chords: F# | G | F# | D | F# | G | F# | D | F# | G | F# | D | F# | F#, one per bar from 0.2 s)
for k, x in enumerate((0.34, 0.62, 0.9)):
    H(x, "macro_tick", g("macro_tick", -4), rate=0.95 + 0.04 * k, pan=-0.15 + 0.1 * k)           # -4 dB: the third tick sits on "won't" (Whisper's probability for it fell 0.98 -> 0.79 at -1)
H(t(L0, "stellarium") - 0.04, "ui_tick", g("ui_tick", -1), rate=1.1, pan=-0.2)           # the sub-line 'FREE PLANETARIUM FOR YOUR COMPUTER' under the caption word (Polaris' tag is open from frame 0: no cue for it)

# ---- "won't always be north": the arm unlocks (a click and a thunk), the pen starts to ink, the odometer plate rises on the first beat (0.35 s) and its reels roll
H(0.35, "paper_slide", g("paper_slide", -3), rate=1.2, pan=(0.3, -0.1))
H(T["go"] - 0.02, "stopwatch_click", g("stopwatch_click", 0), rate=0.95)
H(T["go"] + 0.0, "hull_knock", g("hull_knock", -6), rate=1.1, pan=-0.1)
H(T["go"] + 0.5, "printer_feed", g("printer_feed", -4), rate=0.9, length=1.4, pan=(-0.3, 0.3))   # the arm's ratchet while it inks the first stretch
H(T["go"] + 0.4, "ui_tick", g("ui_tick", 0), rate=0.9, pan=0.2)                          # CELESTIAL POLE tag (scenes/main.ts poleTag: go + 0.4)
for k in range(1, 15):                                                                    # the thousands drum settles on k,000
    tk = time_at_years(k * 1000)
    H(tk, "ticker_tick", g("ticker_tick", 0 if k != 14 else 3), rate=0.9 + 0.03 * k, pan=0.0)
    if k % 2 == 1:
        H(tk + 0.012, "macro_tick", g("macro_tick", -3), rate=1.0 + 0.02 * k, pan=0.18)
# the stars light as the pole nears them
for i, (h, x) in enumerate(lab_times.items()):
    pn = [-0.3, 0.3, 0.3, -0.3][i]
    H(x, "lens_clink", g("lens_clink", 0), take=[2, 3, 1, 2][i], rate=[0.986, 0.921, 1.12, 0.986][i], pan=pn)   # G7 (G bar) | F#7 (F# bar) | A7 (D bar) | G7 (G bar)
    H(x + 0.01, "ui_tick", g("ui_tick", 0), rate=1.3, pan=pn)

# ---- the camera pulls back to reveal the wheel (the bar after the hook; whoosh_long peaks at its centre, the dolly's peak speed ~1.2 s) and the comet runs once round the circle on "once every twenty-six thousand years"
H(1.1, "whoosh_long", g("whoosh_long", -3), rate=1.0, pan=(-0.25, 0.25))
H(T["lap0"], "whoosh_doppler", g("whoosh_doppler", -3), rate=0.8, pan=(-0.5, 0.5))     # the comet crosses the frame round the circle
H(T["lap1"] - 0.07, "rise_tone", g("rise_tone", 0), rate=1.0)                             # mode 'end': its last sample lands 70 ms before the closure ring
H(T["lap1"] - 0.03, "success_ding", g("success_ding", -3), take=1, rate=1.1226)             # A6 on the F# bar line; the closure ring (scenes/main.ts closurePulse: lap1 - 0.05)

# ---- "in a circle": the camera pushes in on the bar line of the first drop (the music's impact; its kick is KK(down[2])); the guide's route to the circle pops in (View menu F4 > Markings > Precession Circles) and its box is ticked; the dashed guide circle lights
H(down[2], "thunk_stamp", g("thunk_stamp", -5), rate=1.0, pan=0.1)
CRACK(down[2], 1, take=2)
H(t(L1, "circle") - 0.12, "ui_swipe", g("ui_swipe", 1), rate=1.1, pan=(-0.5, 0.0))
H(t(L1, "circle") + 0.16, "ui_confirm", g("ui_confirm", -6), take=1, rate=1.121, pan=-0.2)   # F#6 (F# bar)

# ---- "Slide the clock forward": the camera swings low and wide on the bar line (kick), the slide of the word; the pole is named again (its tag) and passes Polaris' name on "Polaris" (label)
H(down[4], "macro_tick", g("macro_tick", 1), rate=0.8, pan=0.2)
H(down[4] + 0.01, "whoosh_soft", g("whoosh_soft", -2), rate=0.9, pan=(0.4, -0.3))      # the kick: the camera swings wide on the bar line
H(t(L1, "slide") + 0.06, "whoosh_soft", g("whoosh_soft", -3), rate=1.1, pan=0.2)
H(t(L1, "pole") - 0.05, "ui_tick", g("ui_tick", 0), rate=0.95, pan=-0.2)                  # THE POLE tag again (scenes/main.ts: s('pole') - 0.05)
H(t(L1, "polaris") - 0.1, "lens_clink", g("lens_clink", -2), take=3, rate=0.731, pan=0.25)   # D7: the fifth of the G bar

# ---- 14,000 lands on the bar line, then the guide: the citation plate pops on the word "guide", the dimension line is drawn (extension lines, the line itself), "47" slams in on the next bar
H(T["land14"] - 0.06, "rise_short", g("rise_short", 0))                                  # ends 60 ms before the landing
H(T["land14"] - 0.015, "heavy_stamp", g("heavy_stamp", -2), rate=1.15)
CRACK(T["land14"] - 0.015, 9, take=1)
H(T["land14"] + 0.0, "hull_knock", g("hull_knock", -3), rate=0.8, pan=0.1)
H(T["land14"] + 0.02, "success_ding", g("success_ding", -3), take=2, rate=1.069)           # A6: the fifth of the D bar
H(t(L2, "guide") - 0.05, "ui_swipe", g("ui_swipe", 2), pan=(-0.6, -0.1))                  # the GUIDE §18.8 plate (scenes/main.ts dimension(): s('guide') - 0.05)
H(T["measure0"], "paper_slide", g("paper_slide", -1), rate=0.9, pan=-0.2)
H(T["measure0"] + 0.05, "macro_tick", g("macro_tick", 1), rate=0.9, pan=-0.2)
H(T["measure0"] + 0.5, "ui_tick", g("ui_tick", -1), rate=1.1, pan=0.25)                  # Polaris' label opens again for the measurement
H(T["n47"] - 0.03, "stopwatch_click", g("stopwatch_click", 1), rate=1.05)
H(T["n47"], "thunk_stamp", g("thunk_stamp", 4), rate=0.9)
CRACK(T["n47"], 9, take=2)
H(T["n47"] + 0.01, "lens_clink", g("lens_clink", 1), take=1, rate=0.7, pan=-0.2)           # C#7 (F# bar)
H(T["n47"] + 0.02, "ui_confirm", g("ui_confirm", -5), take=2, rate=0.7636)                 # C#6: an octave under the clink
H(T["n47"] + 0.04, "ui_swipe", g("ui_swipe", 0), rate=0.8, pan=(-0.6, 0.4))               # the brass glow runs along the dimension line (the hot overlay)

# ---- the catch: a short riser, the stamp comes down and prints on the bar line, the guide's tag swipes in
H(T["stamp"] - 0.06, "rise_short", g("rise_short", 0))
H(T["stamp"], "stamp", g("stamp", -3), rate=0.92)                                         # the stamp lands on the first words ("The catch"): the body is kept low so the words stay clear
H(T["stamp"], "heavy_stamp", g("heavy_stamp", -5), rate=0.88)
H(T["stamp"] + 0.02, "thunk_stamp", g("thunk_stamp", -4), rate=0.8)
CRACK(T["stamp"], 5, take=1)
H(T["stamp"] + 0.25, "ui_swipe", g("ui_swipe", 2), pan=(0.0, 0.5))
H(T["stamp"] + 0.3, "paper_slap", g("paper_slap", -4), rate=1.1)
H(t(L3, "drifting") - 0.1, "ui_tick", g("ui_tick", 0), rate=0.9, pan=0.25)                # the catch tag's third line: what does not work (MOON + PLANETS)

# ---- "the stars": a scanning sweep runs once round the chart; "Earth's wobble": the pole sweeps the whole circle (a low whoosh, the arm's ratchet) and the ink erases behind it
H(t(L3, "stars") - 0.1, "scan_sweep", g("scan_sweep", -2), length=1.4, fade=0.25, pan=(-0.5, 0.5))   # the picture's sweep is 1.4 s long (scenes/main.ts sw1 = sw0 + 1.4); a full 1.7 s of noise runs into "Full video" and hides "and"
H(T["wob0"] - 0.05, "whoosh_sub", g("whoosh_sub", -6), rate=0.9)
H(T["wob0"] + 0.35, "printer_feed", g("printer_feed", -8), rate=1.0, length=1.4, pan=(0.3, -0.3))
H(T["wob0"] + 1.9, "paper_rustle", g("paper_rustle", -1), rate=0.9, pan=-0.2)
H(T["wob0"] + 3.0, "paper_rustle", g("paper_rustle", -3), rate=1.1, pan=0.2)

# ---- the title plate: paper slides in, then a tick for each letter of STELLARIUM
H(T["title"] - 0.02, "paper_flip", g("paper_flip", 1), rate=1.05)
CRACK(T["title"], -3, take=1)                                                             # the final drop (the music's impact): a mid layer on the bar line (-3 dB: it lands on "Full", whose Whisper probability fell 0.92 -> 0.53 with the louder tick burst)
for i in range(10):
    H(T["title"] + 0.06 + i * 0.03, "ui_tick", g("ui_tick", -7), rate=0.9 + 0.045 * i, pan=-0.2 + 0.04 * i)
H(T["title"] + 0.48, "ui_ping", g("ui_ping", -6), take=1, rate=1.0)                       # A6: the fifth of the D bar

# ---- the subscribe graphic (scenes/main.ts: the kit's subscribe() runs from t0; it is drawn from t0 + 0.15, its first click on the word)
for dt, name, db, kw in [(0.15, "whoosh_soft", -18, {}), (0.9, "mouse_click", -12, {}), (0.92, "ui_blip", -16, {"take": 1, "rate": 1.082}), (1.45, "mouse_click", -13, {}), (1.47, "confirm_chime", -18, {"take": 1})]:   # ui_blip F#6 (the third of the D bar), confirm_chime A6 (the third of the F# bar)
    H(T["sub0"] + dt, name, db, **kw)
H(T["sub1"] + 0.1, "whoosh_soft", g("whoosh_soft", -2), rate=1.2)

# ---- home: the eye lands on Polaris on the music's last bar line, the camera is back in frame 0 (the loop); a riser that ENDS at the end of the piece is the release of frame 0's thump
H(T["home"] - 0.01, "stopwatch_click", g("stopwatch_click", 2), rate=1.0)
H(T["home"], "thunk_stamp", g("thunk_stamp", 3), rate=0.85)
CRACK(T["home"], 5, take=2)
H(T["home"] + 0.01, "lens_clink", g("lens_clink", 2), take=2, rate=0.7, pan=0.1)           # C#7 (F# bar)
H(T["home"] + 0.03, "success_ding", g("success_ding", -2), take=1, rate=0.944)             # F#6: the root of the last chord
H(E - 0.05, "rise_mid", g("rise_mid", -4), rate=1.3)

# ---- v3 (round-2 sound review of the Short, r2-short-sound_engineer.md): audio-only adjustments applied on top of the sheet above (the cue list is edited in place; nothing here changes the picture)
#  SS1 the first drop (4.644) and the final drop (24.644) were the only bar-line hits that did not register on a phone: more mid crack, a knock on the title;
#  SS2 bell partials / tick clusters on 'The', 'won't', 'Stellarium,', 'circle', 'years.', '47', 'day.', 'Full' covered the words: trimmed;
#  SS3 the bed is EQ'd for a phone (audio/music_eq.wav = ffmpeg -i audio/music_raw.wav -af "highpass=f=38:poles=2,lowshelf=f=110:g=-5:t=q:w=0.7,equalizer=f=250:t=q:w=0.8:g=3,equalizer=f=2600:t=q:w=0.8:g=-3,highshelf=f=7000:g=2" -c:a pcm_s24le audio/music_eq.wav; tools/mix_short.py MUSIC['file']);
#  SS5 the loop wrap: the F# button chord rings into the F# pad (music fade_out 0.03) and the closing riser is audible.
def _find(name, t, tol=0.02):
    for c in CUES:
        if c["name"] == name and abs(c["t"] - t) < tol:
            return c
    raise KeyError((name, t))


def dB(name, t, d, tol=0.02): _find(name, t, tol)["db"] += d
def DEL(name, t, tol=0.02): CUES.remove(_find(name, t, tol))


if "CUES" in globals() and "HALL" in globals():   # mix_short.py only (the standard sfx_mix.py keeps the sheet above)
    DEL("macro_tick", 0.90)
    dB("lens_clink", 0.04, -6)
    dB("ui_tick", 2.46, -5); dB("ticker_tick", 2.498, -8); dB("macro_tick", 2.510, -8)
    dB("lens_clink", 2.9696, -8); dB("ui_tick", 2.9796, -6)
    dB("lens_clink", 6.231, -6); dB("ui_tick", 6.241, -8); DEL("macro_tick", 6.3586); dB("ticker_tick", 6.3466, -5)
    dB("rise_tone", 9.05, -8)
    dB("lens_clink", 8.81, -8); dB("lens_clink", 12.25, -6); dB("lens_clink", 17.99, -7); dB("ui_confirm", 18.00, -4)
    c = _find("confirm_chime", 27.28); c["db"] -= 8; c["send"] = None
    dB("paper_flip", 24.6244, -6)
    dB("thunk_stamp", 4.6444, 6); dB("camera_shutter", 4.6444, 6)
    H(T["title"] + 0.02, "hull_knock", g("hull_knock", -9), rate=0.8, pan=0.0)   # a low knock under the final drop (SS1), kept light: it lands on "Full" (Whisper 0.92 clean -> 0.54 with the first version)
    dB("rise_mid", E - 0.05, 7)
    dB("whoosh_long", 1.10, -7, tol=0.05)       # its 2.5-6 kHz noise sat 9 dB over the voice's 't' of "won't" (0.90-1.18 s): the hook's one negation must be heard

# ---- RE-SOUND of 21 Dec 2026 (RUNBOOK section 18, owner feedback: "many, sometimes unnecessary, sound effects"): the SPARSE CUT. Everything above is the full design (the shipped dense mix; kept as sfx_cues.dense.py);
# the sparse mix keeps only the cues listed here, ONE per moment: a transition per scene cut, an impact on each reveal / stamp / key number, one riser, the hook hit and the loop's closing riser. This Short has no beds:
# the music bed and the pauses between the lines carry every gap (S6), no effect fills them. Why a list: analysis/sfx_sparse.py ranks every transition above every impact and sees layers by cue time only, so left
# alone it keeps a ui_swipe over the stamp of "The catch" and the 14,000 stamp as a camera click, and always throws the risers out (they sit 60 ms before their hit). Nothing is added and no level is changed:
# every line below is a cue of the sheet (after its v3 block). (time of the cue in the sheet, sound): the line it marks.
RESOUND_KEEP = [
    (0.02, "thump"),              # frame 0: the wheel is set down (the loop's thump, the hook hit)
    (1.10, "whoosh_long"),        # cut: the camera pulls back and reveals the wheel ("won't always be north")
    (4.64, "thunk_stamp"),        # the first drop, the camera pushes in on "Earth's axis wobbles in a circle"
    (9.10, "whoosh_soft"),        # "years." the camera swings wide on the bar line
    (13.91, "ui_swipe"),          # "the project's own guide says": the citation plate pops in
    (15.74, "heavy_stamp"),       # "14,000" lands on the bar line (key number)
    (17.98, "thunk_stamp"),       # "47" degrees slams in (key number)
    (20.14, "rise_short", "riser"),   # the riser into the stamp (see below: it keeps its place, only its cue time becomes its start)
    (20.20, "heavy_stamp"),       # "The catch:" the stamp prints (reveal)
    (24.62, "paper_flip"),        # "Full video": the title plate (the final drop)
    (25.96, "whoosh_soft"),       # the subscribe card slides in
    (29.09, "thunk_stamp"),       # home: the eye lands on Polaris on the last bar line (the loop's landing)
    (29.87, "rise_mid"),          # the closing riser that releases into frame 0's thump (the end sound, the loop)
]
if "CUES" in globals() and not globals().get("DENSE"):   # the standard analysis/sfx_mix.py and tools/mix_short.py; SFX_PROFILE=dense plays the whole sheet as shipped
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
    # what the cut removed, for out/sound_report.json (the profile's own report starts after this cut; the shipped dense mix had 104 hits: out/resound/dense/sfx_cues.json)
    RESOUND_STATS = {"effects_in_sheet_before_the_cut": len(_all), "kept_by_hand": len(_keep), "cut_by_hand": [[t, n] for i, t, n in _all if i not in _keep]}
    CUES[:] = [c for i, c in enumerate(CUES) if c["mode"] == "bed" or i in _keep]

