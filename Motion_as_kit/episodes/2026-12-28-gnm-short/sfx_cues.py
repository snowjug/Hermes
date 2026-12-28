# GNM Head Short: sparse punctuation (RUNBOOK section 18). Signature sound: camera_shutter (a studio portrait of a new face:
# the first frame and the wink). Around it: one air whoosh per colour flood, a ding / pop on the expression words, the x-ray
# scan, one ping on the eyeballs, a confirm on the licence, an error blip on the catch and the end card. Times come from the
# plate's beat table: node tools/dump_events.mjs.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

_EPD = Path(EP)
S = Sheet(globals())
_cat = json.loads((_EPD.parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
SIGNATURE = "camera_shutter"

ev = json.loads((_EPD / "data" / "events.json").read_text(encoding="utf-8"))
P = {p["kind"]: p["t"] for p in ev["parts"]}
w = ev["w"]

S.hit(0.04, "camera_shutter", -10.0)                        # frame 0: the first portrait
S.hit(P["name"] + 0.06, "whoosh_soft", -15.0)
S.hit(P["ident"] + 0.06, "whoosh_fast", -16.0)
S.hit(P["expr"] + 0.06, "whoosh_soft", -15.0)
S.hit(w["wink"] + 0.02, "camera_shutter", -9.0)             # WINK: the only accent of the three words
S.hit(ev["scan"][0], "scan_sweep", -14.0)                   # the x-ray front runs down the head
S.hit(w["tongue"] - 0.12, "whoosh_sub", -16.0)              # the dive into the mouth
S.hit(P["free"] + 0.06, "whoosh_fast", -16.0)
S.hit(w["apache"] + 0.05, "ui_confirm", -15.0)              # the licence gets ringed
S.hit(w["catch"] + 0.02, "ui_error", -13.0)                 # THE CATCH
S.hit(P["browser"] + 0.06, "whoosh_soft", -15.0)
S.hit(ev["sub"][0] + 0.9, "confirm_chime", -20.0)           # SUBSCRIBE clicks, under the closing question
