# workout.cool Short, soft profile (RUNBOOK sections 18 and 20): soft pops on "6 MOVES", the chest tap on the map, the done
# set and the Bodyweight tap, a soft click on the real Start Workout tap and a soft confirm on the result; six hits in all (13
# a minute at most), at most three that are not pops, at least 0.9 s apart, nothing inside the music drop. Times follow compose.py.
# Audio as shipped (media are not in git): takes l01_s2, l02_s1, l03_s2, l07_s2 slowed with rubberband 0.90/0.92/0.93/0.88 and
# re-assembled (VOICE_MIN_GB=0); then voiceover.wav +1.5 dB at 19.72-20.42, +1 dB at 25.22-28.75 and +6 dB above 2 kHz on the
# "ch" of "bench" (5.80-5.93 s, the window trimmed 2.6 dB), re-encoded to voiceover.mp3 (what sfx_mix.py reads). audio/music_lib.wav
# is Reawakening from 124.5 s with light compression (its intro is near silent): do not re-run music_pick.py.
# flake8: noqa
import json
import math
from pathlib import Path

from cues_lib import Sheet

S = Sheet(globals())
SIGNATURE = "ui_pop"
RATE = 1.5

_EPD = Path(EP)
_L = json.loads((_EPD / "data" / "lyrics.json").read_text(encoding="utf-8"))["lines"]


def _key(s):
    return "".join(c for c in s.lower() if c.isalnum())


def _on(i, word, lead=0.1):
    t = [x for x in _L[i]["words"] if _key(x["w"]) == _key(word)][0]["start"]
    return math.floor((t - lead) * 30) / 30                        # compose.py on()


def _cut(i):
    return max(0.0, math.floor((_L[i]["start"] - 0.14) * 30) / 30)  # compose.py cut()


S.hit(13 / 30, "ui_pop", -15.0, rate=RATE)                         # compose.py hook: "6 MOVES" lands beside the head
S.hit(_on(2, "muscles", 0.0), "ui_pop", -15.0, rate=RATE)          # the tap on the chest of the body map
S.hit(math.floor((_L[3]["start"] - 0.06) * 30) / 30 + 0.03, "ui_confirm", -13.0)    # the six moves: the result
S.hit(_on(4, "Start.", 0.05), "ui_click", -14.0)                   # the tap on the real "Start Workout" button
S.hit(_on(5, "tracks", 0.1) + 0.30, "ui_pop", -15.0, rate=RATE)    # "1/6 DONE · 120 KG VOLUME" (live_beat)
S.hit(_on(6, "pick", 0.55) + 0.10, "ui_pop", -16.0, rate=RATE)     # the tap on "Bodyweight"
