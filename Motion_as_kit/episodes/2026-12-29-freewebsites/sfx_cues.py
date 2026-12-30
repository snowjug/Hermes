# 7 Free Websites (long video): sparse punctuation (RUNBOOK section 18), about 3 hits a minute. One transition per chapter card,
# one "done" ding (signature) per finished result, one chime per catch, the subscribe clicks. Anchored to the script's lines/words.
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
SIGNATURE = "success_ding"
POS = line_ids.positions(json.loads((Path(EP) / "script.json").read_text(encoding="utf-8")))


def W(n, word, nth=0):
    """start of a word of script line n (line_ids.py)"""
    fold = lambda s: "".join(ch for ch in s.lower() if ch.isalnum())
    return [w for w in LY[POS[n]]["words"] if fold(w["w"]) == fold(word)][nth]["start"]


L = lambda n: max(0.0, LY[POS[n]]["start"] - 0.18)
hit = lambda t, n, d=0.0, **kw: S.hit(t, n, g(n, d + 4.0), **kw)

hit(0.06, "camera_shutter", 2.0)                                 # the hook: the photo
hit(W(2, "empty") + 0.1, "riser", -2.0)                          # builds into the empty sea
hit(W(2, "empty") + 0.15, "success_ding", 0.0)
hit(L(3) + 0.05, "paper_slide", 3.0)                             # the price card
for n in (6, 21, 34, 45, 57, 68, 82):                            # chapter cards
    hit(L(n) + 0.06, "whoosh_fast", -1.0)
hit(L(95), "whoosh_soft", 1.0)                                   # the recap grid
# finished results (signature)
hit(W(13, "fills") + 0.45, "success_ding", -1.0)
hit(W(31, "clean") + 0.1, "success_ding", -1.0)
hit(W(40, "download") + 0.6, "success_ding", -1.0)
hit(W(52, "under") + 0.1, "success_ding", -1.0)
hit(W(62, "download") + 0.3, "success_ding", -1.0)
hit(W(74, "full") + 0.1, "success_ding", -1.0)
hit(W(88, "save") + 0.6, "success_ding", -1.0)
hit(W(89, "smaller") + 0.2, "success_ding", -1.0)
# the catches
for n in (20, 33, 44, 56, 67, 81, 93):
    hit(L(n) + 0.12, "ui_toggle_on", 4.0)
# the subscribe card: mid-way and at the end (app/src/scenes/_subscribe.ts timings)
for t0 in (L(57) + 0.4, L(98) + 0.2):
    hit(t0 + 0.9, "mouse_click", -1.0)
    hit(t0 + 1.47, "confirm_chime", -3.0)
