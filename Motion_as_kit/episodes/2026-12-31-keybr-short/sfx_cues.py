# keybr typing Short, soft profile (RUNBOOK section 20, owner reel 3): five soft ui_pop on the numbers and contrasts on
# screen (the piece's budget, about 11.5 a minute), at least 0.9 s apart, pitched up (rate) so a phone speaker plays them.
# Times are computed exactly as compose.py places the pictures; nothing sounds inside the music drop before the result.
# flake8: noqa
import json
import math
from pathlib import Path

from cues_lib import Sheet

S = Sheet(globals())
SIGNATURE = "ui_pop"
RATE = 1.6

_EPD = Path(EP)
_L = json.loads((_EPD / "data" / "lyrics.json").read_text(encoding="utf-8"))["lines"]


def _key(s):
    return "".join(c for c in s.lower() if c.isalnum())


def _w(i, word):
    return [x for x in _L[i]["words"] if _key(x["w"]) == _key(word)][0]["start"]


def _snap(t):
    return math.floor(t * 30) / 30


_reveal = _snap(_L[6]["start"] + 0.07)                            # compose.py REVEAL

S.hit(0.30, "ui_pop", -13.0, rate=RATE)                           # the first red ring lands on a typo (the problem)
S.hit(_w(3, "whole") + 0.02, "ui_pop", -15.5, rate=RATE)          # the rings on the fingers: two letters vs the whole hand
S.hit(max(0.0, _snap(_L[5]["start"] - 0.14)) + 0.04, "ui_pop", -15.0, rate=RATE)  # 6 LETTERS TO START (the number)
S.hit(_reveal, "ui_pop", -12.5, rate=RATE)                        # SLOWEST: the R turns orange (the result)
S.hit(_w(7, "faster") + 0.09, "ui_pop", -15.0, rate=RATE)         # the first new letter flips in (+1 LETTER)
