# TECHO5 video: a living room at night. Effects are punctuation only (RUNBOOK section 18): a transition per scene change, one hit per reveal,
# one riser into the flip, and ONE signature sound, the warm glass chime, only where the screen is the user's again. Anchors = scenes/main.ts.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items()})
# all hits +6 dB so phone speakers hear them (the room bed and the data texture stay); KEY lifts the beats the picture hangs on
g = lambda n, d=0.0: _cat[n]["gain_db"] + d + (0.0 if n in ("room_tone", "data_stream") else 6.0)
KEY = 4.0
SIGNATURE = "glass_chime_mid"


def W(line, word, nth=0):
    ws = [w for w in LY[line]["words"] if "".join(ch for ch in w["w"].lower() if ch.isalnum()) == "".join(ch for ch in word.lower() if ch.isalnum())]
    return ws[nth]["start"]


bed("room_tone", 0.0, DUR, g("room_tone", -2.0))

# hook and the sponsored screen; a soft glint of the signature chime on the flash-forward to the free screen
# (the chimes are tuned into the music's Eb major: Eb6 1.06, G6 1.335, Bb6 1.585)
S.hit(0.03, "thunk_stamp", g("thunk_stamp", -2.0))
S.hit(W(0, "ads.") - 0.02, "stamp", g("stamp", -2.0 + KEY))
S.hit(W(0, "ads.") + 0.44, "glass_chime_mid", g("glass_chime_mid", -5.0), rate=1.06, take=1)
S.hit(W(1, "Movies") - 0.07, "whoosh_soft", g("whoosh_soft", -2.0))       # push into the screen
S.hit(W(1, "shows") - 0.05, "ui_swipe", g("ui_swipe", 2.0))
S.hit(W(2, "Amazon") + 0.1, "paper_slide", g("paper_slide", 0.0))         # the help-page card
S.hit(W(2, "can't") - 0.03, "page_flick", g("page_flick", -1.0))         # the marker over 'You can't turn off'
S.hit(W(2, "remove") + 0.08, "thunk_stamp", g("thunk_stamp", -1.0 + KEY))  # REMOVE IT lands
S.hit(W(2, "system") + 0.12, "whoosh_fast", g("whoosh_fast", -4.0))       # the card is thrown away
S.hit(W(3, "recording"), "data_stream", g("data_stream", -2.0), length=2.2, fade=0.4)

# the flip: the riser ends on 'without' where the music drops (its own impact), then the signature chime as the new screen settles
S.hit(W(4, "without"), "rise_mid", g("rise_mid", 1.0))
S.hit(W(4, "without") + 0.38, "glass_chime_mid", g("glass_chime_mid", -1.0 + KEY), rate=1.06, take=1)

# after: the screen's pages, the wake word, the lamp
S.hit(W(5, "weather") - 0.08, "ui_swipe", g("ui_swipe", 1.0))
S.hit(W(6, "answers") + 0.02, "glass_chime_mid", g("glass_chime_mid", -0.5), rate=1.335, take=1)

# the name, the stars (the card swap happens in place, silently)
S.hit(W(7, "TECHO5") - 0.05, "impact_small", g("impact_small", -2.0))
S.hit(W(7, "stars"), "confirm_chime", g("confirm_chime", -3.0), rate=1.06)

# four steps: one whoosh as the cards arrive
S.hit(W(8, "Four") - 0.15, "whoosh_soft", g("whoosh_soft", -2.0))

# the trick
S.hit(W(9, "ads") - 0.02, "thunk_stamp", g("thunk_stamp", -2.0 + KEY))    # the X over the ad blocker
S.hit(W(9, "replaces") - 0.1, "whoosh_fast", g("whoosh_fast", -4.0), rate=0.9)

# the voice path and the cut to Amazon
S.hit(W(10, "voice") - 0.35, "whoosh_soft", g("whoosh_soft", -3.0))
S.hit(W(10, "Amazon") - 0.04, "block_thud", g("block_thud", -2.0 + KEY))

# alarm, server down, the rollback
S.hit(W(11, "Alarms") - 0.02, "desk_bell", g("desk_bell", -3.0))
S.hit(W(11, "down") - 0.12, "power_down", g("power_down", -3.0), length=0.9, fade=0.3)
S.hit(W(11, "rolls") - 0.04, "ui_error", g("ui_error", 0.0))

# the demos (the sunrise plays in the room on the music)
S.hit(W(12, "plays") - 0.18, "whoosh_soft", g("whoosh_soft", -2.0), rate=1.1)
S.hit(W(12, "cameras") - 0.42, "camera_shutter", g("camera_shutter", -2.0))

# the catch
S.hit(W(13, "catch") - 0.02, "heavy_stamp", g("heavy_stamp", -1.0))
S.hit(W(13, "wipes") - 0.02, "descent_whoosh", g("descent_whoosh", -1.0), length=1.4, fade=0.3)
S.hit(W(13, "brick") - 0.02, "block_thud", g("block_thud", 2.0), rate=0.75)
S.hit(W(13, "warranty") + 0.04, "stamp", g("stamp", 3.0), rate=0.85)       # VOID lands

# models and limits, the tablet, before/after, home
S.hit(W(14, "fits") - 0.12, "whoosh_soft", g("whoosh_soft", -3.0))
S.hit(W(15, "Rather") - 0.1, "whoosh_soft", g("whoosh_soft", -2.0))
S.hit(W(16, "Same") - 0.14, "whoosh_soft", g("whoosh_soft", -2.0), rate=0.95)
S.hit(W(16, "house") - 0.05, "glass_chime_mid", g("glass_chime_mid", 0.0), rate=1.585, take=1)

# the end card
t_sub = W(17, "Subscribe")
S.hit(t_sub + 1.47, "confirm_chime", g("confirm_chime", -4.0), rate=1.06, take=1)
