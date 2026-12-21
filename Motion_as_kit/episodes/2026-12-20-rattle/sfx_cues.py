# The sound cue sheet of the Rattle video (a chalkboard lecture), run by analysis/sfx_mix.py (cue, bed, typing, LY, DUR, EP, MODE in scope).
# Every effect sits on something scenes/main.ts and boards.ts draw, keyed to the same spoken words: the chalk scratches on the hand lettering and boxes,
# a tap per typed code row, the eraser passes, the crack of the crash, the board sliding up on every new board (its landing knock is 0.98 s after the
# cue), paper slaps for the taped cards, the shutter of the photo print, stamps on the README's three warnings, the proof's tick and chime, the kit's
# subscribe cues. The sound of this world (chalk_scratch, chalk_tap, eraser_swipe, board_slide, board_crack) is synthesised by sound_slate.py.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
MODE.update({"chalk_scratch": "raw", "chalk_tap": "onset", "eraser_swipe": "peak", "board_slide": "raw", "board_crack": "onset"})
_cat.update({
    "chalk_scratch": {"gain_db": -22}, "chalk_tap": {"gain_db": -25}, "eraser_swipe": {"gain_db": -20}, "board_slide": {"gain_db": -19}, "board_crack": {"gain_db": -14},
})
BOOST = {"chalk_scratch": 6.5, "chalk_tap": 8.0}                                          # the SFX are ducked with the music under the voice: a measured +5..8 dB keeps the world audible (critic S8: scratches 8 -> 6.5)
g = lambda n, d=0.0: _cat[n]["gain_db"] + d + BOOST.get(n, 5.0)
H = S.hit
Q = ["Ask a program", "In many languages", "Now the same function", "No bounds check", "This is Rattle", "Its README says why", "A function can carry", "Here's the trick",
     "Overflow, zero", "A compiler whose", "A zlib that", "A ray tracer", "Even Linux", "The catch", "Its proofs trust", "It needs", "So item seven", "That's today's tool"]
L = [S.t(q) for q in Q]
W = lambda i, w, n=0, end=False: S.t(Q[i], w, n, end)
SS = [0.0, L[4] - 0.3, L[6] - 0.3, L[7] - 0.3, L[9] - 0.3, L[13] - 0.3, L[16] - 0.3]   # the boards slide up at these times (main.ts)
take = lambda k: k % 3 + 1


_sc = [0]


def scratch(t, dur_hint=0.7, db=0.0, k=0, pan=0.0, rate=None):
    """one chalk stroke: a raw scratch from t (its takes are 0.62 / 0.74 / 0.86 s long); the pitch varies a little from stroke to stroke (critic S8); rate= pins it without moving the others"""
    if rate is None:
        rate = 1.0 + 0.03 * (((_sc[0] * 7 + k) % 5) - 2)
        _sc[0] += 1
    H(t, "chalk_scratch", g("chalk_scratch", db), take=take(k), pan=pan, length=dur_hint, rate=rate)


# ---- under everything: a quiet lecture hall
bed("room_tone", 0.0, DUR, g("room_tone", 2.5), fin=0.03)

# ---- board 0: the list, the pointer, the crash
for i in range(3):
    scratch(0.18 + i * 0.2, 0.45, -1, i, pan=-0.2 + 0.2 * i)
    H(0.18 + i * 0.2 + 0.32, "chalk_tap", g("chalk_tap", 1), take=take(i))
H(0.05, "whoosh_soft", g("whoosh_soft", -3), rate=1.1, pan=-0.2)
tI, tS, tC = W(0, "item"), W(0, "seven"), W(1, "crashes")
scratch(tI - 0.05, 0.6, -2, 1, pan=0.3)
H(tS - 0.45, "whoosh_soft", g("whoosh_soft", 0), rate=0.95, pan=0.3)
H(tS + 0.12, "ui_pop", g("ui_pop", -2), rate=0.9, pan=0.3)
tyIn = W(1, "languages") + 0.1
typing("chalk_tap", tyIn, tyIn + 0.85, g("chalk_tap", -2), step=0.085)                 # the signature row
typing("chalk_tap", W(1, "finds") - 0.1, W(1, "finds") + 0.8, g("chalk_tap", 0), step=0.085)   # the red check row
H(W(1, "runs") + 0.05, "chalk_tap", g("chalk_tap", 3), take=2)
H(tC - 0.02, "rise_short", g("rise_short", -1))                                          # ends on the crash
H(tC, "board_crack", g("board_crack", 7), take=1)                                         # the hero hit of the hook (critic S1: +4 / +3 / +4 dB; S2-6: the crack +7, impact_small 0 as it is all sub)
H(tC + 0.01, "impact_small", g("impact_small", 0))
H(tC + 0.02, "sub_drop", g("sub_drop", 1))
scratch(tC + 0.02, 0.4, 0, 2, pan=0.4)                                                    # the red cross and the cracks
typing("chalk_tap", tS + 0.5, tS + 1.55, g("chalk_tap", -2), step=0.085)                  # the message (typed as soon as the pointer lands)
H(tS + 0.12, "ui_error", g("ui_error", -6), rate=0.9)                                      # the cell turns red

# ---- the pivot: the eraser passes, the check row becomes the contract
tN, tR = W(2, "now") - 0.15, W(2, "rattle")
H(tN + 0.24, "eraser_swipe", g("eraser_swipe", 0), take=1, pan=0.2)
H(tN + 1.12, "eraser_swipe", g("eraser_swipe", -2), take=2, pan=-0.1)
H(tN + 0.55, "ui_swipe", g("ui_swipe", -2), rate=0.9)
tB, tAll = W(3, "bounds"), W(3, "all")
scratch(tR + 0.5, 0.4, -3, 0)                                                              # #[total]
scratch(tB - 0.25, 0.9, 0, 1, pan=-0.2)                                                   # requires (yellow)
H(tB + 0.7, "chalk_tap", g("chalk_tap", -1), take=3)                                      # the highlight box (critic S2: it sat on 'all.')
scratch(tB + 0.7, 0.5, -3, 2)
H(tB + 0.72, "ui_confirm", g("ui_confirm", -7), rate=0.95)                                 # critic S2: it was the loudest cue on 'all.' (-2 -> -7)
scratch(tAll, 0.9, -4, 0, pan=0.2)                                                         # ensures
H(tR + 0.9, "chalk_tap", g("chalk_tap", 0), take=1)                                       # the brace
tAl, tBu, tWo, tPr, tRg = W(3, "all"), W(3, "build"), W(3, "won't"), W(3, "prove"), W(3, "range")
typing("chalk_tap", tAl - 0.05, tAl + 0.65, g("chalk_tap", -6), step=0.085)                 # the call at(&items, 7) (critic S2: the two rows collided in flams on 'all. The build')
typing("chalk_tap", tAl + 0.34, tAl + 0.56, g("chalk_tap", -9), step=0.085)                 # must prove: ... (interleaved, 0.04 s later); critic S2: no strike on 'The' (11.22-11.32), so the row is cut in two around it
typing("chalk_tap", tAl + 0.68, tAl + 0.94, g("chalk_tap", -9), step=0.085, start=4)       # (the same strikes as before from 11.32 on)
scratch(tBu - 0.1, 0.4, -9, 2, pan=0.3)                                                    # 7 < 3 ? (lands on 'The': critic S2, -5 -> -9 and shorter)
H(tWo + 0.05, "thunk_stamp", g("thunk_stamp", -4), rate=1.0)                               # the refusal
scratch(tWo - 0.1, 0.4, -4, 0)
H(tPr - 0.05, "ui_pop", g("ui_pop", -1), rate=1.1)                                         # 7 becomes 2
scratch(tPr + 0.1, 0.6, -1, 1, pan=0.3)                                                    # 2 < 3
scratch(tRg - 0.4, 0.35, -4, 2)
H(tRg - 0.1, "confirm_chime", g("confirm_chime", -5), rate=1.0)                            # the tick lands (critic S6: it rode under 'range')
scratch(tRg - 0.05, 0.6, -1, 0)                                                            # the QED square fills
H(tRg + 0.5, "glass_chime_high", g("glass_chime_high", -3))

# ---- the boards slide up
for i in range(1, 7):                                                                       # critic S3: the first word of each new line sat on the slide's loudest second
    H(SS[i], "board_slide", g("board_slide", -2.5), take=1 + i % 2, pan=0.0)
    H(SS[i] + 0.02, "whoosh_sub", g("whoosh_sub", -9))
    H(SS[i] + 0.98, "hull_knock", g("hull_knock", -6 if i == 4 else -2), take=1, pan=0.0)    # critic S2-4: the landing knock was inaudible on a phone (the slide's own is a rumble); S13: board 4's is 4 dB louder than the rest, 231 ms before the bar line

# ---- board 1: the name
tRa, tAn, tPv, tFr, tRu, tN2, tSt = W(4, "Rattle"), W(4, "Anthropic"), W(4, "preview"), W(4, "free"), W(4, "Rust-like"), W(4, "23,000"), W(4, "stars")
scratch(tRa - 0.1, 0.9, 1, 0, pan=-0.1)
scratch(tRa + 0.85, 0.5, -3, 1)
H(tRa + 0.95, "ui_pop", g("ui_pop", -3), rate=0.95)
scratch(tAn - 0.1, 0.9, 0, 2, pan=0.1)
for tt, k in ((tFr - 0.15, 0), (tRu - 0.15, 1), (tN2 - 0.2, 2)):
    scratch(tt, 0.5, -2, k)
    H(tt + 0.42, "chalk_tap", g("chalk_tap", 1), take=take(k))
tLand = W(4, "GitHub") + 0.1                                                                 # the counter lands here (boards.ts: github1 + 0.1), it used to finish at 'stars'
S.ticks(tN2 - 0.1, tLand - 0.05, 22, "ticker_tick", g("ticker_tick", -4), 0.9, 1.3)          # critic S2-1: the digits roll (the count_roll bed was inaudible)
H(tLand, "ui_ping", g("ui_ping", -3), rate=1.2)
H(tLand + 0.02, "thunk_stamp", g("thunk_stamp", -9))                                         # the pop and the puff of dust
scratch(tSt - 0.3, 0.4, -5, 1, rate=1.0)                                                     # 'AS OF 20 DEC 2026' (drawn tSt-0.3 .. tSt+0.1)
tW, tL, tCo = W(5, "why"), W(5, "LLMs"), W(5, "code")
H(tW - 0.5, "paper_slap", g("paper_slap", -1), rate=0.95)
H(tW - 0.55, "whoosh_soft", g("whoosh_soft", -4), rate=1.0)
typing("key_mech", tW - 0.5, tW + 0.6, g("key_mech", -6), step=0.085)                        # critic S2-5: the quote types in on the card (the first break had nothing here)
H(W(5, "verification") - 0.1, "paper_slide", g("paper_slide", -5), rate=1.0)                 # the mint highlighter
H(tL - 0.3, "paper_slide", g("paper_slide", -3), rate=1.1)                                # the yellow highlighter

# ---- board 2: contract -> proofs -> bytes
tF6, tCo6, tCm, tPr6, tVe, tBa, tEx, tBy = W(6, "function"), W(6, "contract"), W(6, "compiler"), W(6, "proofs"), W(6, "verified"), W(6, "backends"), W(6, "executable's"), W(6, "bytes")
for tt, k, dd in ((tF6 - 0.1, 0, -3), (tPr6 - 0.5, 1, 0), (tEx - 0.4, 2, 0)):               # (the first stroke of the line is 3 dB down: critic S3)
    scratch(tt, 0.7, dd, k, pan=-0.3 + 0.3 * k)
typing("chalk_tap", tCo6 - 0.1, tCo6 + 1.0, g("chalk_tap", -3), step=0.085)
scratch(tCm - 0.2, 0.5, -3, 1)
for i in range(3):
    H(tVe - 0.2 + i * 0.28 + 0.12, "ui_tick", g("ui_tick", 0), rate=1.0 + 0.1 * i)                  # the three proof ticks
scratch(tBa - 0.2, 0.5, -3, 2)
typing("chalk_tap", tEx - 0.1, tBy + 0.5, g("chalk_tap", -2), step=0.085)                  # the bytes
scratch(tBa + 0.4, 0.7, -2, 0, pan=-0.3)                                                   # front end: trusted (red)

# ---- board 3: the trick
a3 = SS[3] + 0.4
tDo, tMv, tPf, tEv, tIn = W(7, "doesn't"), W(7, "moves"), W(7, "proof"), W(7, "every"), W(7, "input")
scratch(a3 - 0.1, 0.8, -3, 1)                                                              # (first stroke of the line 3 dB down: critic S3)
scratch(a3 + 0.1, 0.8, -1, 2)
H(a3 + 0.5, "ui_pop", g("ui_pop", 0), rate=0.9)
H(tDo, "ui_toggle_off", g("ui_toggle_off", -3), rate=0.9)
H(tMv - 0.30, "whoosh_soft", g("whoosh_soft", 1), rate=0.85, pan=0.3)                     # critic S2b-5: in the 0.38 s pause, not on the 'It' of 40.06 (was tMv-0.12)
scratch(tMv - 0.1, 0.8, -6, 0, pan=0.3)                                                    # (-2 -> -6: the same reason)
H(tMv + 0.85, "ui_confirm", g("ui_confirm", 0), rate=1.05, pan=-0.3)                      # the check lands on the build side
scratch(tMv + 0.8, 0.5, -3, 1, pan=-0.3)
scratch(tPf - 0.1, 0.6, -2, 2, pan=-0.3)
scratch(tEv - 0.5, 0.9, 0, 0)                                                              # the number line
S.ticks(tEv - 0.4, tEv + 0.05, 13, "ticker_tick", g("ticker_tick", -2), 0.95, 1.25)
scratch(tEv, 0.8, -1, 1)                                                                   # the proof bracket
for i in range(3):
    H(tIn + 0.35 + i * 0.12, "ui_tick", g("ui_tick", -2), rate=0.9)                       # the test dots
tOv, tZe, tBd, tBd2, tOb = W(8, "Overflow"), W(8, "zero"), W(8, "bad", 0), W(8, "bad", 1), W(8, "obligation")
for tt, k in ((tOv - 0.1, 0), (tZe - 0.1, 1), (tBd - 0.1, 2), (tBd2 - 0.1, 0)):
    scratch(tt, 0.6, -2, k)
    H(tt + 0.5, "ui_tick", g("ui_tick", -3), rate=1.0)
scratch(W(8, "proof") - 0.15, 0.9, -1, 1)
H(tOb + 0.3, "thunk_stamp", g("thunk_stamp", -6), rate=1.1)
tm = W(8, "Overflow", 0, False) + 0.5                                                      # the small subscribe reminder (main.ts)
for off, nm, db in ((0.02, "whoosh_soft", -26), (0.9, "mouse_click", -22), (0.92, "ui_blip", -26), (1.45, "mouse_click", -23), (1.47, "confirm_chime", -25)):
    H(tm + off, nm, db)

# ---- board 4: the demos
tC9, tTh, tLn = W(9, "compiler"), W(9, "theorem"), W(9, "line")
tZ, tPre, tDe, tFa = W(10, "zlib"), W(10, "preliminary"), W(10, "decompresses"), W(10, "faster")
tRy, tEq, tRm, tOu = W(11, "ray"), W(11, "equation"), W(11, "room"), W(11, "output")
tLx, tDm, tMo = W(12, "Linux"), W(12, "Doom"), W(12, "model")
H(tC9 - 0.55, "paper_slap", g("paper_slap", 0), rate=1.0)
typing("key_mech", tC9 - 0.1, tC9 + 1.6, g("key_mech", -9), step=0.085)
H(tC9 + 1.75, "ui_confirm", g("ui_confirm", -4), rate=1.2)                                # the -21 prints
H(tTh - 0.2, "paper_slide", g("paper_slide", -2), rate=0.95)                              # the highlighter over the theorem
scratch(tTh, 0.8, -1, 1)
scratch(tLn - 0.1, 0.5, -3, 2)
H(tZ - 0.55, "whoosh_soft", g("whoosh_soft", -3), rate=1.2)
H(tZ - 0.4, "paper_slap", g("paper_slap", 0), rate=0.9)
tOF = W(10, "1.5")                                                                           # the 1.5x bar grows on the spoken '1.5' (boards.ts: outCubic, tOF-0.15 .. tOF+1.0)
bed("count_roll", tDe - 0.2, tDe + 0.6, g("count_roll", 5), fin=0.03, fout=0.1)            # the first bar (critic S2-2: +8 dB, it was inaudible)
bed("count_roll", tOF - 0.15, tOF + 1.0, g("count_roll", 6), fin=0.03, fout=0.1)           # was 1.4 s after the bar was full
H(tOF + 1.0, "success_ding", g("success_ding", -12), rate=1.0)                             # the number is complete (it rang on 'libdeflate.'); critic S2b-4: -4 -> -7, then -12: it lands on 'times' and -7 left its SIR at 8.6 (target >= 12)
S.ticks(tZ + 0.25, tDe - 0.15, 42, "ticker_tick", g("ticker_tick", -7), 0.95, 1.2)        # the 42 held-out-file squares turn green (53.17-55.25)
H(tRy - 0.5, "whoosh_soft", g("whoosh_soft", -3), rate=1.2)
H(tRy - 0.1, "paper_slap", g("paper_slap", -3), rate=0.8)                                  # critic S3: both sat on the 'A' of 60.30 (+1 -> -3, -2 -> -6)
H(tRy - 0.06, "camera_shutter", g("camera_shutter", -6))                                  # the photo print is stuck on
scratch(tEq - 0.2, 0.9, -1, 0, pan=0.4)
scratch(tRm - 0.1, 0.7, -2, 1, pan=0.4)
H(tLx - 0.4, "whoosh_soft", g("whoosh_soft", -3), rate=1.1)
scratch(tLx - 0.4, 0.8, 0, 2, pan=-0.2)                                                   # the chip
H(tLx + 0.3, "ui_blip", g("ui_blip", 0), rate=0.8)
scratch(tLx + 0.1, 0.8, -1, 0, pan=0.3)
scratch(tDm - 0.1, 0.8, -1, 1, pan=0.3)
H(tDm + 0.2, "ui_blip", g("ui_blip", 0), rate=1.3)

# ---- board 5: the catch
tCa, tRe, tMa, tAu = W(13, "catch"), W(13, "research"), W(13, "maintained"), W(13, "audited")
scratch(tCa + 0.02, 0.9, -2, 1)                                                            # (the first stroke of the line starts after the 'The' of 68.46: critic S3)
scratch(tCa + 0.6, 0.5, -2, 2)
for tt, k in ((tRe, 0), (tMa, 1), (tAu, 2)):
    scratch(tt - 0.25, 0.5, -2, k)
    H(tt + 0.2, "thunk_stamp", g("thunk_stamp", -2), rate=0.95 + 0.05 * k)                # a red stamp on each warning
tPf14, tTe, tPv14, tFr14 = W(14, "proofs"), W(14, "tested"), W(14, "proved"), W(14, "front")
for tt, k in ((tPf14 - 0.3, 0), (tFr14 - 0.2, 1), (tPf14 + 0.3, 2), (tPf14 + 0.9, 0), (tTe - 0.2, 1)):
    scratch(tt, 0.5, -3, k)
    H(tt + 0.3, "chalk_tap", g("chalk_tap", 1), take=take(k))
tNe, tX, tHr, tRd, tPd = W(15, "needs"), W(15, "x86-64"), W(15, "four-to-six-hour"), W(15, "README"), W(15, "production")
scratch(tX - 0.2, 0.5, -2, 2)
scratch(tHr - 0.3, 0.5, -2, 0)
scratch(tRd, 1.1, 0, 1, pan=0.1)
H(tPd + 0.4, "thunk_stamp", g("thunk_stamp", -4), rate=0.9)

# ---- board 6: the callback and the sign-off
a6 = SS[6] + 0.3
tSe, tRa6, tSa, tPr16, tFi = W(16, "seven"), W(16, "Rattle"), W(16, "says"), W(16, "prove"), W(16, "first")
for i in range(3):
    scratch(a6 + i * 0.15, 0.45, -2, i, pan=-0.2 + 0.2 * i)
scratch(tSe - 0.3, 0.5, -2, 1)
H(tSe + 0.4, "whoosh_soft", g("whoosh_soft", -4), rate=1.2)
scratch(tRa6 - 0.2, 0.8, -1, 0, pan=0.2)                                                   # the gate
H(tPr16 + 0.4, "ui_confirm", g("ui_confirm", -7), rate=0.9)                                # critic S2b-1: it rang on 'first.' (-2 -> -7)
scratch(tSa - 0.1, 0.6, -2, 2)
scratch(tPr16 - 0.1, 1.6, -5, 1, pan=-0.1)                                                 # prove it first (critic S2b-1: +1 -> -5, it was the loudest stroke of the piece on 'prove it first.')
scratch(tFi + 0.5, 0.8, -1, 0)                                                             # the QED square
H(tFi + 0.68, "success_ding", g("success_ding", -2), rate=0.95, length=0.40, fade=0.25)       # critic S5: in the pause, off "today's" (it was tFi+1.3). Its 1.1 s ring on "That's" (V-S 22 -> 6.6 dB at the critic's tFi+0.93) is cut: it ends as the pause does
tSub = W(17, "Subscribe") - 1.0                                                            # main.ts / boards.ts: the card starts 1.0 s before the word
for off, nm, db in ((0.02, "whoosh_soft", -20), (0.9, "mouse_click", -14), (0.92, "ui_blip", -18), (1.45, "mouse_click", -22), (1.47, "confirm_chime", -25)):   # critic S5: the kit's own levels on 'for a new' (the last click/chime -3 dB more: the 'a' of 'for a new tool')
    H(tSub + off, nm, db)
