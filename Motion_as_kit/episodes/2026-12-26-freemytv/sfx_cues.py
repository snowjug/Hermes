# Free My TV video: sparse punctuation (RUNBOOK section 18). Signature sound: the ding when Free My TV takes over.
# One transition per camera move, one accent per reveal; reveals use mid-range sounds a phone can play. Anchors = scenes/main.ts.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
g = lambda n, d=0.0: _cat[n]["gain_db"] + d
SIGNATURE = "success_ding"


def W(line, word, nth=0):
    norm = lambda s: "".join(ch for ch in s.lower() if ch.isalnum())
    ws = [w for w in LY[line]["words"] if norm(w["w"]) == norm(word)]
    return ws[nth]["start"]


L = lambda i: LY[i]["start"]
# +4 dB over the catalogue: the effects were buried under the bed (sound critic, round 2)
hit = lambda t, n, d=0.0, **kw: S.hit(t, n, g(n, d + 4.0), **kw)

hit(0.40, "whoosh_soft", 1.0)                                   # the hook headline lands
hit(0.57, "heavy_stamp", -2.0, take=2)                          # the AD stamp slams onto the banner
hit(8.0, "paper_slap", 8.0)                                     # the banner drops and shoves the apps down
hit(W(0, "ad") + 0.02, "ui_error", 4.0)                         # the AD
hit(W(1, "banner") - 0.02, "whoosh_fast", -2.0, pan=-0.2)       # push in on the banner
hit(L(2) + 0.05, "paper_slide", 3.0, pan=-0.35)                 # Google's help page slides in
hit(W(2, "sponsored") + 0.05, "ui_confirm", 0.0)                # "sponsored content" marked
hit(13.86, "success_ding", 1.0, take=1)                         # Home pressed: the clean screen (signature)
hit(L(5) - 0.05, "whoosh_soft", pan=-0.25)                      # cut: the name
hit(W(5, "7,000") - 0.1, "level_up", -1.0)                      # the star figure pops in
hit(28.75, "whoosh_doppler", 0.0, pan=-0.3)                     # the stock screen slides out
hit(L(7) - 0.1, "whoosh_soft", pan=0.25)                        # cut: the picks
hit(35.35, "whoosh_long", 0.0)                                  # the drawer
hit(W(9, "sunset") + 0.05, "glass_chime_low", 0.0)              # dusk to night
hit(L(10) - 0.05, "whoosh_soft", pan=-0.25)                     # cut: setup
hit(L(11) - 0.05, "ui_swipe", 5.0)                              # step 1
hit(L(12) - 0.1, "whoosh_soft", pan=-0.3)                       # step 2: to the laptop
hit(L(13) - 0.05, "ui_swipe", 5.0)                              # step 3
hit(53.30, "success_ding", 1.0, take=1)                         # pick Free My TV (signature)
hit(W(14, "uninstalled") - 0.1, "ui_chime", -1.0)               # nothing uninstalled
hit(W(14, "back"), "whoosh_fast", -2.0)                         # the factory screen comes back up
hit(W(15, "crashes"), "ui_error", 4.0)                          # the crashes (one hit for the burst)
hit(W(15, "switches") + 0.05, "ui_confirm", -1.0)               # back to Original by itself
hit(W(16, "catch"), "station_chime", -1.0)                      # THE CATCH
hit(68.9, "ui_swipe", 5.0)                                      # catch 2
hit(W(17, "stops") + 0.02, "ui_error", 4.0)                     # casting stops
hit(72.45, "ui_swipe", 5.0)                                     # catch 3
hit(76.55, "ui_swipe", 5.0)                                     # catch 4
hit(W(20, "way") + 0.05, "whoosh_long", 1.0)                    # the sweep to AFTER
hit(W(21, "Subscribe") + 1.45, "confirm_chime", -4.0)           # the bell on the end card
