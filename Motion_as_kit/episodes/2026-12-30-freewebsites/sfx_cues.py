# 7 Free Websites, rework of 30 Dec (quiet profile): only a soft click where a click happens on screen and a soft pop on a
# reveal, about 2 a minute. Anchored to the script's line ids and words (times from data/lyrics.json).
# flake8: noqa
import json
import sys
from pathlib import Path
from cues_lib import Sheet

sys.path.insert(0, str(EP))
import line_ids  # noqa: E402

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
g = lambda n, d=0.0: _cat[n]["gain_db"] + d
POS = line_ids.positions(json.loads((Path(EP) / "script.json").read_text(encoding="utf-8")))


def fold(s):
    return "".join(ch for ch in s.lower() if ch.isalnum())


def W(n, word, nth=0):
    """start of a word of the script line named n"""
    return [w for w in LY[POS[n]]["words"] if fold(w["w"]) == fold(word)][nth]["start"]


L = lambda n: max(0.0, LY[POS[n]]["start"] - 0.15)
END = lambda n: LY[POS[n]]["end"]
click = lambda t, d=0.0: S.hit(t, "mouse_click", g("mouse_click", d))
pop = lambda t, d=0.0: S.hit(t, "ui_pop", g("ui_pop", d))
ding = lambda t, name="success_ding", d=1.0: S.hit(t, name, g(name, d))  # the reveals: audible on a phone (RUNBOOK P28)

# the hook: he vanishes (storyboard: W("h2","disappear") + 0.55, at latest the line's end - 0.25).  Three hits per 90 s
# are allowed: the reveals and the OK click that makes him go
ding(min(W("h2", "disappear") + 0.47, L("h3") - 0.25))
click(W("p10", "OK"), 1.0)                                         # OK in the Fill dialog
ding(W("p13", "Clean"), "ui_confirm", 0.0)                         # the clean before/after
click(W("r6", "Create"))
click(W("r14", "download") + 0.15)                                 # the download
click(W("w8", "copy") + 0.3)
click(W("w9", "download") + 0.1)
ding(W("s6", "right"))                                             # the quiz answer
click(W("v7", "never"))
click(W("a7", "delete") + 0.05)
pop(W("a9", "after") + 2.55, 1.0)                                  # the fixed memo starts
click(W("f4", "save") + 0.2)
pop(W("f5", "Done"), 2.0)
for t0 in (L("v0") + 0.2, L("c6") + 0.1):                          # the subscribe card's own click
    click(t0 + 0.93, -2.0)
