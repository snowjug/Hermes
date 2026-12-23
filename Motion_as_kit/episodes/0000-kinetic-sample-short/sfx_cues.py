# Kinetic sample: every cue sits on something scenes/main.ts draws (a card pushed in, a stamp landing, the file arriving,
# the lock closing). One cue per burst: five device tiles are ONE deal, the star count is ONE roll (RUNBOOK section 18).
# flake8: noqa
from cues_lib import Sheet

S = Sheet(globals())
t = S.t
SIGNATURE = "success_ding"
L = {i: l["text"] for i, l in enumerate(S.lines)}


def cut(i):
    """the plate's swap time (main.ts inOnePart)"""
    c = S.lines[i]["start"] - 0.14
    if c % 1 > 0.62:
        c = int(c) + 0.6
    return (int(c * 30) + 0.5) / 30


S.hit(0.05, "whoosh_soft", -22)                                          # the file pops into Nut's hands (hook)
S.hit(t(L[0], "internet") + 0.14, "thunk_stamp", -19)                    # NO INTERNET lands
S.hit(cut(1) + 0.18, "whoosh_fast", -21)                                 # card swap (peak mid-push)
S.hit(t(L[1], "free") + 0.14, "stamp", -19)                              # FREE lands
S.hit(t(L[2], "LocalSend"), "impact_small", -16)                         # the name card pops
S.hit(cut(3) + 0.18, "paper_flip", -22)                                  # swap to the map
S.hit(t(L[4], "goes") + 0.45, "whoosh_doppler", -20)                     # the file flies
S.hit(t(L[4], "across") + 0.42, "success_ding", -19)                     # ... and arrives
S.hit(t(L[5], "encrypted") + 0.18, "vcr_clunk", -20)                     # the lock snaps shut
S.hit(t(L[6], "Windows"), "paper_slap", -21)                             # five device tiles: one slap for the burst
S.hit(t(L[7], "over") - 0.02, "count_roll", -23)                         # the star count rolls (one texture)
S.hit(t(L[8], "catch") + 0.14, "impact_medium", -18)                     # THE CATCH lands
S.hit(t(L[9], "first") - 0.25 + 1.47, "confirm_chime", -22)              # the subscribe card's bell (_subscribe.ts)
