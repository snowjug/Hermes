# Immich video: sparse punctuation (RUNBOOK section 18). Signature sound: the camera shutter (a photo is found / named).
# One transition per cut, one accent per reveal; reveals use mid-range sounds phones can play. Anchors = scenes/main.ts.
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

hit(0.05, "camera_shutter", 4.0)                                   # the hook: a shot
hit(2.45, "success_ding", -1.0)                                     # the matches land, ticked one by one
hit(5.50, "ui_swipe", -22 - _cat["ui_swipe"]["gain_db"])            # the second search swaps in (lands on the query swap)
hit(L(2) - 0.22, "whoosh_soft")                                    # cut: the name
hit(W(2, "Immich"), "glass_chime_mid", -18 - _cat["glass_chime_mid"]["gain_db"])  # "Immich"
hit(L(3) - 0.2, "whoosh_soft")                                     # cut: yours
hit(L(4) - 0.2, "ui_swipe", 1.0)                                   # cut: proof
hit(W(4, "stars") + 0.5, "ui_confirm", -18 - _cat["ui_confirm"]["gain_db"])      # the star burst
hit(W(4, "version") - 0.05, "camera_shutter", -10 - _cat["camera_shutter"]["gain_db"])  # v4.0.0
hit(L(5) - 0.25, "whoosh_soft")                                    # cut: the phone
hit(W(6, "duplicates") - 0.05, "ui_confirm", -21 - _cat["ui_confirm"]["gain_db"])  # already there: skipped (a good thing, not an error)
hit(L(7) - 0.25, "whoosh_soft")                                    # cut: the timeline
hit(L(8) - 0.2, "ui_swipe", 1.0)                                   # cut: faces
hit(W(8, "search") + 0.3, "camera_shutter", -13 - _cat["camera_shutter"]["gain_db"])  # her photos pop up
hit(L(9) + 0.7, "whoosh_soft")                                     # cut: the map (after the search result)
hit(W(9, "memories") - 0.05, "ui_chime", -1.0)                     # memories
hit(L(10) - 0.2, "ui_swipe", 1.0)                                  # cut: family
hit(L(11) - 0.2, "rise_mid", -1.0)                                 # the question spins up
hit(L(12) - 0.15, "whoosh_soft")                                   # cut: numbers
hit(W(13, "closest") + 0.05, "success_ding", -2.0)                 # nearest neighbours light up
hit(L(14) - 0.2, "ui_swipe", 1.0)                                  # cut: reading text
hit(L(15) - 0.2, "whoosh_soft")                                    # cut: version 4
hit(W(15, "passkeys") - 0.05, "ui_confirm", -3.0)                  # first tile
hit(W(16, "catch") - 0.4, "rise_tone", 0.0)                        # into the catch
hit(W(16, "catch"), "heavy_stamp", -11 - _cat["heavy_stamp"]["gain_db"])  # THE CATCH (audible on a phone)
hit(W(16, "catch"), "paper_flip", -7 - _cat["paper_flip"]["gain_db"])     # its paper slap
hit(L(17) - 0.1, "paper_flip", 0.0)                                # cards deal into three copies
hit(W(17, "probably") + 0.02, "thunk_stamp", -11 - _cat["thunk_stamp"]["gain_db"])  # "Probably not."
hit(W(17, "probably") + 0.02, "paper_flip", -8 - _cat["paper_flip"]["gain_db"])
hit(L(18) - 0.2, "whoosh_soft")                                    # cut: the demo
hit(W(18, "subscribe") - 0.15 + 1.47, "confirm_chime", -6.0)       # the bell on the end card
