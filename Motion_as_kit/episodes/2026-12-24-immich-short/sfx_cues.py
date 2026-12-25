# Immich Short: sparse effects, one per visible event in scenes/main.ts (RUNBOOK section 18). Swap times mirror main.ts (snap()).
# The camera shutter is the signature (photos found). ~13 hits for 28.6 s; the number stream of the "meaning" card is one texture.
# flake8: noqa
import math

from cues_lib import Sheet

S = Sheet(globals())
t = S.t
SIGNATURE = "camera_shutter"


def snap(c):
    return (math.floor(c * 30) + 0.5) / 30


L = S.lines
c1 = snap(L[1]["start"] - 0.16)
c2 = snap(L[2]["start"] - 0.16)
c3 = snap(L[3]["start"] - 0.04)
c4 = snap(L[4]["start"] - 0.16)
c5 = snap(L[5]["start"] + 0.2)
dogs = t("Can you find", "whole") - 0.6

# reveals use mid-range sounds a phone speaker can play (round-2 sound critic)
S.hit(0.05, "camera_shutter", -14)                                  # hook: frame 0 snaps in
S.hit(dogs + 0.36, "success_ding", -18)                             # the dog photos come out of the pile, ticked
S.hit(c1 + 0.10, "camera_shutter", -11)                             # the name card
S.hit(c2 + 0.18, "whoosh_soft", -18)                                # push: the library card
S.hit(t("It's a free", "free") + 0.14, "ui_confirm", -13, mode="peak")  # FREE lands
S.hit(c3 + 0.18, "paper_flip", -13)                                 # push: the backup screen
S.hit(c4 + 0.08, "whoosh_soft", -18)                                # photos rise into the numbers card
S.hit(t("It reads", "so") - 0.05, "data_stream", -20)               # the photos turn into dots of numbers (texture)
S.hit(t("It reads", "in", 1) + 0.12, "camera_shutter", -11)         # the nearest photos light up
S.hit(c5 + 0.18, "whoosh_fast", -16)                                # zoom through: faces
S.hit(t("120,000", "stars"), "ui_chime", -15)                       # the star count lands
S.hit(t("120,000", "version") + 0.14, "level_up", -15, mode="peak")  # VERSION 4 lands
S.hit(snap(L[7]["start"] - 0.26) + 0.08, "power_down", -16)         # the catch card drops
S.hit(L[8]["start"] + 0.1 + 1.47, "confirm_chime", -21)             # the subscribe bell (_subscribe.ts)
