# Hacker News video: sparse punctuation (RUNBOOK section 18). Signature sound: the lens clink of the UV torch.
# One transition per camera flight, one accent per reveal; reveals use mid-range sounds phones can play. Anchors = scenes/main.ts.
# switch_snap (the vote lock) is built as described in ../2026-12-25-hnrules-short/sfx_cues.py.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
MODE["switch_snap"] = "onset"
g = lambda n, d=0.0: _cat[n]["gain_db"] + d
SIGNATURE = "glass_chime_mid"


def W(line, word, nth=0):
    ws = [w for w in LY[line]["words"] if "".join(ch for ch in w["w"].lower() if ch.isalnum()) == "".join(ch for ch in word.lower() if ch.isalnum())]
    return ws[nth]["start"]


L = lambda i: LY[i]["start"]
hit = lambda t, n, d=0.0, **kw: S.hit(t, n, g(n, d), **kw)

hit(0.12, "paper_slap", 2.0)                                       # the hook: the comment lands
hit(0.55, "power_down", 0.0)                                       # and its text goes grey
hit(W(0, "sinks") + 0.02, "downlifter_short", 2.0)                 # the story sinks
hit(W(0, "why") - 0.05, "glass_chime_low", 0.0)                    # WHY?
hit(L(1) + 0.45, "power_down", 0.0)                                # the lamp dies
hit(W(1, "Hacker") - 0.4, "paper_slide", 0.0, pan=0.3)             # the grey comment comes back
hit(W(1, "Hacker") - 0.02, "glass_chime_mid", 0.0)                 # the torch clicks on (signature: a rule found)
hit(W(2, "switched") - 0.05, "rise_mid", 0.0)                       # the sweep builds
hit(W(2, "on"), "glass_chime_mid", 0.0)                             # every rule lights up
hit(W(3, "Undocumented") - 0.3, "whoosh_soft", pan=-0.3)           # cut: the list
hit(W(3, "stars") + 0.02, "ui_confirm", -1.0)                      # the stars land
hit(L(4) + 0.2, "whoosh_soft", pan=0.3)                            # cut: the thread
hit(W(4, "latest") + 0.03, "glass_chime_mid", 0.0)                  # item -> latest
hit(W(4, "newest") - 0.1, "ui_swipe", 6.0)                          # the comments re-order
hit(L(5) - 0.1, "whoosh_fast", pan=-0.3)                           # cut: the front page
hit(W(5, "/over?points=100") + 0.02, "glass_chime_mid", 0.0)        # the hidden address lights up
hit(W(5, "disappear") - 0.35, "paper_slide", 2.0)                  # the small stories leave
hit(W(6, "/pool"), "glass_chime_mid", 0.0)                          # the third address: the pool tray is on
hit(L(7) - 0.05, "whoosh_soft", pan=0.3)                           # cut: karma and clocks
hit(W(8, "31") - 0.15, "ui_swipe", 0.0)                            # cut: karma
hit(W(8, "flag") + 0.02, "ui_confirm", -1.0)                       # 31: flag
hit(W(8, "downvote") + 0.02, "ui_confirm", -1.0)                   # 501: downvote
hit(L(9) - 0.1, "whoosh_soft", pan=0.3)                            # cut: clocks
S.hit(W(9, "1") + 0.85, "switch_snap", -15.0)                      # then it locks
hit(L(10) + 0.2, "whoosh_fast", pan=-0.3)                          # cut: the front page
hit(W(10, "flame-war") - 0.02, "ui_error", 5.0)                    # the detector fires
hit(L(11) - 0.05, "whoosh_soft", pan=-0.3)                         # cut: the top of the page
hit(W(12, "red") - 0.1, "glass_chime_high", 0.0)                   # Christmas: the bar turns red
hit(L(13) - 0.05, "whoosh_soft", pan=0.3)                          # cut: the catch
hit(W(13, "unofficial") + 0.15, "heavy_stamp", -13 - _cat["heavy_stamp"]["gain_db"])   # UNOFFICIAL lands (in the voice's dip)
hit(L(14) - 0.7, "whoosh_long", 0.0)                               # cut: before / after
hit(W(14, "Subscribe") - 0.2 + 1.47, "confirm_chime", -5.0)        # the bell on the end card
