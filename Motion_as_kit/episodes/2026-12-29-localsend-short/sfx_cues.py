# LocalSend Short: sparse punctuation (RUNBOOK section 18). Signature: page_turn (the photo folding into a plane, and the question
# card turning up). One paper sound per main postcard push, a slap on the crossed-out email draft, the last "NO" and the "106k+",
# a ding on arrival, a confirm on Accept, the catch blip and the end-card click. Times follow the plate's beat table (scenes/main.ts).
# flake8: noqa
import json
import math
from pathlib import Path

from cues_lib import Sheet

_EPD = Path(EP)
S = Sheet(globals())
_cat = json.loads((_EPD.parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
SIGNATURE = "page_turn"

_L = json.loads((_EPD / "data" / "lyrics.json").read_text(encoding="utf-8"))["lines"]
_DUR = json.loads((_EPD / "data" / "audio.json").read_text(encoding="utf-8"))["duration"]


def _key(s):
    return "".join(ch for ch in s.lower() if ch.isalnum())


def _at(i, word, nth=0):
    return [w for w in _L[i]["words"] if _key(w["w"]) == _key(word)][nth]["start"]


def _one(c):
    return _hf(math.floor(c) + 0.6 if c % 1 > 0.62 else c)


def _hf(c):
    return (math.floor(c * 30) + 0.5) / 30


def _cut(i):
    return _one(_L[i]["start"] - 0.14)


c = {"c1": _hf(_L[1]["start"] - 0.5), "c2": _cut(2), "c3": _hf(_at(2, "account") + 0.97), "c5": _cut(5), "c7": _hf(_at(7, "What") - 0.12), "loop": _one(_DUR - 0.62)}
fold, land = _at(0, "Your"), _at(0, "Windows")

S.hit(_at(0, "emailing") + 0.02, "paper_slap", -10.0)         # the email draft is crossed out
S.hit(fold + 0.25, "page_turn", -11.0)                        # the photo folds into the plane (the hook hit)
S.hit(land, "success_ding", -13.0)                            # it lands on the PC
S.hit(c["c1"] + 0.14, "paper_flip", -15.0)
S.hit(_at(1, "Accept") + 0.4, "ui_confirm", -13.0)            # Accept is clicked
S.hit(c["c2"] + 0.1, "whoosh_soft", -16.0)                    # zoom into the photo in Downloads
S.hit(_at(2, "account") + 0.03, "paper_slap", -13.0)          # NO ACCOUNT lands (the list's one accent)
S.hit(_at(4, "LocalSend") + 0.02, "ui_chime", -14.0)          # the name
S.hit(_at(4, "over") + 0.18, "paper_slap", -12.0)             # 106k+: the stamp lands
S.hit(c["c5"] + 0.14, "paper_flip", -15.0)
S.hit(_at(6, "catch") + 0.13, "ui_error", -15.0)              # THE CATCH lands
S.hit(c["c7"] + 0.18, "page_turn", -15.0)                     # the catch drops off the stack, the question is under it
S.hit(c["c7"] + 0.2 + 0.9, "confirm_chime", -18.0)            # SUBSCRIBE clicks, under the question
S.hit(c["loop"] + 0.16, "paper_flip", -15.0)                  # the first postcard comes back
