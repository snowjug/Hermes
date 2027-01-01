# City Roads Short, soft profile (RUNBOOK sections 18 and 20): soft ui_pop on the stake, the number and the Subscribe press, a
# soft click on the real "Find City Bounds" tap and a soft confirm on the result (about 12 a minute, only two effects that are
# not pops, which is all the sparse profile allows in this length), at least 0.9 s apart; nothing sounds inside the music drop
# before the result. Times are computed exactly as compose.py does.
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


def _w(i, word):
    return [x for x in _L[i]["words"] if _key(x["w"]) == _key(word)][0]["start"]


def _snap(t):
    return math.floor(t * 30) / 30


def _cut(i):
    return max(0.0, _snap(_L[i]["start"] - 0.14))                  # compose.py cut()


S.hit(1.95, "ui_pop", -14.0, rate=RATE)                            # compose.py b0: YOURS IS FREE starts typing (the stake)
S.hit(_w(3, "Find") - 0.05, "ui_click", -15.0)                     # compose.py b3f: the tap on "Find City Bounds"
S.hit(_cut(4) + 0.05, "ui_pop", -15.0, rate=RATE)                  # MAY NEED 200MB+ (the number)
S.hit(_snap(_L[8]["start"] - 0.06) + 0.02, "ui_confirm", -12.0)    # compose.py REVEAL: the gold map (the result)
_DUR = float(json.loads((_EPD / "data" / "audio.json").read_text(encoding="utf-8"))["duration"])
S.hit(_snap(_snap(_DUR - 0.27) - 1.1) + 0.4, "ui_pop", -17.0, rate=RATE)    # compose.py SUB_AT: the press on Subscribe
