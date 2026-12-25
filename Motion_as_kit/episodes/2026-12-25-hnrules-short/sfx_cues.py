# Hacker News Short: sparse punctuation (RUNBOOK section 18). Signature sound: a toggle switch thrown (switch_snap =
# the VCR clunk plus two clicks, so the throw is heard on a phone). Each switch sits where it is on the panel (pan).
# Takes (audio/sfx is not versioned), for N in 1..3 with M = N % 2 + 1:
#   ffmpeg -i vcr_clunk_N.mp3 -i ui_toggle_on_M.mp3 -filter_complex "amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.89" -b:a 192k switch_snap_N.mp3
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
MODE["switch_snap"] = "onset"
g = lambda n, d=0.0: _cat[n]["gain_db"] + d
SIGNATURE = "switch_snap"


def W(line, word, nth=0):
    ws = [w for w in LY[line]["words"] if "".join(ch for ch in w["w"].lower() if ch.isalnum()) == "".join(ch for ch in word.lower() if ch.isalnum())]
    return ws[nth]["start"]


L = lambda i: LY[i]["start"]
hit = lambda t, n, d=0.0, **kw: S.hit(t, n, g(n, d), **kw)
snap = lambda t, pan, db=-15.0: S.hit(t, "switch_snap", db, pan=pan)
DUR = json.loads((Path(EP) / "data" / "audio.json").read_text(encoding="utf-8"))["duration"]

snap(0.12, 0.3)                                                     # the Christmas switch is thrown: the hook
hit(L(1) - 0.1, "paper_flip", 0.0)                                  # the thread panel
snap(W(1, "latest") - 0.14, -0.3)                                   # switch 1
hit(W(1, "jump") - 0.06, "ui_swipe", 3.0)                           # the newest comment jumps up
snap(W(2, "/over?points=200") - 0.05, -0.1)                         # switch 2
hit(W(2, "only") + 0.1, "paper_slide", 2.0)                         # the small ones leave
hit(L(3) - 0.05, "whoosh_soft")                                     # "good posts get missed" slams in
snap(W(3, "pool") - 0.05, 0.1)                                      # switch 3
hit(W(3, "chances") + 0.02, "glass_chime_mid", -1.0)                # a second chance
snap(W(4, "Christmas") - 0.05, 0.3)                                 # switch 4
hit(W(4, "red") - 0.04, "station_chime", -2.0)                      # the bar turns red
hit(L(5) - 0.05, "whoosh_soft")                                     # the list
hit(L(6) - 0.02, "whoosh_soft")                                     # the question card
snap(DUR - 0.84, 0.0, -19.0)                                        # all off: back to the start
