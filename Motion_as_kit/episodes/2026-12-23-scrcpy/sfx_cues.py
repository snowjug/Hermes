# scrcpy video: a sunlit desk. Effects are punctuation only (RUNBOOK section 18): a transition per scene change, one hit per reveal,
# one riser into the second screen, and ONE signature sound (ui_chime) only when the phone's screen arrives on the computer.
# Anchors = scenes/main.ts.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
g = lambda n, d=0.0: _cat[n]["gain_db"] + d + (0.0 if n in ("room_tone", "data_stream", "key_burst") else 7.0)
SIGNATURE = "ui_chime"


def W(line, word, nth=0):
    key = lambda s: "".join(ch for ch in s.lower() if ch.isalnum())
    ws = [w for w in LY[line]["words"] if key(w["w"]) == key(word)]
    return ws[nth]["start"]


bed("room_tone", 0.0, DUR, g("room_tone", -3.0))

# hook: a copy of the screen flies into a window, then a message drops on both screens
S.hit(0.40, "whoosh_soft", g("whoosh_soft", -3.0))
S.hit(0.52, "ui_chime", g("ui_chime", -1.0))
S.hit(W(0, "phone") + 0.2, "ui_bubble", g("ui_bubble", 0.0))
# click and type
S.hit(W(1, "Click") + 0.27, "mouse_click", g("mouse_click", 1.0))
S.hit(W(1, "type") + 0.05, "key_burst", g("key_burst", 3.0), length=1.3, fade=0.15)
# the name (the impact lands with the letters)
S.hit(W(2, "scrcpy") + 0.15, "impact_medium", g("impact_medium", -4.0))
# the second screen: riser into it, the signature as it opens
S.hit(W(3, "second"), "rise_mid", g("rise_mid", -1.0))
S.hit(W(3, "second") + 0.36, "ui_chime", g("ui_chime", -1.0), rate=1.12)
# drag and drop: the file lands
S.hit(W(4, "Drag") + 0.15, "ui_swipe", g("ui_swipe", 2.0))
S.hit(W(4, "lands") + 0.02, "thump", g("thump", -5.0))
# record, camera
S.hit(W(6, "camera") + 0.25, "camera_shutter", g("camera_shutter", -2.0))
# three steps, the phone, Developer options
S.hit(W(7, "Setting") - 0.1, "whoosh_soft", g("whoosh_soft", -2.0))
S.hit(W(8, "One") - 0.05, "whoosh_fast", g("whoosh_fast", -5.0))
S.hit(W(8, "times") + 0.02, "success_ding", g("success_ding", -5.0))
# the official page, the fake one (the stamp lands with the cross)
S.hit(W(9, "Two") - 0.1, "whoosh_soft", g("whoosh_soft", -3.0))
S.hit(W(9, "sites") + 0.3, "stamp", g("stamp", -5.0))
# plug in, allow, the window opens
S.hit(W(10, "cable") + 0.46, "key_enter", g("key_enter", 7.0))
S.hit(W(10, "allow") + 0.12, "soft_tap", g("soft_tap", 7.0))
S.hit(W(10, "phone") + 0.38, "ui_chime", g("ui_chime", -1.0))
# wireless: the link is up as the cable comes out
S.hit(W(11, "Wi-Fi") + 0.3, "radar_blip", g("radar_blip", 3.0))
# how it works: the flow of frames
S.hit(W(12, "trick") - 0.15, "whoosh_long", g("whoosh_long", -2.0))
# the figures, the version, the stars
S.hit(W(13, "70") + 0.2, "thump", g("thump", -5.0))
S.hit(W(14, "Version") + 0.05, "impact_medium", g("impact_medium", -3.0))
S.hit(W(14, "158,000") + 0.35, "confirm_chime", g("confirm_chime", -6.0))
# the catch
S.hit(W(15, "catch") - 0.02, "heavy_stamp", g("heavy_stamp", -5.0))
S.hit(W(15, "USB") + 0.2, "thunk_stamp", g("thunk_stamp", -3.0))
# the end card
S.hit(W(16, "Subscribe") - 0.08, "whoosh_soft", g("whoosh_soft", -2.0))
S.hit(W(16, "Subscribe") + 0.8, "mouse_click", g("mouse_click", 0.0))
S.hit(W(16, "Subscribe") + 1.36, "confirm_chime", g("confirm_chime", -2.0), rate=1.12)
