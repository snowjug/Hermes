# DSH Go video: sparse punctuation (RUNBOOK section 18). The signature sound is the pneumatic air valve: it plays when a capsule
# leaves. One transition per cut, one accent per reveal or stamp. Anchors = scenes/main.ts.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
g = lambda n, d=0.0: _cat[n]["gain_db"] + d
SIGNATURE = "air_escape"


def W(line, word, nth=0):
    ws = [w for w in LY[line]["words"] if "".join(ch for ch in w["w"].lower() if ch.isalnum()) == "".join(ch for ch in word.lower() if ch.isalnum())]
    return ws[nth]["start"]


L = lambda i: LY[i]["start"]
hit = lambda t, n, d=0.0, **kw: S.hit(t, n, g(n, d), **kw)

hit(0.02, "desk_bell", 0.0)                                   # the agent asks: something needs you
hit(L(1) + 0.22, "whoosh_long", -3.0)                         # pull back: far from your desk (near the move's peak, 1.5 s before the signature)
launch = L(2) - 0.05                                          # main.ts A.launch: the capsule leaves in the pause
hit(launch, "air_escape", 5.0, length=1.2, fade=0.3)          # SIGNATURE: the capsule leaves
hit(W(2, "phone") + 0.12, "desk_bell", 1.0)                  # it lands in the phone: the brass bell
hit(L(3) - 0.2, "paper_slide", 3.0)                           # the approval card opens
hit(W(4, "Allow") - 0.02, "mouse_click", 5.0)                 # tap: Allow once
hit(W(4, "once") + 0.04, "success_ding", -2.0)                # ALLOWED ONCE (a sound a phone speaker plays)
hit(W(4, "carries") + 0.63, "air_escape", 2.0, length=0.6, fade=0.2)  # SIGNATURE: the answer capsule rides back
hit(W(4, "Tap", 1) + 0.04, "paper_flip", 1.0)                 # a second request
hit(W(4, "doesn't") - 0.02, "ui_error", 0.0)                  # DECLINED (mid-range, heard on a phone)
hit(L(5) + 0.15, "whoosh_soft")                               # cut: what it is
hit(W(5, "DeepSeek's") - 0.08, "paper_slap", 8.0)             # the name plates drop in
hit(L(7) - 0.08, "whoosh_fast", -3.0)                         # cut: phone control
hit(W(7, "blocked") - 0.08, "thunk_stamp", 1.0)               # locked
hit(L(8) + 0.33, "whoosh_soft")                               # to the computer
hit(W(8, "code") + 0.12, "ui_confirm", 1.0)                   # paired
hit(L(9) + 0.13, "ui_swipe", 2.0)                             # cut: steer
hit(L(10) - 0.1, "whoosh_long", -3.0)                         # cut: the hive
hit(W(11, "waiting") - 0.2, "ui_confirm", -2.0)               # the one queue
hit(L(12) - 0.08, "whoosh_soft", -2.0)                        # cut: proof
hit(W(12, "stars") + 0.36, "success_ding", -4.0)
hit(W(13, "catch") + 0.10, "heavy_stamp", -1.0)               # THE CATCH lands
hit(W(13, "unofficial") - 0.08, "paper_slap", 2.0)
hit(W(14, "read") - 0.08, "paper_slap", 0.0)                  # READ, THEN TAP
hit(L(15) + 0.30, "whoosh_soft")                              # cut: your pocket
sub = W(15, "Subscribe") - 0.05
hit(sub + 1.47, "confirm_chime", -5.0)                        # the bell on the end card
