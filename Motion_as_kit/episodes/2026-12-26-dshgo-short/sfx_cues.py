# DSH Go Short: every cue sits on something scenes/main.ts draws; times mirror the plate's anchors (main.ts). Sparse (RUNBOOK section 18):
# a transition per cut, an impact on the reveals and stamps, the hook bell, the end-card chime and ONE signature sound, the pneumatic
# "air_escape" of each capsule launch.
# flake8: noqa
import math

from cues_lib import Sheet

S = Sheet(globals())
t = S.t
SIGNATURE = "air_escape"
L = [l["text"] for l in S.lines]


def half(x):
    return (math.floor(x * 30) + 0.5) / 30


phone = t(L[1], "phone")
ride = max(S.lines[1]["start"] - 0.06 + 0.7, phone - 1.75)        # the capsule leaves the mouth (main.ts ride0)
card = half(S.lines[2]["start"] - 0.1)
once = t(L[3], "once")
wback = half(t(L[3], "Decline") + 0.38)
agents = half(min(t(L[4], "Claude"), t(L[4], "Codex"), t(L[4], "harness")) - 0.12)
proof = half(S.lines[5]["start"] - 0.1)
landed = t(L[5], "75,000") + 0.5                                   # the star count lands on 78.1k
catch = half(S.lines[6]["start"] - 0.1)
unoff = t(L[6], "unofficial")
recap = half(S.lines[7]["start"] - 0.08)
fly = t(L[7], "agent's") - 0.1
back = t(L[7], "back")
stops = t(L[8], "stops")
wide = half(t(L[8], "where") - 0.12)
swap = half(max(S.lines[8]["end"] + 0.72, S.dur - 0.95))

S.hit(0.02, "desk_bell", -18)                                       # the post-office bell: the agent stopped (frame 0)
S.hit(ride - 0.03, "air_escape", -19, length=1.1)                   # SIGNATURE: the question's capsule shoots into the tube
S.hit(phone, "ui_confirm", -19)                                     # it lands: your phone pings
S.hit(card + 0.06, "whoosh_soft", -22)                              # the approval card rises
S.hit(once + 0.12, "success_ding", -19)                             # ALLOWED, on the stamp's impact
S.hit(wback, "air_escape", -19, length=0.9)                         # SIGNATURE: the answer rides back up
S.hit(t(L[4], "Claude"), "paper_slap", -11)                         # the first name plate slaps in (loud enough over "Claude")
S.hit(proof + 0.04, "whoosh_soft", -22)                             # the proof card
S.hit(landed, "success_ding", -18)                                  # 78.1k stars
S.hit(catch + 0.17, "heavy_stamp", -15)                             # THE CATCH slams in
S.hit(unoff + 0.12, "paper_slap", -11)                              # UNOFFICIAL lands on the catch slip
S.hit(fly + 0.06, "air_escape", -19, length=0.9)                    # SIGNATURE: tapped, off it goes
S.hit(wide + 0.02 + 1.47 / 1.4, "confirm_chime", -18)               # the subscribe card's bell (1.4x speed)
