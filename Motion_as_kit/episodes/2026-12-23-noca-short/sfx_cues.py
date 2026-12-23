# NOCA Short: a video-referee replay. Punctuation only (RUNBOOK section 18): one sound per cut, an impact on the pop-up slam and on the
# REFUSED stamp, and ONE signature sound, the rising check whistle (the video check and the yellow card). Anchors = scenes/main.ts.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
g = lambda n, d=0.0: _cat[n]["gain_db"] + d
SIGNATURE = "scan_sweep"

S.hit(0.02, "heavy_stamp", g("heavy_stamp", 3.0))                                     # the cold-open ruling
S.hit(S.t("looked at a screen", "looked"), "camera_shutter", g("camera_shutter", 12.0), take=2)  # the first screenshot
S.hit(S.t("jumped in front", "pop-up") - 0.08, "glitch_burst", g("glitch_burst", 9.0))  # the pop-up slams in
S.hit(S.t("blind click", "blind") - 0.2, "whoosh_fast", g("whoosh_fast", -1.0))         # cut: the replay wipe
S.hit(S.t("blind click", "hit"), "ui_error", g("ui_error", 4.5))                        # the blind click lands on Delete all
S.hit(S.t("check first", "NVIDIA's") - 0.22, "scan_sweep", g("scan_sweep", 2.0))       # cut: the video check (signature)
S.hit(S.t("check first", "refused") - 0.02, "heavy_stamp", g("heavy_stamp", 3.5))      # CLICK REFUSED
S.hit(S.t("looks again", "looks"), "camera_shutter", g("camera_shutter", 12.0), take=2) # cut: it looks again (a new screenshot)
S.hit(S.t("five controls", "That's") - 0.14, "whoosh_fast", g("whoosh_fast", -2.0))     # cut: the scoreboard
S.hit(S.t("keys never", "never") - 0.05, "glitch_burst", g("glitch_burst", 9.0))        # NEVER ENTER: the keys bounce off
S.hit(S.t("The catch", "The") - 0.02, "heavy_stamp", g("heavy_stamp", 2.0), rate=0.92)  # THE CATCH card
S.hit(S.t("would you let", "So") + 1.47, "confirm_chime", g("confirm_chime", -4.0))     # the subscribe click
S.hit(DUR - 0.03, "whoosh_reverse", g("whoosh_reverse", -1.0))                          # the loop: builds into the first frame
