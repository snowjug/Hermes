# The cut Short (27 s): sparse punctuation (RUNBOOK section 18), anchored to the script's words. A shutter on the hook, a
# riser into "gone", one "done" ding, a slide for the price card, soft whooshes at two turns and a chime on the channel.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
g = lambda n, d=0.0: _cat[n]["gain_db"] + d
SIGNATURE = "success_ding"
fold = lambda s: "".join(ch for ch in s.lower() if ch.isalnum())


def W(n, word):
    return [w for w in LY[n - 1]["words"] if fold(w["w"]) == fold(word)][0]["start"]


L = lambda n: max(0.0, LY[n - 1]["start"] - 0.12)
hit = lambda t, n, d=0.0, **kw: S.hit(t, n, g(n, d + 4.0), **kw)

hit(0.05, "camera_shutter", 2.0)                      # the photo
hit(W(2, "gone") - 0.5, "riser", -2.0)
hit(W(2, "gone") + 0.1, "success_ding", 0.0)
hit(W(3, "bigger") - 0.05, "ui_toggle_on", 3.0)       # the brush grows
hit(W(4, "clears") + 0.05, "whoosh_soft", 0.0)        # the before/after wipe
hit(W(5, "pay") - 0.35, "paper_slide", 3.0)           # the free price slides up
hit(L(6) + 0.05, "whoosh_fast", -1.0)                 # the name
hit(W(8, "channel") - 0.1, "confirm_chime", -2.0)
