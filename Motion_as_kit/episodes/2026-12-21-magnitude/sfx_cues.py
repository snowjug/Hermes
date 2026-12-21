# The sound cue sheet of the Magnitude video (a night library), run by analysis/sfx_mix.py (cue, bed, typing, LY, DUR, EP, MODE in scope).
# Every effect sits on something scenes/main.ts shows, with the same word anchors and, for the books and the token pulses, the same schedule (data/events.json,
# written by tools/dump_events.mjs from tl.ts): the punch of 249 GB, the pull-back to the lamp, the brass bell of "it runs", the library card (slap, stamp,
# typewriter, the rolling star count), the wave over the wall and the token glows, the cart that rolls in, the books that land on the desk and the cart and the
# early arrivals before every pulse, the benchmark cards, the three slips, the stamped catch cards, the closing bell and the subscribe card.
# The world's sound is the 'magnitude-video' kit: paper (flicks, slides, a riffle), wood (book knocks), brass (the desk bell, in F major like the music), typewriter keys,
# rubber stamps; the catch has no bells, only stamps. Round-1 sound critic (21 Dec): stamps land on the picture's contact (+0.13 s), no glass or UI-pack sounds, every
# pitched cue on a note of F major, bells out of the words (a bell that would land on a word moves to the gap after it), eased tick spacing, humanised repeats.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
EV = json.loads((Path(EP) / "data" / "events.json").read_text(encoding="utf-8"))
BOOST = 5.5                                                                    # the cues are ducked with the music under the voice: a measured boost keeps the world audible
# the bed (mix-time settings live here, never in episode.json: the render's source hash covers that file). Round 1: the bed was the quietest of the long-form pieces (19.2 dB under the
# voice, the others 15-16.5) and its duck followed every syllable; snd/protect.py now carves the mids under the words, so the broadband duck is lighter and the bed 2 dB higher.
if CONFIG.get("music"):
    CONFIG["music"] = {**CONFIG["music"], "db": -10.5, "duck": 4.0}
g = lambda n, d=0.0: _cat[n]["gain_db"] + d + BOOST
t = S.t
_hit = S.hit
PAN_W = 1.3                                                                    # the cues were nearly mono: pans are widened by 30 %
HERO = []                                                                      # the stamps: snd/hero.py adds a 110-650 Hz body to each (measured against the voice and the bed), after snd/protect.py
WORDS = [(w["start"], w["end"]) for l in LY for w in l["words"]]
hum = lambda i, a: a * (((i * 7919) % 101) / 50.0 - 1.0)                      # a deterministic +-a for repeated sounds
EASE_OUT = lambda u: 1 - (1 - u) ** (1 / 3)                                    # tick spacing of a count-up that eases out (the picture's outCubic): dense first, sparse at the end


def H(tt, name, db, **kw):
    """S.hit with wider pans"""
    if "pan" in kw:
        kw["pan"] = max(-0.9, min(0.9, kw["pan"] * PAN_W))
    return _hit(tt, name, db, **kw)


def off_word(tt, slack=0.3):
    """tt when it lies in a gap; else the first gap after it (the end of the word + 30 ms, again when that lands in the next word) when that is within `slack`; None when it cannot move"""
    t0 = tt
    for _ in range(6):
        hit = next(((s, e) for s, e in WORDS if s - 0.03 <= tt < e), None)
        if hit is None:
            return tt
        tt = hit[1] + 0.03
        if tt - t0 > slack:
            return None
    return None


def B(tt, n, db, free=False, slack=0.3, **kw):
    """A desk bell on the note n semitones above F6 (F major: 0 F, 2 G, 4 A, 5 Bb, 7 C, 9 D, 11 E, 12 F; negative = lower). The takes are F6, A6 and C7; the rate is semitone-exact.
    A bell that would land on a spoken word moves to the gap after it, or loses 4 dB when it cannot (free=True: it is meant to sit on the word)."""
    if not free:
        ts = off_word(tt, slack)
        if ts is None:
            ts, db = tt, db - 4.0
        tt = ts
    take, base = min(((1, 0), (2, 4), (3, 7)), key=lambda b: abs(n - b[1]))
    kw.setdefault("length", 1.2)
    kw.setdefault("fade", 0.5)
    return H(tt, "desk_bell", db, take=take, rate=2.0 ** ((n - base) / 12.0), **kw)


def K(tt, db, take=None, i=0, rate=1.0, pan=0.0, **kw):
    """A knock: a book set on the wall's shelf or the desk (take 1 heavy, 3 light). Without a take it cycles; the pitch is humanised by +-5 %."""
    take = take or (i % 3) + 1
    return H(tt, "book_knock", g("book_knock", db), take=take, rate=rate * (1.0 + 0.05 * hum(i, 1.0)), pan=pan, **kw)


Q = ["A 249 GB", "That's the makers'", "It's Magnitude", "How? Big", "So Magnitude keeps", "Its benchmark page", "The app measures", "The catch:", "A slower S", "And open models", "Still: free"]
W = lambda i, w, n=0, end=False: t(Q[i], w, n, end)
L = [t(q) for q in Q]
beat = 60.0 / 82.0

# ---- under everything: a quiet reading room
bed("room_tone", 0.0, DUR, g("room_tone", 4.0), fin=0.03)

# ---- hook: 249 GB lands on frame 0, the camera pulls back from the wall to the lamp, it runs
H(0.02, "heavy_stamp", g("heavy_stamp", -5))
H(0.02, "sub_drop", g("sub_drop", -2))
H(0.04, "thump", g("thump", -6))
tOne, t32, tCard, tRuns = W(0, "One"), W(0, "32"), W(0, "card"), W(0, "runs")
H(tOne + 0.225, "whoosh_long", g("whoosh_long", 1), pan=-0.2)                    # the pull-back: its peak on the midpoint of the number's shrink (3.54-4.49)
H(tOne + 0.35, "paper_rustle", g("paper_rustle", -4), length=1.6, fade=0.5)
K(tOne + 0.55, -7, take=2, rate=1.0, pan=-0.3)                                   # THE MODEL plate is set on the wall (it pops at tOne + 0.5)
K(t32 - 0.02, -7, take=3, rate=1.1, pan=0.4)                                     # THE CARD plate
K(tCard + 0.06, -8, take=1, rate=0.85, pan=0.3)                                  # the camera settles on the desk
B(tRuns, 4, g("desk_bell", -3), free=True, pan=0.2)                              # it runs: A6
H(tRuns, "thump", g("thump", -5), pan=0.3)
H(tRuns + 0.12, "pencil_tick", g("pencil_tick", 2), pan=0.0)                     # the source tag comes up with the 31
H(tRuns + 0.25, "page_turn", g("page_turn", -5), pan=0.2)                        # the open book turns a page on the "it runs" pulse (tRuns .. tRuns + 0.5)
H(tRuns + 0.04, "paper_slide", g("paper_slide", -5), rate=1.04, pan=0.3)         # the 7 lit experts leave the wall for the hutch's top shelf (flights tRuns+0.02 .. +1.28) ...
for k, off in enumerate((0.95, 1.07, 1.19)):                                     # ... and the first, third and fifth of them set down
    K(tRuns + off, -12 + hum(k + 11, 1.0), i=k, rate=1.35 + 0.05 * k, pan=0.45)
H(L[2] - 0.78, "paper_slide", g("paper_slide", -7), rate=0.96, pan=-0.1)         # they go home before the library card comes up (flights L[2]-0.8 .. +0.5)
H(W(1, "tokens") - 0.9, "pencil_tick", g("pencil_tick", 0), rate=0.92)           # 'A TOKEN = A PIECE OF A WORD' rises under the 31 (9.02-9.42), 2.4 s on screen

# ---- the library card: slap, stamp, typewriter, the rolling star count
tM, tF, tA, tS = W(2, "Magnitude"), W(2, "free"), W(2, "Apache"), W(2, "23,000")
H(tM - 0.07, "whoosh_soft", g("whoosh_soft", -2), pan=0.3)
H(tM + 0.05, "paper_slap", g("paper_slap", 1), pan=0.3)                          # the card is full size 0.19 s after it starts to pop
HERO.append((tF + 0.13, 0.2))
H(tF + 0.13, "stamp", g("stamp", -2), pan=0.2)                                   # the stamp touches the card 0.14 s after it starts to slam
H(tF + 0.14, "thump", g("thump", -6), pan=0.2)
typing("key_mech", tA - 0.15, tA + 0.55, g("key_mech", -2), step=0.055, pan=0.3)
S.ticks(tS - 0.1, tS + 1.3, 30, "ticker_tick", g("ticker_tick", -4), 0.9, 1.3, shape=EASE_OUT)   # the stars roll up
B(tS + 1.3, 0, g("desk_bell", -5), pan=0.3)                                      # the count has landed: F6 (after 'stars.' when it falls on the word)
typing("key_mech", tA + 0.6, tA + 0.85, g("key_mech", -4), step=0.05, pan=0.3)   # STARS (the digits wait for "23,000")
typing("key_mech", tA + 0.9, tA + 1.5, g("key_mech", -4), step=0.055, pan=0.3)   # AS OF 21 DEC 2026
typing("key_mech", tA + 1.5, tA + 2.45, g("key_mech", -5), step=0.055, pan=0.3)  # SOURCE magnitudedev/magnitude
H(L[3] - 0.17, "paper_slide", g("paper_slide", -2), pan=0.2)                     # the card leaves (it slides out 18.1-18.6), the camera whips to the wall
H(L[3] - 0.3, "whoosh_long", g("whoosh_long", 1), pan=-0.3)

# ---- the trick: a riffle of pages over the wall, then the token glows
tEx, tH, t5 = W(3, "experts"), W(3, "hundreds"), W(3, "5%")
H(tEx - 0.05, "card_shuffle", g("card_shuffle", -8), length=1.1, fade=0.4, pan=-0.2)
H(tH - 0.05, "card_shuffle", g("card_shuffle", -9), length=1.5, fade=0.5, pan=0.2, rate=0.92)
K(tH - 0.35, -8, take=2, rate=1.05, pan=-0.4)                                    # A MODEL WITH 384 EXPERTS plate
K(t5 - 0.15, -8, take=3, rate=1.15, pan=0.5)                                     # ABOUT 5 % AWAKE PER TOKEN plate
for i, tp in enumerate(EV["pulseA"]):                                            # a lit book wakes: a soft knock and a high bell, A6 C7 D7 C7 A6
    K(tp, -9, i=i, rate=1.3, pan=-0.3 + 0.15 * i)
    B(tp + 0.005, [4, 7, 9, 7, 4, 9, 7][i % 7], g("desk_bell", -9), free=True, pan=-0.2 + 0.1 * i, length=0.7, fade=0.4)

# ---- the tiers: the busiest books fly to the desk, the cart rolls in, the next tier lands on it, the early arrivals
org, orgc = EV["org"], EV["orgCart"]
H(org - 0.35, "rise_short", g("rise_short", -4))                                # into the first flights
H(org, "whoosh_soft", g("whoosh_soft", -1), pan=0.1)
H(org + 0.05, "paper_rustle", g("paper_rustle", -3), length=1.8, fade=0.6)
for k, tl_ in enumerate(EV["deskLand"][::3]):                                    # a knock for every third desk book (12 of 36), humanised
    K(tl_ + hum(k, 0.012), -7 + hum(k + 5, 1.5), i=k, rate=0.8 + 0.1 * (k % 3), pan=0.45)
c0, c1 = EV["cartRoll"]
H(c0, "rumble", g("rumble", -5), length=c1 - c0 + 0.3, fade=0.3, pan=-0.2)       # the cart rolls in on its wheels
K(c1, -4, take=1, rate=0.75, pan=-0.1)                                           # and stops
tG, tR, tSSD, tFe = W(4, "graphics"), W(4, "RAM"), W(4, "SSD"), W(4, "fetches")
K(tG - 0.32, -8, take=3, rate=1.2, pan=0.5)                                      # GRAPHICS MEMORY
K(tR - 0.32, -8, take=2, rate=1.05, pan=0.0)                                     # RAM
K(tSSD - 0.32, -8, take=1, rate=0.95, pan=-0.5)                                  # SSD . THE STACKS
for k, tl_ in enumerate(EV["cartLand"][::6]):                                    # a lighter knock for every sixth cart book (16 of 96)
    K(tl_ + hum(k, 0.012), -11 + hum(k + 3, 1.5), i=k, rate=1.3 + 0.05 * (k % 4), pan=0.0)
H(tFe - 0.1, "pencil_tick", g("pencil_tick", 2), pan=0.4)                        # NEXT TOKEN'S EXPERTS ARRIVE EARLY
for i, tk in enumerate(EV["fetchTokens"]):
    H(tk - 0.62, "paper_slide", g("paper_slide", -3), rate=1.0 + 0.03 * i, pan=-0.3)   # the wall books leave early
    K(tk - 0.14, -9, i=i, rate=1.2, pan=0.4)                                     # and arrive 0.12 s before the pulse
    H(tk + 0.25, "page_turn", g("page_turn", -2), pan=0.2)                       # the open book's page turns over tk..tk+0.5: the loudest point mid-turn
H(L[5] - 0.34, "whoosh_soft", g("whoosh_soft", -3), pan=0.0)                     # the room dims under the cards

# ---- the project's own benchmark cards
t5090, t3060, tMac = L[5] + 0.15, W(5, "12") - 0.1, W(5, "Mac") - 0.3
tn5090, tn3060, tnMac = L[5] + 0.45, W(5, "77") - 0.1, W(5, "56.") - 0.2
for tc in (t5090, t3060, tMac):
    H(tc, "card_deal", g("card_deal", 1), pan=-0.1)
    H(tc + 0.1, "paper_slap", g("paper_slap", -4), pan=0.1)
for tn, pan, nt in ((tn5090, 0.5, 0), (tn3060, -0.5, 4), (tnMac, 0.0, 7)):      # three results, three notes of the F major triad, F6 A6 C7
    S.ticks(tn - 0.1, tn + 0.9, 22, "ticker_tick", g("ticker_tick", -5), 0.9, 1.3, shape=EASE_OUT, pan=pan)
    B(tn + 0.95, nt, g("desk_bell", -7), pan=pan)
for a0, a1, pan in ((L[5] + 0.5, L[5] + 1.3, 0.5), (W(5, "RTX") + 0.1, W(5, "RTX") + 0.7, -0.5), (W(5, "runs") - 0.25, W(5, "runs") + 0.15, -0.5),   # every card is typed as it is spoken:
                    (W(5, "44") - 0.2, W(5, "44") + 0.05, -0.5), (W(5, "Mac") + 0.05, W(5, "Mac") + 0.65, 0.0), (W(5, "66") - 0.1, W(5, "66") + 0.3, 0.0),     # hardware, model, size
                    (W(5, "66") + 0.2, W(5, "66") + 0.6, 0.0)):
    typing("key_mech", a0, a1, g("key_mech", -9), step=0.06, pan=pan)
H(LY[5]["end"] + 0.3, "paper_slide", g("paper_slide", -3), pan=-0.3)             # the cards are swept out down and left (47.54-47.98), before the first slip

# ---- setup: three slips
tAg, tCl = W(6, "Agents"), W(6, "click")
slip_t = [W(6, "app"), W(6, "measures") + 0.2, tAg - 0.2]                        # dealt in from the right on their words
tick_t = [W(6, "app") + 0.5, W(6, "recommends") + 0.5, tCl + 0.3]
for i, ts in enumerate(slip_t):
    H(ts + 0.15, "paper_slap", g("paper_slap", 0), pan=-0.4 + 0.4 * i)           # a slip reaches its place 0.17 s after it starts to slide in
    H(ts - 0.04, "whoosh_soft", g("whoosh_soft", -4), pan=-0.4 + 0.4 * i)
for i, tk in enumerate(tick_t):                                                  # the check mark is drawn over 0.3 s: the tick of the pencil in the middle
    H(tk + 0.12, "pencil_tick", g("pencil_tick", 3), pan=-0.4 + 0.4 * i, rate=1.0 + 0.04 * i)
for k_, (nm_, pan_) in enumerate((("Claude", -0.1), ("Codex", 0.2), ("Hermes", 0.45))):   # the agent chips pop on their names
    K(W(6, nm_) + 0.1, -10, take=3 - k_ % 3, rate=1.25, pan=pan_)
H(tCl - 0.02, "pencil_tick", g("pencil_tick", -3), pan=0.4, rate=0.9)            # the cursor presses the ring (the tick is drawn 0.3 s later)
typing("key_mech", tCl - 0.4, tCl + 0.3, g("key_mech", -9), step=0.06, pan=0.4)  # 'one click, the project says'
H(LY[6]["end"] + 0.3, "paper_slide", g("paper_slide", -3), pan=-0.3)             # the slips are swept out (55.89-56.29), before the catch
# the small subscribe reminder at 60 % of the runtime (top right), 4 dB softer than before
SUB = [(0.02, "whoosh_soft", -24), (0.9, "mouse_click", -18), (0.92, "ui_blip", -22), (1.45, "mouse_click", -19), (1.47, "desk_bell", -21)]
tmid = DUR * 0.6
for dt, nm, db in SUB:
    if nm == "desk_bell":
        B(tmid + dt, 4, g("desk_bell", -16), pan=0.55, length=0.9, fade=0.4)
    elif nm == "ui_blip":
        H(tmid + dt, nm, db + 1, pan=0.55, take=1, rate=1.021)                   # F6 (the blip's take is 36 cents flat)
    else:
        H(tmid + dt, nm, db + 1, pan=0.55)

# ---- the catch: stamps and paper, no bells
tOwn, tStream, tBig = W(7, "own"), W(7, "stream"), W(7, "biggest")
H(L[7] - 0.36, "whoosh_soft", g("whoosh_soft", -3), pan=-0.3)
H(L[7] + 0.07, "paper_slap", g("paper_slap", 1), pan=-0.3)                       # the card is full size 0.17 s after it starts to pop (L7 - 0.1)
typing("key_mech", tOwn - 0.85, tOwn - 0.1, g("key_mech", -3), step=0.05, pan=-0.3)
typing("key_mech", tOwn + 0.4, tOwn + 1.25, g("key_mech", -6), step=0.05, pan=-0.3)    # the small line under item 1: the same page's 6 tok/s
typing("key_mech", tStream - 0.5, tStream + 0.3, g("key_mech", -3), step=0.05, pan=-0.3)
typing("key_mech", tBig - 0.1, tBig + 0.6, g("key_mech", -3), step=0.05, pan=-0.3)
typing("key_mech", tBig + 0.1, tBig + 1.0, g("key_mech", -9), step=0.06, pan=-0.3)     # the docs line under item 3 (it starts earlier now)
HERO.append((tOwn + 0.43, -0.3))
H(tOwn + 0.43, "heavy_stamp", g("heavy_stamp", -2), pan=-0.3)                    # the stamp is slammed at tOwn + 0.3 and touches the card 0.13 s later
H(tOwn + 0.44, "thump", g("thump", -4), pan=-0.3)
H(LY[7]["end"] + 0.25, "paper_slide", g("paper_slide", -2), pan=-0.4)            # card A slides out left (63.61-64.01)
H(L[8] + 0.07, "paper_slap", g("paper_slap", 1), pan=0.3)                        # card B is full size 0.17 s after it starts to pop (L8 - 0.1)
tSd, tUs = W(8, "SSD"), W(8, "users")
typing("key_mech", tSd - 0.2, tSd + 0.5, g("key_mech", -3), step=0.05, pan=0.3)
typing("key_mech", tUs - 0.1, tUs + 0.7, g("key_mech", -3), step=0.05, pan=0.3)
HERO.append((tUs + 0.43, 0.3))
H(tUs + 0.43, "stamp", g("stamp", -1), pan=0.3)
H(tUs + 0.44, "thump", g("thump", -5), pan=0.3)
H(LY[8]["end"] + 0.9, "paper_slide", g("paper_slide", -2), pan=0.4)              # card B slides out (69.48-69.88)
H(L[9] + 0.17, "paper_slap", g("paper_slap", 1), pan=0.0)                        # the gauge card is full size 0.17 s after it starts to pop (L9)
tScl, tSev, tFr = W(9, "scale"), W(9, "70%"), W(9, "frontier")
K(tFr + 0.1, -9, take=3, rate=1.1, pan=0.4)                                      # the 100 % mark pops on "frontier"
S.ticks(tScl, tSev, 26, "ticker_tick", g("ticker_tick", -6), 0.9, 1.2, shape=EASE_OUT)                       # both bars fill and count up, landing on "70%"
S.ticks(tScl + 0.3, tSev, 20, "ticker_tick", g("ticker_tick", -9), 0.9, 1.2, shape=EASE_OUT, pan=0.3)
HERO.append((tSev + 0.23, 0.0))
H(tSev + 0.23, "heavy_stamp", g("heavy_stamp", -3), pan=0.0)
H(tSev + 0.24, "thump", g("thump", -4), pan=0.0)
H(LY[9]["end"] + 0.25, "paper_slide", g("paper_slide", -3), pan=0.0, rate=1.1)   # the gauge card lifts out of the frame (76.62-77.17)

# ---- the music's drops land on the bar lines 6.154, 26.641 and 76.398 (in the voice's pauses) and 38.349 (mid-line): the bed's own impacts peak 17-19 dB under the voice, so the library adds a body
for td, nm, dd in ((6.154, "impact_medium", -8), (26.641, "impact_medium", -8), (38.349, "impact_small", -9), (76.398, "impact_medium", -7)):
    H(td, nm, g(nm, dd), rate=0.9, pan=0.0)

# ---- payoff: the bell returns in the pause before the last line, the subscribe card, the closing chord after the last word
tSub = W(10, "Subscribe") - 0.1
B(L[10] - 0.12, 0, g("desk_bell", -4), free=True)                                # F6, in the pause before 'Still:'
H(L[10] - 0.1, "whoosh_soft", g("whoosh_soft", -4))
for k_, nm_ in enumerate(("free", "private", "no")):                             # the three brass plates are set down on their words
    K(W(10, nm_) + 0.12, -9, take=1 + k_, rate=0.9, pan=-0.3 + 0.3 * k_)
H(DUR - 1.5, "whoosh_soft", g("whoosh_soft", -12), rate=1.1)                     # the subscribe card leaves 1.5 s before the end
for dt, nm, db in SUB:
    if nm == "desk_bell":
        B(tSub + dt, 4, g("desk_bell", -14), length=1.0, fade=0.5)
    elif nm == "ui_blip":
        H(tSub + dt, nm, db + 4, take=1, rate=1.021)
    else:
        H(tSub + dt, nm, db + 4)
tEnd = W(10, "day.", 0, True) + 0.05                                             # after the last word: the music's own button chord is under 'every' (82.25)
B(tEnd, -12, g("desk_bell", -9), free=True, length=1.6, fade=0.9)                # F5 under it
B(tEnd, 0, g("desk_bell", -4), free=True, length=1.7, fade=0.9, pan=0.0)         # F6 A6 C7 struck like a strum: an F major chord rings out into the fade
B(tEnd + 0.014, 4, g("desk_bell", -6), free=True, length=1.6, fade=0.9, pan=0.2)
B(tEnd + 0.028, 7, g("desk_bell", -8), free=True, length=1.5, fade=0.9, pan=-0.2)

(Path(EP) / "out").mkdir(exist_ok=True)
(Path(EP) / "out" / "hero_cues.json").write_text(json.dumps([{"t": round(a, 3), "pan": b} for a, b in HERO]), encoding="utf-8")
