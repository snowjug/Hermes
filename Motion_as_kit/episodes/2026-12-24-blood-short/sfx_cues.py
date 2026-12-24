# Blood Short: a stadium scoreboard. Punctuation only (RUNBOOK section 18): the hook hit, a sound on the major cuts, a sound on each
# reveal (0.2 s, BLOOD, THE CATCH, 9.5 s; all with mid-range content so phone speakers carry them), one riser into the loop seam,
# the end card's chime, and ONE signature sound, the board's flap row. Times follow the words, as in scenes/main.ts.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
g = lambda n, d=0.0: _cat[n]["gain_db"] + d + 3.0
SIGNATURE = "flap_row"

check3, name, tests = "3.6 million", "0.2 seconds", "reuses old"
catch, test5, pre, cta = "the catch", "million-line test", "pre-alpha", "Fast to check"
n95 = S.t(test5, "9.5")
end_card = S.line(cta)["start"]

# 14 hits (the sparse profile's budget for this length); the flap rows are micro sounds, so three of them
S.hit(0.02, "impact_medium", g("impact_medium", 1.0))                        # the board is lit: the hook
S.hit(S.t(check3, "Change"), "ui_error", g("ui_error", 4.0))                 # one line turns red
S.hit(S.t(check3, "How") - 0.02, "whoosh_soft", g("whoosh_soft", 0.0))       # cut: how fast?
S.hit(S.t(name, "0.2"), "success_ding", g("success_ding", 3.5))              # 0.2 s lands
S.hit(S.t(name, "Blood") - 0.44, "ui_confirm", g("ui_confirm", 1.5))         # BLOOD lights, letter by letter
S.hit(S.line(tests)["start"] + 0.5, "whoosh_fast", g("whoosh_fast", -1.0))   # cut: the test lamps
S.hit(S.t(tests, "skips"), "flap_row", g("flap_row", 9.0))                   # SKIP flaps across the lamps (signature)
S.hit(S.line(tests)["end"] + 0.25, "flap_row", g("flap_row", 9.0))           # the board flips to the repo
S.hit(S.t(catch, "catch"), "ui_error", g("ui_error", 6.5))                   # THE CATCH
S.hit(n95 + 0.02, "station_chime", g("station_chime", 2.0))                  # 9.5 s (the music's last drop lands with it)
S.hit(S.t(test5, "Rust's") - 0.1, "flap_row", g("flap_row", 9.0))            # the board flips to Cargo's time
S.hit(S.t(pre, "breaking"), "glitch_burst", g("glitch_burst", 6.0))          # the letters break
S.hit(end_card + 1.47, "confirm_chime", g("confirm_chime", -4.0))            # the end card's subscribe chime
S.hit(DUR - 0.01, "rise_short", g("rise_short", 1.5))                        # end mode: the flap back to frame 0, into its hit
