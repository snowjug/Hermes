# Password-leak Short: sparse punctuation (RUNBOOK section 18). One transition per cut, one accent per reveal (the red result on
# frame 0, the ticks, the red result after the tap, the SENT tag, the name), the subscribe bell.
# Cut times are computed exactly as compose.py does them.
# flake8: noqa
import json
import math
from pathlib import Path

from cues_lib import Sheet

S = Sheet(globals())
SIGNATURE = "ui_error"

_EPD = Path(EP)
_L = json.loads((_EPD / "data" / "lyrics.json").read_text(encoding="utf-8"))["lines"]
_cat = json.loads((_EPD.parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})


def _key(s):
    return "".join(c for c in s.lower() if c.isalnum())


def _w(i, word):
    return [x for x in _L[i]["words"] if _key(x["w"]) == _key(word)][0]["start"]


def _cut(i):
    return max(0.0, math.floor((_L[i]["start"] - 0.14) * 30) / 30)


def _on(i, word, lead=0.15):
    return math.floor((_w(i, word) - lead) * 30) / 30


def _snap(t):
    return math.floor(t * 30) / 30


_check_end = [x for x in _L[3]["words"] if _key(x["w"]) == "check"][1]["end"]


S.hit(0.08, "ui_error", -11.0, rate=1.4)                    # the red result on frame 0 (the hook hit)
S.hit(_cut(1) + 0.02, "whoosh_fast", -17.0)                 # "looks strong?"
S.hit(_w(1, "capital") - 0.03, "ui_confirm", -17.0)         # the three boxes tick (one hit)
S.hit(_cut(2) + 0.02, "whoosh_soft", -18.0)                 # the other accounts
S.hit(_check_end + 0.08, "ui_error", -15.0, rate=1.4)       # the red result comes up, after "tap Check."
S.hit(_snap(_cut(4) + 0.35) + 0.02, "whoosh_soft", -18.0)   # it stays on your device
S.hit(_on(4, "only", 0.12) + 0.45, "ui_pop", -16.0)         # the SENT tag lands
S.hit(_cut(5) + 0.02, "whoosh_fast", -18.0)                 # do this now
S.hit(_cut(6) + 0.02, "whoosh_soft", -18.0)                 # the green catch (no bright bell: it says "not proof")
S.hit(_cut(7) + 0.02, "ui_chime", -18.0)                    # the name
S.hit(_on(7, "checks", 0.3) + 0.02, "whoosh_fast", -19.0)   # also your email
S.hit(_cut(8) + 0.1 + 1.0, "confirm_chime", -18.0, length=0.65)   # the subscribe bell
