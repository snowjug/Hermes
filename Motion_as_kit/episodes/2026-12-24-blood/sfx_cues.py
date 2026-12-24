# Blood video: sparse punctuation (RUNBOOK section 18). The signature sound is the camera shutter, a photo finish: it plays when a time
# lands on the timing wall (0.2 s, 36.3 ms, 9.5 s, 0.74 s). One transition per cut, one accent per reveal. Anchors = scenes/main.ts.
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
hit = lambda t, n, d=0.0, **kw: S.hit(t, n, g(n, d), **kw)

hit(0.02, "impact_small", 3.0)                        # the hook
hit(W(0, "Change") + 0.45, "key_enter", 3.0)          # one line changes
hit(W(0, "checks") + 0.05, "data_stream", -2.0, length=1.0, fade=0.3)   # the pulse runs along the dependents
hit(W(0, "0.2"), "camera_shutter", 7.0)               # SIGNATURE: 0.2 s
hit(W(1, "Blood") - 0.75, "whoosh_soft", 1.0)         # the blocks lift
hit(W(1, "Blood") + 0.62, "impact_medium", -1.0)      # BLOOD lands
hit(L(2) - 0.18, "whoosh_soft")                       # cut: why now
hit(W(2, "600") + 0.02, "impact_small", -4.0)         # the Hacker News count lands on 601
hit(L(3) - 0.18, "whoosh_fast", -2.0)                 # cut: the trick
hit(L(4) - 0.18, "ui_swipe", 1.0)                     # cut: memory safety
hit(W(4, "compiles") + 0.9, "stamp", 2.0)             # WON'T COMPILE
hit(W(4, "lifetime") + 0.12, "ui_toggle_off", 2.0)    # lifetimes struck out
hit(L(5) - 0.18, "whoosh_soft")                       # cut: services
hit(W(6, "disk") + 0.3, "thunk_stamp", 2.0)           # the real disk is struck out
hit(L(7) - 0.18, "ui_swipe", 1.0)                     # cut: property tests
hit(W(7, "1") + 0.02, "impact_small", 1.0)            # 535 -> 1
hit(L(8) + 0.55, "whoosh_fast", -2.0)                 # cut: batteries
hit(W(8, "64") + 0.05, "ui_chime", -1.0)              # 64 lines
hit(L(9) - 0.18, "whoosh_soft")                       # cut: run time
t0 = L(9) - 0.18 + 0.3                                  # the runtime race starts
hit(t0 + 36.3 / 86.2 * (W(9, "ripgrep") + 0.45 - t0), "camera_shutter", 4.0)   # bgrep finishes: 36.3 ms (over "runs", so quieter)
hit(W(9, "ripgrep") + 0.62, "stamp", 0.0)             # 2.4x
hit(W(10, "catch") - 0.02, "heavy_stamp", -1.0)       # THE CATCH
hit(L(11) - 0.18, "ui_swipe", 1.0)                    # cut: build
hit(W(11, "seconds") - 0.36, "rise_mid", -1.0)        # the riser lands just before the shutter (end mode; 0.35 s = one event)
hit(W(11, "seconds"), "camera_shutter", 7.0)          # 9.5 s
hit(W(11, "Cargo") + 0.08, "camera_shutter", 7.0)     # 0.74 s
hit(W(11, "under") + 0.1, "stamp", 1.0)               # 12.8x slower
hit(L(12) + 0.1, "whoosh_fast", -2.0)                 # cut: before you switch
hit(W(12, "gaps") - 0.3, "soft_tap", 6.0)             # ownership checker
hit(W(12, "gaps") + 0.66, "soft_tap", 6.0)            # crypto row
hit(L(13) - 0.18, "whoosh_soft")                      # cut: outro
hit(W(13, "Subscribe") - 0.1 + 1.47, "confirm_chime", -6.0)   # the bell on the end card
