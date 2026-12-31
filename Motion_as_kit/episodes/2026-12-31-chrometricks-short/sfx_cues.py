# The cut Short (soft profile, owner reel 3): soft pops on the number and the contrasts, at most 13 hits a minute in all, so
# five in this one.  Nothing inside the music drop before the result.  Times from data/lyrics.json.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
g = lambda n, d=0.0: _cat[n]["gain_db"] + d


def fold(s):
    return "".join(ch for ch in s.lower() if ch.isalnum())


def W(n, word):
    return [w for w in LY[n - 1]["words"] if fold(w["w"]) == fold(word)][0]["start"] - 0.08


pop = lambda t: S.hit(t, "ui_pop", g("ui_pop", 2.0))
pop(W(1, "text"))           # the pasted list
pop(W(2, "written"))        # the hours are written by hand
pop(W(5, "Copy"))           # Copy text
pop(W(6, "seven"))          # the result: all seven days
pop(W(7, "handwriting"))    # written by hand -> typed
