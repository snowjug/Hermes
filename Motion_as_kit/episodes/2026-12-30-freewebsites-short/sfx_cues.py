# The cut Short (quiet profile, two hits): a soft pop when he vanishes, a ding when the clean photo appears.
# Times from data/lyrics.json, same formulas as short_board.py.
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


L = lambda n: LY[n - 1]["start"] - 0.12
done = min(W(5, "sea") + 0.1, L(6) - 0.6)
S.hit(0.85, "ui_pop", g("ui_pop", 3.0))
S.hit(done, "success_ding", g("success_ding", 1.0))
