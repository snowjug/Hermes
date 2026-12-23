# scrcpy Short: die-cut stickers slapped on colour floods. Sparse (RUNBOOK section 18): a hit per scene change or reveal, one riser
# into the name, one typing burst and ONE signature sound, paper_slap (the sticker slap).
# Anchors = scenes/main.ts (a slap lands 0.16 s after it starts).
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
g = lambda n, d=0.0: _cat[n]["gain_db"] + d + (0.0 if n in ("room_tone", "data_stream", "count_roll", "key_burst") else 7.0)
SIGNATURE = "paper_slap"


def W(line, word, nth=0):
    key = lambda s: "".join(ch for ch in s.lower() if ch.isalnum())
    ws = [w for w in LY[line]["words"] if key(w["w"]) == key(word)]
    return ws[nth]["start"]


bed("room_tone", 0.0, DUR, g("room_tone", -3.0))

# hook: the message arrives
S.hit(0.03, "ui_chime", g("ui_chime", 0.0))
# the sticker peels off
S.hit(2.28, "paper_flip", g("paper_flip", -1.0))
# the phone's screen lands in the window on the PC
S.hit(W(1, "screen"), "paper_slap", g("paper_slap", 2.0))
# the real keyboard
S.hit(W(2, "Type") + 0.1, "key_burst", g("key_burst", 8.0), length=0.75, fade=0.15)
# NO ROOT, NO APP
S.hit(W(3, "No"), "stamp", g("stamp", -1.0))
S.hit(W(3, "no", 1), "thunk_stamp", g("thunk_stamp", -1.0))
# into the diagram
S.hit(LY[3]["end"] + 0.08, "whoosh_fast", g("whoosh_fast", -4.0))
# the name: the riser runs into the hit (placed by its onset: 0.6 s long, so it ends on the impact)
S.hit(W(5, "scrcpy,") - 0.52, "rise_short", g("rise_short", -1.0), mode="onset")
S.hit(W(5, "scrcpy,") + 0.08, "impact_medium", g("impact_medium", -2.0))
# the real star count, stamped on the word
S.hit(W(5, "158,000") + 0.04, "paper_slap", g("paper_slap", 0.0))
# the window opens, after "Allow" and the second run
S.hit(W(6, "and") + 0.52, "paper_slap", g("paper_slap", 2.0))
# the catch, then the ANDROID ONLY card landing
S.hit(W(7, "The") - 0.02, "heavy_stamp", g("heavy_stamp", -2.0))
S.hit(W(7, "catch:") + 0.31, "thunk_stamp", g("thunk_stamp", -2.0))
# the subscribe bell
S.hit(W(8, "you") + 1.47, "confirm_chime", g("confirm_chime", -2.0))
