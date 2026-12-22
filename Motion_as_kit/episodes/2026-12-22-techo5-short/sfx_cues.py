# TECHO5 Short: a wall of pasted posters. The signature sound is the paper rip of each poster coming off; otherwise one hit per landing
# (a stamp, a slap, the brick, the loop). Anchors = scenes/main.ts (RUNBOOK section 18).
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
# all hits +3 dB: rips, slaps and the brick sat under voice and music on phone speakers
g = lambda n, d=0.0: _cat[n]["gain_db"] + d + 3.0
SIGNATURE = "paper_rip"


def W(line, word, nth=0):
    ws = [w for w in LY[line]["words"] if "".join(ch for ch in w["w"].lower() if ch.isalnum()) == "".join(ch for ch in word.lower() if ch.isalnum())]
    return ws[nth]["start"]


L = lambda i: LY[i]["start"]
tear = lambda t, r=1.0: S.hit(t + 0.02, "paper_rip", g("paper_rip", 0.0), rate=r, length=0.55, fade=0.2)

S.hit(0.02, "paper_slap", g("paper_slap", 2.0), rate=0.85)
S.hit(W(0, "ads") - 0.02, "thunk_stamp", g("thunk_stamp", -1.0))
tear(L(1) - 0.2)
S.hit(W(1, "system.") + 0.3, "thunk_stamp", g("thunk_stamp", -1.0))      # 'THE WHOLE SYSTEM, REPLACED' lands
tear(L(2) + 0.05, 1.08)
tear(L(3) - 0.02, 0.94)
tear(L(4) - 0.2, 1.02)
S.hit(W(4, "answers") - 0.22, "success_ding", g("success_ding", -4.0))   # the light comes on
tear(L(5) - 0.2, 0.9)
tear(L(6) - 0.2, 1.12)
S.hit(W(6, "brick") - 0.2, "block_thud", g("block_thud", 2.0), rate=0.75)
tear(L(7) + 0.1, 0.98)
S.hit(26.95, "confirm_chime", g("confirm_chime", -7.0), take=2)          # the subscribe bell (no slap on the loop: the hook slap covers it)
