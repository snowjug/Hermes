# WLED video: sparse punctuation (RUNBOOK section 18). Signature sound: the winter bell (glass_chime_high) on each light reveal.
# One transition per cut, one accent per reveal; reveals use mid-range sounds phones can play. Anchors = scenes/main.ts.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
g = lambda n, d=0.0: _cat[n]["gain_db"] + d
SIGNATURE = "glass_chime_high"


def W(line, word, nth=0):
    ws = [w for w in LY[line]["words"] if "".join(ch for ch in w["w"].lower() if ch.isalnum()) == "".join(ch for ch in word.lower() if ch.isalnum())]
    return ws[nth]["start"]


L = lambda i: LY[i]["start"]
hit = lambda t, n, d=0.0, **kw: S.hit(t, n, g(n, d), **kw)

tfw = 0.26 + 240 / 76                                              # the countdown hits zero on the bar-1 downbeat (main.ts tfw)
tz = W(10, "zero")

# hook: the countdown, then fireworks
hit(0.05, "count_roll", 1.0, length=max(1.0, tfw - 0.35))          # the strip fills (one texture, not a tick per LED)
hit(tfw - 0.36, "rise_mid", 0.0)                                   # riser into zero (more than LAYER_S before the bang)
hit(tfw + 0.02, "firework_big", -3.5, pan=-0.2)                    # fireworks: bang and boom on the zero
hit(W(0, "fireworks"), "firework_burst", -2.0, pan=-0.3)           # ... and again on the word, with the burst on the left
# what it is
hit(L(1) - 0.12, "whoosh_soft", 0.0, pan=-0.3)
hit(W(1, "WLED") - 0.08, "glass_chime_high", 0.0)                  # the name
hit(W(1, "ESP32") - 0.65, "whoosh_fast", -2.0, pan=0.3)            # cut to the board
# effects
hit(L(2) - 0.14, "whoosh_fast", -1.0, pan=0.3)
hit(W(2, "200") + 0.05, "glass_chime_high", -1.0)
hit(W(2, "50"), "ui_chime", -2.0)
# the bench: wiring, flashing, connecting
hit(L(3) - 0.14, "whoosh_soft", 0.0, pan=0.3)
hit(W(3, "data") - 0.1, "ui_toggle_on", 4.0)                       # the first wire clicks in
hit(W(3, "grounds") + 0.05, "ui_confirm", -1.0)                    # all connected
hit(L(4) - 0.12, "whoosh_soft", -1.0, pan=-0.3)
hit(W(4, "install.wled.me") + 0.55, "mouse_click", 0.0)            # INSTALL
hit(W(4, "Thirty") - 0.15, "whoosh_fast", -2.0, pan=-0.3)          # match cut to the roof
hit(W(4, "orange") - 0.1, "success_ding", 0.0)                     # the first 30 LEDs light
hit(L(5) - 0.12, "whoosh_soft", -1.0, pan=0.3)
# the remote
hit(L(6) - 0.14, "whoosh_fast", -1.0, pan=-0.3)
# segments
hit(W(7, "fire") - 0.1, "glass_chime_high", 0.0)
hit(W(7, "aurora") - 0.1, "glass_chime_mid", -1.0)
# the midnight trick
hit(L(8) - 0.12, "whoosh_soft", 0.0, pan=0.3)
# the countdown and the payoff
hit(L(9) - 0.14, "whoosh_long", 0.0)
hit(W(9, "counts") - 0.1, "count_roll", 1.0, length=max(1.0, tz - W(9, "counts") - 0.35))
hit(tz - 0.36, "rise_long", 1.0)
hit(tz + 0.02, "firework_big", 1.0, pan=-0.2)                      # zero: the biggest bang, boom under it
hit(tz + 0.95, "firework_burst", 3.0, pan=0.35)
hit(tz + 2.32, "firework_burst", 1.0, pan=-0.35)                   # bang with the late burst, under the pause
# the catch
hit(W(11, "catch") - 0.1, "stamp", -14 - _cat["stamp"]["gain_db"])
hit(W(11, "five", 0) + 0.1, "ui_confirm", -1.0)                    # 5.5 A lands
hit(L(12) - 0.12, "whoosh_soft", -1.0, pan=0.3)
# the update
hit(L(13) - 0.16, "whoosh_soft", 0.0, pan=-0.3)
hit(W(13, "changing") + 0.05, "ui_error", 4.0)                     # the web page is blocked
# the end card
hit(L(14) - 0.16, "whoosh_soft", 0.0)
hit(W(14, "yours") - 0.1, "glass_chime_high", 0.0)
t0 = W(14, "Subscribe") - 0.15
hit(t0 + 0.9, "mouse_click", 0.0)
hit(t0 + 1.47, "confirm_chime", -4.0)
