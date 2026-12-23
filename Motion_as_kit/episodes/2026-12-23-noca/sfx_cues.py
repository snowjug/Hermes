# NOCA video: sparse punctuation (RUNBOOK section 18). The signature sound is the agent's screenshot (camera shutter): it plays whenever the
# video shows the agent looking. One transition per cut, one accent per reveal. Anchors = scenes/main.ts.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
g = lambda n, d=0.0: _cat[n]["gain_db"] + d
SIGNATURE = "camera_shutter"


def W(line, word, nth=0):
    ws = [w for w in LY[line]["words"] if "".join(ch for ch in w["w"].lower() if ch.isalnum()) == "".join(ch for ch in word.lower() if ch.isalnum())]
    return ws[nth]["start"]


L = lambda i: LY[i]["start"]
E = lambda i: LY[i]["end"]
hit = lambda t, n, d=0.0, **kw: S.hit(t, n, g(n, d), **kw)

# 29 hits, the sparse profile's cap for 85 s (RUNBOOK section 18). Stamps sit on their landing frame, not on the word (the stamp
# animation takes 0.16 s); the five controls share one swipe. Bed: gaps under 1.2 s are not a pause (no swell), and the end card keeps it.
import music_policy
music_policy.merge.__defaults__ = (1.2,); music_policy.FADE_OUT_S = 1.0
hit(0.02, "impact_small", 2.0)                       # the hook
hit(W(1, "NOCA") - 0.05, "impact_medium", -1.0)      # the name
hit(L(2) + 0.05, "whoosh_soft")                      # peaks mid-push (the push takes 0.62 s)
hit(W(2, "reads") + 0.62, "camera_shutter", 7.0)     # SIGNATURE: the agent looks (on the screenshot flash)
hit(L(3), "whoosh_soft")
hit(W(3, "missing") + 0.02, "thunk_stamp", 5.0)      # the dragged chip lands
hit(W(3, "missing") + 0.22, "data_stream", -3.0, length=1.0, fade=0.3)   # texture: the traces route
hit(L(4) + 0.06, "whoosh_soft")
hit(W(4, "books") + 0.06, "ui_swipe")
hit(W(5, "distrust"), "boom_hit", -1.0)
hit(L(8) - 0.18, "ui_swipe", 2.0)                    # control 1
hit(W(8, "sandbox") + 0.14, "stamp", 1.0)            # NEVER ENTERS
hit(L(9) - 0.2, "ui_swipe", 2.0)                     # control 2
hit(W(9, "screenshot"), "camera_shutter", 7.0)
hit(W(9, "covered") - 0.05, "ui_error", 2.5)         # the other window slides over the button
hit(W(9, "refused") + 0.1, "heavy_stamp", -1.0)
hit(L(10) - 0.2, "ui_swipe", 2.0)                    # control 3
hit(W(10, "exact") + 0.19, "stamp", 0.0)             # NOT APPROVED
hit(L(11) - 0.18, "ui_swipe", 2.0)                   # control 4
hit(W(11, "checks"), "camera_shutter", 7.0)
hit(L(12) - 0.18, "ui_swipe", 2.0)                   # control 5
hit(W(12, "evidence") + 0.46, "success_ding", -2.0)  # SUCCEEDED
hit(L(13) - 0.2, "whoosh_soft")
hit(W(13, "88") + 0.45, "impact_medium", -3.0)
hit(W(14, "drops") + 0.42, "stamp", 2.0)             # the 2.1 bar lands on 44.4
hit(W(15, "catch") + 0.12, "heavy_stamp", 2.0)       # THE CATCH
hit(L(16) - 0.18, "ui_swipe")
hit(W(16, "check") + 0.13, "stamp", -1.0)            # CHECK IT YOURSELF
hit(L(18) + 0.07, "whoosh_soft")
hit(L(19) - 0.12 + 1.47, "confirm_chime", -6.0)      # the bell on the end card
