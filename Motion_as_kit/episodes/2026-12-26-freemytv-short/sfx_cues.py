# Free My TV Short: sparse punctuation (RUNBOOK section 18). Signature sound: remote_press, the Home / OK press that turns the
# screen (a plastic click, a toggle tick and a short air swish; takes in this episode's sfx/, made from the library's
# mouse_click + ui_toggle_on + whoosh_fast). Around it only: the stock home powering down, a fast whoosh as the
# BEFORE | AFTER divider runs, a chime as the glass shelf arrives, an error blip on the refused sponsored row, one ding as the
# star count lands, and the end card. Times come from the plate's beat table: node tools/dump_events.mjs.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

_EPD = Path(EP)


class _Library:
    """this episode's own takes first, then the shared library (audio/sfx)"""

    def __init__(self, shared, own):
        self.shared, self.own = shared, own

    def glob(self, pattern):
        return sorted(self.own.glob(pattern)) or sorted(self.shared.glob(pattern))


SFX = _Library(SFX, _EPD / "sfx")

S = Sheet(globals())
_cat = json.loads((_EPD.parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
MODE["remote_press"] = "onset"
g = lambda n, d=0.0: _cat[n]["gain_db"] + d
SIGNATURE = "remote_press"

ev = json.loads((_EPD / "data" / "events.json").read_text(encoding="utf-8"))

# the presses the viewer should hear, with their own take and rate (take 3 is the same sample as take 1); the OK press
# that brings the old screen back is the loudest because the voice speaks over it
press = {"help": (-11.0, 0.95, 2), "picks": (-11.0, 1.04, 1), "back": (-4.0, 0.90, 2),
         "catch": (-10.0, 0.97, 1), "ask": (-12.0, 1.05, 2)}   # db, rate, take
S.hit(ev["hook"], "remote_press", -10.0, take=1)
for p in ev["panels"]:
    if p["press"] is not None and p["kind"] in press:
        db, rate, take = press[p["kind"]]
        S.hit(p["press"], "remote_press", db, rate=rate, take=take)
S.hit(ev["off"], "power_down", -14.0)                  # the stock home screen is switched off
S.hit(ev["slide"] + 0.2, "whoosh_fast", -13.0)          # the BEFORE | AFTER divider runs across the TV
S.hit(ev["tiles"], "glass_chime_mid", -15.0)            # the glass shelf arrives
S.hit(ev["cross"], "ui_error", -15.0)                   # a sponsored row is refused
S.hit(ev["stars"] + 0.1, "success_ding", -18.0)         # 7,000+ stars stamps onto the card
S.hit(ev["sub0"] + 0.9, "confirm_chime", -14.0)         # SUBSCRIBE clicks
