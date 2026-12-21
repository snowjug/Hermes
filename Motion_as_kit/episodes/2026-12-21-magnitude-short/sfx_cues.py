# The sound cue sheet of the Magnitude Short (analysis/sfx_mix.py runs it with cue, bed, typing, LY, DUR, EP in scope; snd/remix.py runs the same sheet and then masters the mix).
# The sound of the world is a NEWSROOM: typewriter keys for every letter the plate types (one strike per character, the plate's own times), rubber stamps that slam (EXTRA, STREAMED, ITS OWN BENCHMARK,
# WE DID NOT RUN IT, the FREE sticker), paper (every tear-off is a rip, every push a slide, every page lands with a slap), a printing press that clatters while the receipt prints and the cells are
# fetched, felt-marker squeaks for every ring and strike, odometer rolls under the counters, a till ding on 77 and the subscribe card's own cues (the card runs 1.3x faster than its kit timing).
# EVERY time below is read from data/events.json (written by the plate's own timeline: node tools/dump_events.mjs) or data/lyrics.json: nothing is typed in by hand, so a moved picture event moves its sound.
# Levels are PEAK targets before sfx_mix's own duck (the voice peaks near -3 dBFS): keys and ticks are texture (-24..-28), stamps and tears are the accents.
# flake8: noqa
import json, math
from pathlib import Path

from cues_lib import Sheet

S = Sheet(globals())
_EP = Path(EP)
_cat = json.loads((_EP.parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items() if k != "room_tone"})
MODE.update({"chalk_scratch": "raw", "eraser_swipe": "raw"})
EV = json.loads((_EP / "data" / "events.json").read_text(encoding="utf-8"))
T, CUTS = EV["T"], {c["id"]: c for c in EV["cuts"]}
E = DUR
# the music bed sits 0.6 dB higher than episode.json's music.db (a mix-time setting: the render's source hash covers episode.json, so it is set here, never there); snd/protect.py carves the bed under the words
# (+3 dB failed qa_audio's voice>music p10: 4.5 dB against the 6 dB floor; +1 dB with the phone-band bed shape measured 5.9: the music's drops meet the tails of the phrases; +0.6 with a gentler arc)
if CONFIG.get("music"):
    CONFIG["music"] = {**CONFIG["music"], "db": CONFIG["music"].get("db", -10) + 0.6}
assert abs(float(EV["E"]) - DUR) < 0.03, "data/events.json and data/audio.json disagree on the duration: run node tools/dump_events.mjs"
music_button = json.loads((_EP / "audio" / "music_meta.json").read_text(encoding="utf-8"))["last_bar_line"]    # the button chord of the music (29.116)
_hit = S.hit


def H(tt, name, db, **kw):
    """S.hit; a 'thump' (59-70 Hz: nothing a phone speaker plays) gets a hull knock under it, 5 dB lower, so every page settle and slam has a body of 110-650 Hz"""
    r = _hit(tt, name, db, **kw)
    if name == "thump":
        _hit(tt + 0.004, "hull_knock", db - 5.0, take=1 + int(tt * 3) % 2, pan=kw.get("pan", 0.0))
    return r


HERO = []                                                                    # the hits that get a 110-650 Hz body from snd/hero.py (after snd/protect.py): (time, pan[, target dB re voice + music])


def spread(text, t0, t1):
    """the plate's strikeTimes(): the non-space characters evenly between t0 and t1"""
    idx = [i for i, ch in enumerate(text) if ch != " "]
    m = max(1, len(idx) - 1)
    return [t0 + (t1 - t0) * k / m for k in range(len(idx))]


_kn = [0]


def typed(times, db=-24.0, pan=-0.08, every=1):
    """one key strike per typed character (the instants the plate strikes them). Round-1 sound critic: the old key_click / key_mech are 210-240 Hz knocks (the pitch of the voice's own F0), 27 dB under the
    voice, so the typed hook was silent on a phone. The strikes are now the clicks of the kit (ticker_tick takes 1-3 at rate 1.8-2.3 = a 2.3-2.9 kHz centroid, a ui_tick one time in six), +3 dB, and only
    the first strike of a row is the deeper key_mech; the pans alternate +-0.25 around the row's own"""
    last = -1.0
    first = True
    for j, tk in enumerate(times):
        if tk is None or tk < 0.04 or j % every:
            continue
        if tk - last < 0.028:
            continue
        last = tk
        k = _kn[0]; _kn[0] += 1
        pn = pan + (0.25 if k % 2 else -0.25) * (0.6 + 0.4 * ((k * 5) % 3) / 2.0)
        dbk = db + 7.0 + 0.7 * (((k * 7) % 5) - 2) / 2.0                    # +4 dB on round 1's first re-voicing: 51 % -> 76 % of the strikes within 12 dB of the voice in their own band
        if first:
            H(tk, "key_mech", dbk, take=1 + k % 2, rate=1.0, pan=pn)
            first = False
        elif k % 6 == 5:
            H(tk, "ui_tick", dbk - 1.0, rate=1.0 + 0.05 * (k % 3), pan=pn)
        else:
            H(tk, "ticker_tick", dbk, take=1 + k % 3, rate=1.8 + 0.12 * ((k * 5) % 4), pan=pn)


def cut_sounds(cid, rip=False, slap=True, whoosh="whoosh_soft", wdb=-21, body=-18, lead=0.0, wat=None, rdb=-20.5):
    """a cut: the rip / whoosh at its start, the paper slap and a low body where the new page settles"""
    c = CUTS[cid]; tb, td = c["tb"], c["td"]
    if rip:
        H(tb - 0.12 + lead, "paper_rip", rdb, take=1 + len(CUTS) % 2, pan=0.1)
    H(tb + td * 0.5 + lead if wat is None else tb + wat, whoosh, wdb, pan=-0.1)
    if slap:
        H(tb + td, "paper_slap", -20.5, pan=0.05)
    if body is not None:
        H(tb + td, "thump", body, rate=0.9)
    if rip:
        HERO.append((tb + td, 0.0, -10.0))                                   # the torn page settles: a body a phone plays (sound critic S11: the settles were -24 .. -29 dB)


def stamp_hit(t, big=True, db=-13.5):
    """a rubber stamp lands: the heavy knock (110-650 Hz body), a dry thunk on top and the slap of the paper; contact = t"""
    H(t, "heavy_stamp" if big else "stamp", db, take=1 + int(t * 10) % 2)
    H(t + 0.003, "hull_knock", db - 1.0, take=1 + int(t * 5) % 2)          # the body a phone plays: 110-650 Hz
    H(t + 0.005, "thunk_stamp", db - 3.5, take=1 + int(t * 7) % 3)
    H(t + 0.012, "paper_slap", db - 6.5)
    HERO.append((t, 0.0))                                                    # contact = t: the body is added after the duck and the per-word protection


def marker(t, length=0.5, db=-22.5, rate=1.15, pan=0.1):
    H(t, "chalk_scratch", db, length=length, fade=0.06, rate=rate, pan=pan)


# ---- the room: a faint air under everything (the music carries the rest), frame 0 = a key and the first typed letters
bed("room_tone", 0.0, DUR, -38.0, fin=0.0, fout=0.0)
H(0.0, "key_enter", -17.5, rate=1.0)
H(0.0, "ui_tick", -13.0)                                                   # frame 0: a click and a slap a phone can play (the key alone was 93-96 % under 150 Hz: the first 0.2 s was silent there)
H(0.0, "paper_slap", -15.0)
H(0.0, "paper_rustle", -23.0, length=0.8, fade=0.2)                        # -23 (was -30): it also fills the 100-200 ms hole between the click and the voice
H(0.2, "reverse_suck", -16.0)                                              # mode 'end': its last 0.2 s swell into the first word ('A' 0.20); the rustle take is silent for its first 0.2 s

# ---- B0 the front page: the headline is typed (every character the plate strikes), the EXTRA stamp slams on a beat, the counter rolls 12 -> 44, the benchmark machine's tag pops in
for row in EV["head"]:
    typed([x for x in row], db=-21.5)
    ends = [x for x in row if x is not None and x > 0.04]                  # a row struck before frame 0 (the first one) has no carriage return
    if ends:
        H(ends[-1] + 0.03, "key_enter", -19.0, rate=1.4)                   # the carriage return at the end of every headline row
        H(ends[-1] + 0.03, "ui_tick", -16.0)
stamp_hit(T["extra"], big=True, db=-13.0)
H(T["roll0"], "count_roll", -24.0, pan=0.05)
H(T["tagIn"], "ui_pop", -20.5, rate=1.1, pan=0.1)
H(T["roll1"] + 0.02, "ui_tick", -19.0, rate=1.2, pan=0.05)
c = CUTS["flip"]                                       # the ink blot: the page turns into its night edition
H(c["tb"] + 0.0, "whoosh_soft", -22.5, pan=-0.1)                       # in the pause before "A twelve gigabyte": nothing sits on the word itself
H(c["tb"] + 0.3, "thump", -21.0, rate=0.85)

# ---- B1 the pain page: torn in, typed, struck through in red marker, stamped STREAMED
cut_sounds("pain", rip=True, whoosh="whoosh_fast", wdb=-21.0, wat=0.06)
for row in EV["pain"]:
    typed([x for x in row], db=-23.5)
for k in range(3):
    marker(T["strike0"] + 0.12 * k, length=0.13, db=-22.0 + k * 0.6, rate=1.25 + 0.07 * k, pan=0.15 - 0.1 * k)
stamp_hit(T["streamed"], big=True, db=-13.0)

# ---- B2 the proof beat: the clipping spins onto the desk, the repo name is typed, the FREE sticker slaps on, the licence and the stars are ringed, the camera pushes in
c = CUTS["clip"]
H(c["tb"] + 0.05, "whoosh_doppler", -21.5, pan=0.0)
H(c["tb"] + c["td"], "paper_slap", -22.5)
H(c["tb"] + c["td"], "thump", -20.5, rate=0.9)
typed(spread("magnitudedev/magnitude", T["repoType0"], T["repoType0"] + 0.75), db=-24.5)
typed(spread("Apache-2.0 license", T["clipSettle"] + 0.1, T["clipSettle"] + 0.6), db=-24.5)
H(T["free"], "thunk_stamp", -14.0, take=2)                              # the FREE sticker: a dry thunk and the slap (the old 'stamp' take was a sub with no click: nothing a phone plays)
H(T["free"] + 0.012, "paper_slap", -15.5)
HERO.append((T["free"], 0.0, -8.0))
H(T["free"] + 0.01, "ui_pop", -19.5, rate=1.15)
marker(T["ringLic0"], length=T["ringLic1"] - T["ringLic0"], db=-23.0)
H(T["zoom"] - 0.02, "whoosh_fast", -19.5, pan=0.1)
H(T["zoom"] + 0.05, "thump", -17.0, rate=1.05)
H(T["starRoll0"], "count_roll", -24.0, pan=0.05)
H(T["starRoll1"] + 0.02, "ui_tick", -18.5, rate=1.1)
marker(T["ringStars0"], length=T["ringStars1"] - T["ringStars0"], db=-23.0, rate=1.05, pan=-0.1)

# ---- B3 the grid: pushed in, a header typed, a tick for each token (a new 5 % lights up), the lights go on in the dark
c = CUTS["grid"]
H(c["tb"] - 0.05, "paper_slide", -23.0, length=0.32, fade=0.1)      # both end before the first word of the line ("The", 10.66)
H(c["tb"] + 0.1, "whoosh_soft", -22.0, pan=0.1, length=0.5, fade=0.12)
H(c["tb"] + c["td"] + 0.02, "paper_slap", -20.5)
typed(spread("ABOUT 5 %", EV["setT"][0] - 0.05, EV["setT"][1] + 0.3), db=-24.5)
typed(spread("AWAKE PER TOKEN", EV["setT"][3] - 0.03, EV["setT"][5] + 0.1), db=-24.5)
for k, ts in enumerate(EV["setT"][:6]):
    H(ts + 0.01, "ui_tick", -15.0, take=1 + k % 2, rate=0.95 + 0.07 * k, pan=-0.1 + 0.04 * k)
    H(ts + 0.02, "ui_blip", -26.0, rate=0.9 + 0.05 * k, pan=0.1)
c = CUTS["night"]
H(c["tb"] + 0.38 - 1.0, "power_up", -24.0)             # the glide ends in its blip as the lit cells glow on the dark page
H(c["tb"] + 0.12, "whoosh_soft", -21.5)

# ---- B4 the tiers: the ink flows back to paper, the cells shuffle into three rows, labels pop in, the lit ones are fetched up with a press clatter
c = CUTS["tiers"]
H(c["tb"] + 0.12, "whoosh_soft", -20.5, pan=-0.1)
H(c["tb"] + c["td"] * 0.6, "thump", -17.5, rate=0.9)
H(T["split0"], "card_shuffle", -22.5, pan=0.05)
for t0, rate in ((T["cardTag"], 0.92), (T["ramTag"], 1.0), (T["ssdTag"], 1.1)):
    H(t0, "ui_pop", -20.5, rate=rate, pan=0.1)
for k, tf in enumerate((T["fetch0"], T["fetch1"], T["fetch2"])):
    H(tf, "printer_feed", -23.0, length=0.62, fade=0.1, rate=1.05 + 0.04 * k, pan=-0.1)
    H(tf + 0.1, "ui_swipe", -24.5, rate=1.1 + 0.08 * k, pan=0.1)
    H(tf + 0.52, "card_flip", -23.0, take=1 + k % 2, rate=1.0 + 0.05 * k, pan=0.1)
    H(tf + 0.54, "ui_tick", -19.5, rate=1.1 + 0.1 * k)

# ---- B5 the benchmark: the receipt is pushed in and prints, the stamp slams, the number floods the page in orange and rolls up, the till rings; the machine is torn open and drawn
c = CUTS["receipt"]
H(c["tb"] + 0.02, "paper_slide", -22.0)
H(c["tb"] + c["td"] * 0.5, "whoosh_soft", -21.0, pan=-0.1)
H(c["tb"] + c["td"] - 0.1, "paper_slap", -20.5)
H(c["tb"] + 0.2, "printer_feed", -23.0, length=0.9, fade=0.12, pan=0.05)
t0 = c["tb"] + 0.2
typed(spread("QWEN 4 35B A3B", t0, t0 + 0.3), db=-24.5)
typed(spread("44 GB ON DISK · NVFP4", t0 + 0.26, t0 + 0.56), db=-25.0)
stamp_hit(T["bench"], big=True, db=-13.0)
c = CUTS["speed"]
H(c["tb"] - 0.08, "reverse_suck", -21.0)
H(c["tb"] + 0.02, "heavy_stamp", -14.0, take=1)
H(c["tb"] + 0.02, "hull_knock", -15.0, take=2)
H(c["tb"] + 0.03, "thump", -16.5, rate=0.8)
H(c["tb"] + 0.05, "whoosh_fast", -20.5)
HERO.append((c["tb"] + 0.015, 0.0, -6.0))                               # the orange flood slams onto the page
H(T["roll77a"], "count_roll", -23.0, pan=0.05)
typed(spread("TOK/S", T["roll77a"] + 0.1, T["roll77a"] + 0.5), db=-24.0)
typed(spread("RTX 3060 + 32 GB RAM · ITS OWN BENCHMARK", T["roll77a"] + 0.2, T["roll77a"] + 0.55), db=-23.0, every=2)
t77 = round((T["roll77a"] + 0.8135 * (T["roll77b"] - T["roll77a"])) * 30) / 30    # the first frame the counter reads 77 (the till rang 0.22 s after it, on the 80 ms word "a")
H(t77, "success_ding", -19.5, pan=0.05, length=0.24, fade=0.08)         # +2 dB (sound critic S5): the voice says "seven" over 19.14-19.94, so -21.5 sat 7.2 dB under it; "tokens" (20.067) is still left alone by --keep-sfx
H(T["roll77b"], "thunk_stamp", -15.0)                                   # the 77 pops and shakes at T.roll77b: a dry thunk and the slap, plus a hero body (the old thump at t77 + 0.02 was not a hit)
H(T["roll77b"] + 0.012, "paper_slap", -17.0)
HERO.append((T["roll77b"], 0.0, -6.0))
cut_sounds("machine", rip=True, whoosh="whoosh_fast", wdb=-20.5, rdb=-17.5)
for k in range(3):
    H(T["machine0"] + 0.3 * k - 0.02, "ui_swipe", -23.0, rate=0.95 + 0.1 * k, pan=-0.2 + 0.2 * k)
    H(T["machine0"] + 0.3 * k + 0.27, "ui_pop", -20.5, rate=0.95 + 0.07 * k, pan=0.1)
typed(spread("RTX 3060 · 12 GB", T["machine0"], T["machine0"] + 0.34), db=-25.0, every=2)
marker(T["machineRing0"], length=T["machineRing1"] - T["machineRing0"], db=-23.0)

# ---- B6 the catch: pushed in, THE CATCH and THEIR NUMBERS typed, the highlighter swipes, WE DID NOT RUN IT is stamped; SLOW SSD floods the page red, SLOW WORDS is typed slowly
c = CUTS["catch"]
H(c["tb"] - 0.04, "whoosh_soft", -22.0, pan=-0.1)
typed(spread("THE CATCH", T["catchWord"], T["catchWord"] + 0.42), db=-21.0)
H(T["catchWord"] + 0.28, "thunk_stamp", -19.0, take=2)                   # after "catch:" has been said
H(T["catchWord"] + 0.28, "hull_knock", -20.0, take=1)
typed(spread("THEIR", T["their"], T["their"] + 0.22), db=-20.5)
H(T["their"] + 0.22, "ui_swipe", -22.0, rate=0.8, pan=0.1)
typed(spread("NUMBERS", T["their"] + 0.24, T["their"] + 0.62), db=-20.5)
stamp_hit(T["notrun"], big=True, db=-13.5)
c = CUTS["slow"]
H(c["tb"] - 0.05, "reverse_suck", -21.5)
H(c["tb"] + 0.08, "hull_knock", -15.0, take=2)                          # the red flood: a knock and a slap a phone can play (impact_medium was 99 % under 150 Hz and flammed against the bed's own drop 0.38 s later)
H(c["tb"] + 0.08, "paper_slap", -19.0)
H(c["tb"] + 0.1, "thump", -16.0, rate=0.8)
H(c["tb"] + 0.12, "whoosh_fast", -21.0)
typed(spread("SLOW SSD", T["slow0"], T["slow0"] + 0.5), db=-20.5)
H(T["slow0"] + 0.62, "key_enter", -21.0, rate=0.9)
typed(spread("SLOW", T["words0"], T["words0"] + 0.21), db=-23.5)
for k in range(5):                                      # WORDS, one slow key at a time (the plate types it 0.08 s apart)
    H(T["words0"] + 0.2 + 0.08 * k, "key_mech", -22.0, take=1 + k % 3, rate=0.88 + 0.03 * k)
    H(T["words0"] + 0.2 + 0.08 * k, "ticker_tick", -20.0, take=1 + k % 3, rate=1.4 + 0.1 * k, pan=-0.2 + 0.1 * k)     # the click on top: the deep key alone is a knock a phone cannot play
for k in range(8):                                      # the drive crawls: a slow tick
    H(T["words0"] + 0.15 + 0.2 * k, "tick_tock", -27.5, rate=0.9, length=0.22, fade=0.05)
l1, l2 = "OPEN ISSUES REPORT SPEEDS", "BELOW THE APP'S ESTIMATE."                     # the 8-word block of the red page: typed in 0.25 s
typed(spread(l1, T["fine"], T["fine"] + 0.12), db=-23.0, every=2)
typed(spread(l2, T["fine"] + 0.12, T["fine"] + 0.25), db=-23.0, every=2)

# ---- B7 the question: the red page is torn away, the front page returns and types the question, the card asks to subscribe, the question is backspaced away and "A 4" is struck again
cut_sounds("back", rip=True, whoosh="whoosh_fast", wdb=-20.5)
for row in EV["ask"]:
    typed([x for x in row], db=-24.0)
H(T["sub0"] - 0.08, "whoosh_soft", -24.5, pan=0.0)
SUBK = 1.3
for dt, name, db in [(0.02, "whoosh_soft", -24), (0.9, "mouse_click", -18), (0.92, "ui_blip", -22), (1.45, "mouse_click", -19), (1.47, "confirm_chime", -16)]:
    H(T["sub0"] + dt / SUBK, name, db)
H(T["sub1"] - 0.02, "whoosh_soft", -23.5, rate=1.15, pan=0.1)
gone = sorted(x for row in EV["askGone"] for x in row)
for j, tk in enumerate(gone):
    if j % 2 == 0:
        H(tk, "ticker_tick", -25.0, take=1 + j % 3, rate=1.8 + 0.12 * (j % 4), pan=(-0.2 if j % 4 else 0.2))
for j, tk in enumerate(sorted(set(EV["seam"]))):                         # "A 44 GB" struck again: one tick per letter (a space shares the next letter's instant)
    H(tk, "ticker_tick", -18.5, take=1 + j % 3, rate=1.9)
H(E - 0.12, "key_enter", -13.0, rate=1.05)               # the carriage return: frame 0 starts with the same key (the last 0.4 s was the quietest of the loop: -30.5 dBFS)
H(E - 0.004, "reverse_suck", -13.0, fade=0.004)          # mode 'end': it holds to the last sample (the master closes the edge), so the loop has no 25 ms cliff before frame 0's click
H(music_button, "paper_slap", -17.0)                     # the music's own button chord (29.116) is a pad under a breath: the slap gives it an edge a phone plays
HERO.append((5.983, 0.0, -7.0))                          # the music's drops (bar lines 5.983 / 14.658 / 24.778) get a body a phone plays
HERO.append((14.658, 0.0, -7.0))
HERO.append((24.778, 0.0, -7.0))
(Path(EP) / "out").mkdir(parents=True, exist_ok=True)
(Path(EP) / "out" / "hero_cues.json").write_text(json.dumps([{"t": round(h[0], 3), "pan": h[1], **({"target": h[2]} if len(h) > 2 else {})} for h in sorted(HERO)]), encoding="utf-8")


# ---- density guard: never more than 7 cues start inside any 100 ms (the quietest keys and ticks go first)
def _thin(limit=7, win=0.1):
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
        cand = [d for d in bad if d["name"] in ("ticker_tick", "key_mech", "key_click", "ui_blip", "tick_tock")]
        if not cand:
            return dropped
        victim = min(cand, key=lambda d: d["db"])
        CUES.remove(victim)
        dropped.append((round(victim["t"], 3), victim["name"]))


THINNED = _thin()
if THINNED:
    print("density guard dropped:", THINNED)
