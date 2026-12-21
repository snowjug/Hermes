# The sound cue sheet of the Rattle Short (analysis/sfx_mix.py runs it with cue, bed, typing, LY, DUR, EP in scope; snd/remix.py runs the same sheet and then masters the mix).
# The sound of the world is a THERMAL PRINTER and a till: a stepper-motor feed burst for every row the printer pushes out of its slot (the picture's own feed windows, data/events.json rows f0..f1,
# pitch from the paper speed h / (f1 - f0)), a room hum with faint relay ticks under everything, typed keys, felt-marker squeaks for every ring / underline / handwriting stroke, a paper rip + cutter
# thunk + whoosh for each of the tear-offs, rubber stamps on MOVED / CRASHED / BUILD REFUSED / PROOF (REFUSED the heaviest), a metal gate clang, pitched green ticks (a G# minor triad: the music's key), the
# star counter's roll, the subscribe card's own cues (the card runs 1.3x faster than its kit timing) and a stepper that winds up into the loop.
# EVERY time below is read from data/events.json (written by the plate's own timeline: node tools/dump_events.mjs) or data/lyrics.json: nothing is typed in by hand, so a moved picture event moves its sound.
# The takes of the printer world are synthesised by snd/rattle_sfx.py (numpy, seeded) and put into sfx_mix's take cache here: no generated file is needed.
# Levels are PEAK targets in dBFS before sfx_mix's own duck (the voice peaks at -2.5 dBFS, its words at -3..-14): ticks and texture sit 14-20 dB under the voice, the stamps and tears are the accents.
# Where a hit lands on the first syllable of a word (CRASHED, BUILD, PROOF, the line starts that are tears) the hit is split into a LOW body and an AIR layer with the middle (300 Hz - 4 kHz) left to the
# voice, a tear's rip comes BEFORE the tear (in the pause) and its thunk lands ON it, and the felt marker squeals above 3 kHz: snd/report.py measures the voice against everything else in every word's own window.
# Mix + master + measurements: snd/remix.py (never a bare sfx_mix.py for the final file: its loudnorm falls back to a dynamic mode on this mix; snd/master.py keeps the gain linear).
# ROUND 2 (after the round-1 sound critic, written for a PHONE speaker): the hero hits have a 350 Hz - 4 kHz body next to the sub (LP 1.0-1.6 kHz instead of 330-700 Hz, the 'air' layers from 2.5 kHz,
# their bodies cut short so they do not sit under the vowel), the sub layers are quieter and high-passed at 40 Hz, REFUSED lands 10 ms before the flood (in the closure of the 'b' of 'build') and the
# CRASH layers 40 ms before it (in the pause before 'crashes'), the music and the bed duck 7 dB for the 150 ms before CRASHED / BUILD REFUSED / PROOF, the voice is de-essed / EQ'd / gain-ridden /
# peak-limited inside the mix (snd/voice_chain.py: audio/voiceover* is never edited; the master limiter was taking 3-4.7 dB off the key words for the VOICE's own peaks), the music gets its phone EQ and
# its voice pocket at mix time (snd/music_post.py), snd/protect.py measures every word's margin and takes the music's mid band down where a quiet word is short of it, the frame-0 sound is a clunk +
# stepper wind, the catch's red ring has its own thunk + whoosh, the crash ticket's panic text is typed by a bed of soft ticks, rows fed early as blank paper get a tick when their text prints,
# the gate clang is the loudest metal moment, the till's bell is a brass register bell, a density guard keeps every 100 ms at 6 cues or fewer.
# flake8: noqa
import json, math, os, sys
from pathlib import Path

import numpy as np
from cues_lib import Sheet

S = Sheet(globals())
_EP = Path(EP)
sys.path.insert(0, str(_EP / "snd"))
import rattle_sfx as R   # noqa: E402
import voice_chain as VC   # noqa: E402
import music_post as MP   # noqa: E402

_cat = json.loads((_EP.parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items() if k != "room_tone"})
EV = json.loads((_EP / "data" / "events.json").read_text(encoding="utf-8"))
T, ROWS, TEARS = EV["T"], EV["rows"], EV["tears"]
E = DUR
assert abs(float(EV["E"]) - DUR) < 0.03, "data/events.json and data/audio.json disagree on the duration: run node tools/dump_events.mjs"
t = S.t
pk = lambda dbfs: dbfs + 1.0          # a take peaks at -1 dBFS: the cue dB that puts its peak at `dbfs`

# ---- the mix chain of round 2 (everything below runs inside sfx_mix.py; nothing outside out/ and work/ is written):
# (1) the VOICE stem goes through snd/voice_chain.py (de-ess, EQ, gain rides on the soft sentence-final words) before the sum, the duck follower and the stems;
#     the rides are the word windows of data/lyrics.json (the words never move: the voice is final)
VOICE_RIDES = [(W("This function", "list")["start"], W("This function", "list")["end"], 2.0),
               (W("In many", "runs")["start"], W("In many", "runs")["end"], 2.0),
               (W("It's Rattle", "preview")["start"], W("It's Rattle", "preview")["end"], 2.5),
               (W("It's Rattle", "days")["start"], W("It's Rattle", "days")["end"], 2.5)]
_decode0 = decode


def decode(path):
    x = _decode0(path)
    return VC.process(x, VOICE_RIDES) if Path(path).name == "voiceover.mp3" else x


# (2) the MUSIC file the mixer reads is audio/music_raw.wav (make_music.py) after snd/music_post.py: phone EQ, the 150 ms air gap before the hero hits (read from events.json), the longer button ring
_music_mix = MP.build(os.environ.get("RATTLE_MUSIC_SRC") or None, None, EV, decode(_EP / "audio" / "voiceover.mp3"))
if CONFIG.get("music"):
    CONFIG["music"] = {**CONFIG["music"], "file": os.path.relpath(_music_mix, _EP / "audio")}
    for _k in ("db", "duck"):                          # tuning loops only (snd/remix.py never sets these): RATTLE_DB / RATTLE_DUCK
        if os.environ.get("RATTLE_" + _k.upper()):
            CONFIG["music"][_k] = float(os.environ["RATTLE_" + _k.upper()])
HITS = [T[k] for k in MP.P["hits"] if k in T]      # the hero hits that get an air gap (music + bed)

# ---- the balance of the TEXTURE (a dB offset per sound name, added to every cue of that sound by the one wrapper below): the hits and tears are set at their cues,
# the texture is set here after the per-word measurements (snd/report.py: the voice stays >= 6 dB over everything else in 300 Hz - 4 kHz in every word)
OFFS = {"rtmarker": 2.5, "rtwrite": 2.5, "ticker_tick": 1.5, "key_mech": 1.0, "key_enter": 1.0, "ui_swipe": 2.0, "rtchirp": 3.0, "rtclunk": 2.5}
_hit = S.hit


def _balanced(tm, name, db, **kw):
    off = 2.5 if name.startswith("rtfeed") else OFFS.get(name, 0.0)
    return _hit(tm, name, db + off, **kw)


S.hit = _balanced


def exact(tm, name, dbfs, **kw):
    """a cue whose take peaks at dbfs, without the texture offset of the wrapper (for the beds that must not be louder than a stated level)"""
    return _hit(tm, name, dbfs + 1.0, **kw)

# ---- the library of this episode: the printer's own takes go into sfx_mix's cache (so --dry knows them and a plain sfx_mix run needs no file)
LOCAL = {}


def local(name, arrs, mode="onset"):
    LOCAL[name] = [np.array(a, np.float32) for a in arrs]
    _cache[name] = [np.array(a, np.float32) for a in arrs]
    MODE[name] = mode


class _Lib:
    """the kit's audio/sfx folder plus this episode's synthesised takes (only glob() is used by sfx_mix.py)"""
    def __init__(self, base):
        self.base = base

    def glob(self, pat):
        name = pat[:-6] if pat.endswith("_*.mp3") else None
        if name in LOCAL:
            return [Path(f"{name}_{k + 1}.local") for k in range(len(LOCAL[name]))]
        return self.base.glob(pat)


SFX = _Lib(SFX)


def kit(name, k=1):
    """a decoded take of the kit library (peak -1 dBFS), for processing into a local variant"""
    return takes(name)[k - 1].copy()


# ---- the rows the printer feeds: one stepper burst each (the picture's feed window f0..f1; pitch from the paper speed, never the same burst twice)
FEEDS = [r for r in ROWS if r["f0"] > -50 and r["f1"] - r["f0"] >= 0.035 and r["f0"] > 0.27]     # every feed window gets a burst; the headline rows are pre-printed (f0 = -100): frame 0 is a clunk + wind, no feed
STEP_HZ = 215.0                                                    # rattle_sfx.feed(): steps per second at pitch 1.0
SCALE = [185.0, 207.65, 220.0, 246.94, 277.18, 311.13]            # F#3 G#3 A3 B3 C#4 D#4: the stepper's note is a degree of the music's key (G# phrygian)
for i, r in enumerate(FEEDS):
    d = r["f1"] - r["f0"]
    speed = r["h"] / d                                           # px of paper per second
    pitch = float(np.clip((speed / 520.0) ** 0.5, 0.82, 1.4))
    pitch = min(SCALE, key=lambda hz: abs(hz - STEP_HZ * pitch)) / STEP_HZ     # faster paper = a higher degree of the scale
    spin = 0.02 if d > 0.12 else 0.012
    local(f"rtfeed{i:02d}", [R.feed(d, pitch, seed=100 + i, spin=spin, settle=d >= 0.12)], "raw")
local("rtclunk", [R.clunk_wind(0.26, 246.94 / STEP_HZ, seed=7)], "raw")                  # frame 0: a clunk (the head drops onto the paper) and the motor, already on B3 (the speed the chirp ends on), winding down
local("rtchirp", [R.chirp(1.0, 70.0, 246.94, seed=3)], "raw")                              # the wind-up into the loop, 1 s (ends on B3 steps/s: the clunk's motor takes it over)
_bed = R.printer_bed(E).astype(np.float64)
_bed = _bed * MP.dip_curve(len(_bed), HITS)                                                # the room goes quiet for 150 ms before every hero hit (the take is exactly one episode long: sample = time)
local("rtbed", [_bed.astype(np.float32)], "raw")
local("rttear", [R.tear(s, 1.0 + 0.1 * (s % 3)) for s in range(5)], "raw")
local("rtmarker", [R.marker(1.1, 20 + s, 3300 + 150 * s, 4300 + 200 * s) for s in range(4)], "raw")       # a felt tip squeals high (3-5.5 kHz), above most of the voice's vowels
local("rtwrite", [R.marker(0.7, 30 + s, 3500 + 120 * s, 4400 - 100 * s, strokes=6) for s in range(2)], "raw")
local("rtclang", [R.clang(1, 150.0), R.clang(2, 138.0)], "raw")
local("rtglitch", [R.crash_glitch(1), R.crash_glitch(2)], "raw")
local("rtbell", [R.bell(1661.2, 0.8, seed=5), R.bell(1975.5, 0.8, seed=6)], "onset")           # the till's bell: G#6 (the key's tonic) and B6 (its minor third)


def _lp(name, k, f, order=4, tame=0.0, decay=None):
    return _tamed(R.norm(R.lp(kit(name, k).astype(np.float64), f, order), -1.0), tame, decay)


def _hp(name, k, f, order=2, tame=0.0, decay=None):
    return _tamed(R.norm(R.hp(kit(name, k).astype(np.float64), f, order), -1.0), tame, decay)


def _tamed(x, db, decay=None):
    """the take's own transient shaved by `db` with a fast limiter (1 ms look-ahead, 12 ms release), then its body cut short (exp(-t / decay) after the first 25 ms: the knock stays, the ring that
    would sit under the vowel of CRASHED / BUILD / PROOF goes) and normalised back to -1 dBFS: a hit that lands on the first syllable of a key word costs the master limiter less and masks less"""
    x = np.asarray(x, np.float64)
    if db:
        x, _ = VC.peak_limit(x, -1.0 - db, 1.0, 12.0)
    if decay:
        t = np.arange(len(x)) / 48000.0
        x = x * np.exp(-np.maximum(t - 0.025, 0.0) / decay)
    return R.norm(x, -1.0) if (db or decay) else x.astype(np.float32)


# the big hits are split into a LOW body (the thump and the knock, 'a stamp'), a KNOCK a phone plays (a low-pass at 1.0-1.6 kHz instead of 330-700 Hz: the body of the kit's stamp is 350-1100 Hz) and an AIR layer from
# 2.5 kHz (the click and the ring), the sub is a separate, quieter layer: stamps land on the first syllable of CRASHED / BUILD / PROOF, snd/report.py measures the voice against all of it in every word's window
local("rtstampL", [_lp("heavy_stamp", k, 1100, tame=3.0, decay=0.08) for k in (1, 2)], "raw")
local("rtstampH", [_hp("heavy_stamp", k, 2500) for k in (1, 2)], "raw")
local("rtstampLp", [_lp("stamp", k, 1000, tame=3.0, decay=0.08) for k in (1, 2)], "raw")
local("rtstampHp", [_hp("stamp", k, 2500) for k in (1, 2)], "raw")
local("rtthunkL", [_lp("thunk_stamp", k, 1600, tame=3.0, decay=0.08) for k in (1, 2, 3)], "raw")
local("rtthunkH", [_hp("thunk_stamp", k, 2500) for k in (1, 2, 3)], "raw")
local("rtsub", [_hp("sub_drop", k, 40, 4, tame=2.0, decay=0.15) for k in (1, 2)], MODE["sub_drop"])        # the kit's sub_drop without the part below 40 Hz (no speaker plays it, the limiter pays for it)

# ---- 0.0: the bed under everything (exactly one episode long and periodic: it wraps across the loop seam without a step), and frame 0
BED_RMS = -43.0
bed("rtbed", 0.0, DUR, BED_RMS + 10.5, fin=0.0, fout=0.0)
S.hit(0.0, "rtclunk", pk(-19), pan=-0.05)

# ---- every row feed
for i, r in enumerate(FEEDS):
    d = r["f1"] - r["f0"]
    S.hit(r["f0"] - 0.003, f"rtfeed{i:02d}", pk(-21 + (1.5 if d > 0.25 else 0.0)), pan=0.04 * ((i % 3) - 1))

# ---- rows fed early as BLANK paper whose text prints later (the picture keeps the labels clear of the printer lip): the feed sound sits on the feed, and a soft tick on the moment the text appears
for i, r in enumerate((r for r in ROWS if r["f0"] > -50 and r["a"] - r["f1"] > 0.3)):
    exact(r["a"], "ticker_tick", -22.0, take=1 + i % 3, rate=1.1 + 0.04 * i, pan=0.05)

# ---- the hook: the typed headline (one key per letter, a deeper key for each space), the strike, the counter's roll, the MOVED stamp
HEAD = [(5, 3, 3), (6, 5, 3)]
KEYS = [("ticker_tick", 1), ("key_mech", 1), ("ticker_tick", 2), ("key_mech", 2), ("ticker_tick", 3), ("key_mech", 3)]
spaces = [set(), set()]
for li, lens in enumerate(HEAD):
    pos = 0
    for n in lens[:-1]:
        pos += n
        spaces[li].add(pos)
        pos += 1
KEYTIMES = []
for li, seq in enumerate((EV["type1"], EV["type2"])):
    ok = len(seq) == sum(HEAD[li]) + len(HEAD[li]) - 1
    last = -1.0
    for j, tk in enumerate(seq):
        kk = li * 20 + j
        if tk - last < 0.026:          # a burst of keys 20 ms apart reads as one stroke: keep the first (no more than ~6 sounds in 100 ms)
            continue
        last = tk
        KEYTIMES.append(tk)
        if ok and j in spaces[li]:
            S.hit(tk, "key_enter", pk(-16), rate=0.95 + 0.03 * (kk % 3), pan=-0.1)
        else:
            nm, take = KEYS[kk % len(KEYS)]
            S.hit(tk, nm, pk(-17.5 + 0.8 * ((kk * 7) % 5 - 2) / 2.0), rate=0.94 + 0.045 * ((kk * 5) % 4), take=take, pan=-0.12 + 0.06 * (kk % 5))


def ease_inv(y, f):
    lo, hi = 0.0, 1.0
    for _ in range(40):
        m = (lo + hi) / 2
        lo, hi = (m, hi) if f(m) < y else (lo, m)
    return (lo + hi) / 2


in_out_cubic = lambda u: 4 * u ** 3 if u < 0.5 else 1 - (-2 * u + 2) ** 3 / 2
out_cubic = lambda u: 1 - (1 - u) ** 3

# the red marker strikes the 1 (a short stroke), the digit rolls 1 -> 0 (an odometer: ticks denser in the middle of the ease), then the rubber stamp MOVED lands
S.hit(T["strike"], "rtmarker", pk(-21), take=1, length=0.16, fade=0.03, rate=1.15, pan=0.1)
n = 8
for i in range(n):
    u = ease_inv((i + 0.5) / n, in_out_cubic)
    tk = T["roll0"] + (T["roll1"] - T["roll0"]) * u
    if min(abs(tk - k) for k in KEYTIMES) < 0.014:                       # never on top of a typed key
        tk += 0.016
    S.hit(tk, "ticker_tick", pk(-19), rate=1.1 - 0.06 * i / n + 0.05 * (i % 2), take=1 + i % 3, pan=0.05)
S.hit(T["moved"] + 0.02, "rtthunkL", pk(-5.5), take=1)
S.hit(T["moved"] + 0.02, "rtstampLp", pk(-8.5), take=2, rate=1.05)
S.hit(T["moved"] + 0.02, "rtthunkH", pk(-11.5), take=1)

# ---- the tear-offs: the paper rips across the serrated bar (in the pause before the line that starts on the tear), the cutter lets go ON the tear (a thump + tink) and
# the ticket whips away; five different takes, a different pitch and side each time. The take's thunk sits TEAR_LEAD after its start: the cue is put that much earlier
for i, tt in enumerate(TEARS):
    rate = [1.0, 1.05, 0.96, 1.02, 0.93, 1.08][i % 6]
    quiet = 1.0 if i in (2, 7) else 0.0
    under_word = 2.0 if any(abs(tt - l["start"]) < 0.06 for l in LY) and i not in (0, 1, 2, 6, 10) else 0.0   # a tear that lands on a line's first syllable (Here, It's The So): 2 dB lower
    S.hit(tt - R.TEAR_LEAD / rate, "rttear", pk(-9.0 - quiet - under_word), take=1 + (i * 2) % 5, rate=rate, pan=[-0.2, 0.2, 0.1, -0.15, 0.25][i % 5])

# ---- ticket 1, the code: a pointer picks item 1 of the three-item list (a soft pick on the cell that inverts)
if "listPtr0" in T:
    S.hit((T["listPtr0"] + T["listPtr1"]) / 2, "ui_swipe", pk(-24), rate=1.15, pan=-0.1)
    S.hit(T["listPtr1"], "ui_tick", pk(-16), take=2, rate=0.9, pan=-0.1)
    S.hit(T["listPtr1"] + 0.01, "soft_tap", pk(-20), take=2)

# ---- ticket 2, LOOK: a red ring is drawn round the function body and "no bounds check" is written in marker
S.hit(T["lookBr0"], "rtmarker", pk(-21), take=2, length=T["lookBr1"] - T["lookBr0"], fade=0.05, pan=0.15)
S.hit(T["noCheck0"], "rtwrite", pk(-20), take=1, length=T["noCheck1"] - T["noCheck0"], fade=0.05, pan=-0.15)

# ---- ticket 3, BEFORE: the pointer runs along the ruler past the end of the list, then the crash: a digital error (low body + glitch above 3.5 kHz) and the stamp's knock, the middle left to "crashes"
S.hit((T["ptrC1"] - 0.85 + T["ptrC1"]) / 2, "ui_swipe", pk(-22), rate=0.8, pan=0.1)
tc = T["crash"]
S.hit(tc - 0.02, "rtglitch", pk(-9), take=1)               # the crash layers lead by 20 ms (round 2: they led the picture's flash by 37-57 ms): the mid body still lands in the 140 ms pause between 'index' and 'crashes', not on the word
S.hit(tc - 0.01, "rtthunkL", pk(-6.5), take=2)
S.hit(tc - 0.01, "rtthunkH", pk(-11), take=2)
S.hit(tc - 0.02, "rtsub", pk(-15), take=1, rate=1.1)
# the panic message is TYPED by character on the crash ticket (about 14 ms a character from T.panicType0): a quiet bed of ~30 soft ticks, never louder than the voice
tp0 = T.get("panicType0", tc + 0.1)
tp1 = T.get("panicType1", tp0 + 0.9)
NT = 30
for i in range(NT):
    tk = tp0 + (tp1 - tp0) * (i + 0.5) / NT + 0.004 * (((i * 7) % 5) - 2)
    nm, take = (("key_mech", 1 + i % 3) if i % 7 == 3 else ("ticker_tick", 1 + i % 3))
    exact(tk, nm, -24.0 + 1.2 * (((i * 5) % 4) - 1.5) / 1.5, rate=0.95 + 0.04 * ((i * 3) % 4), take=take, pan=-0.08 + 0.04 * (i % 5))

# ---- ticket 4, AFTER: the contract is ringed, the proof zone slides in, three green ticks climb a G# minor triad, the gate slams on the 7, "No proof, no build."
S.hit(T["ringReq"], "rtmarker", pk(-24), take=3, length=0.55, fade=0.05, pan=0.1)      # -3 dB: it starts with 'each' (10.25)
S.hit(T["zone"] + 0.1, "ui_swipe", pk(-22), pan=0.15)
S.hit(T["zone"] + 0.33, "ui_pop", pk(-19), rate=1.1, pan=0.15)
for k, rate in enumerate((0.859, 1.082, 1.444)):                      # B6, D#7, G#7 (ui_tick's ping is 2.3 kHz)
    tk = T["tick0"] + k * T["tickSp"]
    S.hit(tk, "ui_tick", pk(-16 + 0.8 * k), take=1, rate=rate, pan=-0.1 + 0.1 * k)
S.hit(T["tick0"] + 2 * T["tickSp"] + 0.01, "success_ding", pk(-24), take=1, rate=1.4, pan=0.1)
S.hit(T["gateHit"] - 0.06, "ui_swipe", pk(-21), rate=1.25, pan=-0.05)      # the 7 runs at the gate
tg = T["gateHit"]
S.hit(tg, "rtclang", pk(-5.5), take=1)                                     # the picture's hit at the gate is bigger (a camera punch, a dark blink): the clang stays the loudest metal sound of the piece but 3 dB lower (round 2: it masked 'in range.', phone margin 3.6 dB)
S.hit(tg + 0.1, "ui_toggle_off", pk(-23), take=1, pan=0.1)                # the lights come back after the 0.1 s blink
tr_ = T["refused"]
S.hit(tr_ - 0.04, "reverse_suck", pk(-20), take=1)                         # the riser: ends on the stamp
S.hit(tr_ - 0.01, "rtstampL", pk(-8.5), take=2)                            # BUILD REFUSED, the heaviest hit of the piece: a knock a phone plays (the low-pass is at 1.1 kHz), air above 2.5 kHz, a quieter sub; 10 ms ahead of the flood: it lands in the closure of the 'b' of 'build', not on its vowel
S.hit(tr_ - 0.01, "rtstampH", pk(-11), take=2)
S.hit(tr_ - 0.01, "rtthunkL", pk(-9), take=1, rate=0.9)
S.hit(tr_ - 0.03, "rtsub", pk(-15), take=2, rate=0.95)

# ---- the proof beat: licence ringed (APACHE-2.0), the FREE bar, "research preview" underlined, the star count rolls up, a ring closes round it, the date span
S.hit(T["ringLic"], "rtmarker", pk(-21), take=4, length=0.7, fade=0.06, pan=-0.1)
S.hit(T["underBy0"], "rtmarker", pk(-27), take=1, length=T["underBy1"] - T["underBy0"], fade=0.08, rate=0.92, pan=0.1)
n = 18
for i in range(n):
    u = ease_inv((i + 0.5) / n, out_cubic)
    S.hit(T["starsUp0"] + (T["starsUp1"] - T["starsUp0"]) * u, "ticker_tick", pk(-20.5), rate=1.25 - 0.3 * i / n + 0.04 * (i % 3), take=1 + i % 3, pan=0.05)
S.hit(T["starsUp1"] + 0.02, "ui_tick", pk(-17), take=1, rate=1.082, pan=0.05)
S.hit(T["ringStars"], "rtmarker", pk(-21), take=2, length=0.5, fade=0.05, rate=1.05, pan=0.1)
S.hit(T["span0"] + 0.08, "rtmarker", pk(-26), take=3, length=max(0.3, T["span1"] - T["span0"] - 0.08), fade=0.05, pan=-0.1)      # 80 ms later and 3 dB lower: 'under three' is spoken over it
UNDER_SET = T["span1"] - 0.06 + 0.02                                        # the label UNDER 3 DAYS has settled (it fades in over span1 - 0.2 .. span1 - 0.06): between 'three' and 'days'
S.hit(UNDER_SET, "rtthunkL", pk(-19), take=3, rate=1.1)                       # lighter than the big stamps

# ---- the catch: a ring round PRODUCTION
S.hit(T["boxProd"], "rtmarker", pk(-21), take=4, length=0.45, fade=0.05, pan=0.1)
S.hit(T["boxProd"], "rtthunkL", pk(-10), take=2, rate=0.95)                    # the ring slams on the picture (a red flood, a camera punch): a thunk + a short whoosh; any louder and the 60 ms 'in' under it falls under 6 dB
S.hit(T["boxProd"], "rtthunkH", pk(-16), take=3)
S.hit(T["boxProd"] - 0.04, "whoosh_fast", pk(-25), pan=0.1)

# ---- the answer: the pointer lands on cell 2 and ticks green; the PROOF stamp (+ a bell on the key's tonic) after a short lift
S.hit(T["ptr2"] + 0.06, "ui_swipe", pk(-23), rate=1.3, pan=-0.1)
S.hit(T["tick2"], "ui_tick", pk(-13), take=1, rate=1.444, pan=0.05)
S.hit(T["proof"] - 0.06, "rise_short", pk(-21), take=1)
S.hit(T["proof"] + 0.02, "rtstampLp", pk(-6), take=1)
S.hit(T["proof"] + 0.02, "rtstampHp", pk(-10.5), take=1)
S.hit(T["proof"] + 0.02, "rtthunkL", pk(-6.5), take=3, rate=1.1)
S.hit(T["proof"] + 0.03, "success_ding", pk(-24), take=1, rate=2.119)    # G#7: a short bright tink with the stamp, far under the "f" of "proof"
S.hit(T["proof"], "rtsub", pk(-15), take=1, rate=1.2)
S.hit(S.t("So where", "proof", end=True) + 0.03, "rtbell", pk(-13), take=1)   # the till rings on G#6 as the last word ends (a register bell in the printer's family, not the library's sine ding)

# ---- the end card (scenes/main.ts runs the kit's subscribe card 1.3x faster than its kit timing: kit offsets / 1.3) and the wind-up into the loop
SUBK = 1.3
for dt, name, db in [(0.02, "whoosh_soft", -24), (0.9, "mouse_click", -18), (1.45, "mouse_click", -19)]:
    S.hit(T["sub0"] + dt / SUBK, name, db)
S.hit(T["sub0"] + 1.47 / SUBK, "rtbell", pk(-17), take=2)                      # the subscribe 'ding' is the till again, on B6 (the key's minor third): no library chime
S.hit(T["sub1"] - 0.02, "whoosh_soft", pk(-23), rate=1.15, pan=0.1)           # the card drops away
S.hit(E - 1.0, "rtchirp", pk(-15))                                            # the stepper winds up for a second and the clunk at frame 0 takes it over (the concept of the loop, now audible)


# ---- density guard: never more than 6 cues start inside any 100 ms (the quietest ticks go first: they are texture, the star count's roll is dense where its ease starts)
def _thin(limit=6, win=0.1):
    dropped = []
    while True:
        cs = sorted((c for c in CUES if c["mode"] != "bed"), key=lambda c: c["t"])
        bad = None
        for i, c in enumerate(cs):
            inside = [d for d in cs[i:] if d["t"] < c["t"] + win - 1e-9]
            if len(inside) > limit:
                bad = inside
                break
        if bad is None:
            return dropped
        cand = [d for d in bad if d["name"] in ("ticker_tick", "key_mech")]
        if not cand:
            return dropped
        victim = min(cand, key=lambda d: d["db"])
        CUES.remove(victim)
        dropped.append((round(victim["t"], 3), victim["name"]))


THINNED = _thin()
if THINNED:
    print("density guard dropped:", THINNED)
