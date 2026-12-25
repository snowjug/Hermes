# WLED Short: every cue sits on something scenes/main.ts draws (a card push, the clock hitting zero, a stamp, the fireworks).
# Times mirror the plate's anchors (main.ts). One cue per visible event; textures only for the two diegetic sounds
# (the countdown rolling, the fireworks sizzle). RUNBOOK section 18.
# flake8: noqa
import math

from cues_lib import Sheet

S = Sheet(globals())
t = S.t
SIGNATURE = "success_ding"
L = {i: l["text"] for i, l in enumerate(S.lines)}


def half(x):
    return (math.floor(x * 30) + 0.5) / 30


def cut(i):
    return half(S.lines[i]["start"] - 0.16)


midnight = t(L[0], "midnight")
c1b = half(t(L[1], "It's") - 0.3)
c4c = half(t(L[4], "so") - 0.14)
c5 = half(S.lines[5]["start"] - 0.35)
zero = t(L[5], "zero")
s0 = max(30.0, S.lines[6]["end"] + 0.05)                        # the subscribe card (1.5x speed)

# one hit per visible event worth marking (the sparse profile keeps 14 here; the quiet flip to the installer has none)
S.hit(0.02, "count_roll", -11, rate=0.6, take=2)                 # the clock ticks all the way down to 00:00 (a texture)
S.hit(midnight, "success_ding", -23)                             # 00:00: the strips burst (low: it sits on "midnight")
S.hit(midnight + 0.46, "firework_burst", -15)                    # the hook's fireworks, in the gap after "midnight"
S.hit(cut(1) + 0.2, "whoosh_soft", -21)                          # -> the board
S.hit(t(L[1], "WLED") + 0.28, "paper_slap", -15)                 # the firmware lands on it
S.hit(c1b, "paper_flip", -21)                                    # flip -> the repo (licence, stars)
S.hit(cut(2) + 0.2, "whoosh_fast", -22)                          # -> the three wires
S.hit(cut(3) + 0.2, "whoosh_fast", -23)                          # -> every LED its own colour
S.hit(t(L[4], "catch") + 0.32, "ui_error", -19)                  # THE CATCH stamp lands, after the push
S.hit(c4c + 0.2, "whoosh_soft", -22)                             # -> size the supply
S.hit(c5 + 0.2, "whoosh_fast", -23)                              # the settings card pushes in
S.hit(t(L[5], "and") + 0.05, "ui_confirm", -22)                  # the countdown preset is picked
S.hit(zero + 0.02, "firework_big", -14)                          # 00:00: the big bang and boom
S.hit(zero + 0.45, "firework_burst", -11)                        # and the next burst of the show (the phone-audible one)
S.hit(s0 + 1.47 / 1.5, "confirm_chime", -18)                     # the subscribe card's bell
