# The sound cue sheet of the SolidCraft video, run by episodes/2026-12-21-solidcraft/sc_mix.py (a copy of analysis/sfx_mix.py with a phrase-gate duck, un-ducked HERO hits and a look-ahead limiter; cue, bed, typing, LY, DUR, EP in scope).
# SPARSE since the owner's note of 21 Dec (DAILY-ADDENDUM-sound.md, S1-S7): voice first, effects are punctuation. About 35 hits in 88 s (24 a minute) instead of 280 cues: one hit for every change the viewer must notice
# (the number lands, the title drops, the history is empty, the shell is done, 'Change one', the drop after the replay, the end title, the catch tags, the sign-off), a transition at the big scene changes, one texture for the replay and one for the print.
# NOT in the sheet on purpose: a tick per ripple tile, a ratchet and a snip per caption tape, a pop per chip, a pencil per stroke, a thud per build step, layer ticks for the print.
# The six hero impacts (7.5 / 21.9 / 29.1 / 41.1 / 50.7 / 79.5) fire 20 ms BEFORE the bar line so the ear hears hit-then-word. Every other time comes from data/events.json (tools/dump_events.mjs, the same sc_tl.ts the plate uses), so a picture event and its sound cannot drift apart.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
SIGNATURE = "heavy_stamp"                                                         # the ONE sound allowed more than 6 times a minute (RUNBOOK section 18, S3): the stamp of the catch tags and the sign-off
EPD = Path(EP)
E = json.loads((EPD / "data" / "events.json").read_text(encoding="utf-8"))
_cat = json.loads((EPD.parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
g = lambda n, d=0.0: _cat[n]["gain_db"] + d + 3.0       # the effects layer sits 3 dB above the catalogue level (R1 sound critic); the few cues left are the accents, the micro sounds below take -5 dB more
_hit = S.hit
HERO_TRIM = -8.0                                         # S5 (RUNBOOK section 18): the effects sit >= 6 dB under the voice at the 10th percentile, so the hero hits (un-ducked) come down by 8 dB instead of trimming the whole effects layer


def H(tt, name, db, **kw):
    """S.hit; a hero cue (hero=True, not ducked under the voice) is trimmed by HERO_TRIM"""
    return _hit(tt, name, db + (HERO_TRIM if kw.get("hero") else 0.0), **kw)
HK = dict(hero=True) if "HERO_OK" in globals() else {}  # hero cues are not ducked under the voice (sc_mix.py)
SW = E["SW"]

# ---- under everything: the bench's air; it falls away with the last card
bed("room_tone", 0.0, DUR, g("room_tone", 4.0), fin=0.5, fout=1.8)

# ---- 0 hook: the number 24 punches on 'number', the counter lands on 32, the walls rise into 'rebuilds'
H(E["number"], "thunk_stamp", g("thunk_stamp", -2), take=1)                    # the hook hit: 'number', the 24 punches (+4 dB: it was masked under the music)
H(E["n32"] + 0.72, "thunk_stamp", g("thunk_stamp", -6), take=2, rate=1.1)      # the counter lands on 32
H(E["rebuilds"], "impact_medium", g("impact_medium", -1), length=0.7, fade=0.3, **HK)   # 'rebuilds': the walls have risen, the nine tiles light (the music's own riser carries the build)

# ---- 1 the title lands on the drop (7.5); the chip row; the honest-catch tease
H(7.48, "impact_large", g("impact_large", -1), length=1.0, fade=0.45, **HK)        # HERO: 20 ms ahead of the bar line, un-ducked; the tail is cut at 1 s so that it does not ring under the next words

# ---- 2 the repo card, the star roll
H(E["repo0"], "ui_swipe", g("ui_swipe", -3), pan=-0.1)                          # the recreated repo card slides in (a transition)

# ---- 3 the history rewinds to an empty design, the demo builds the case
H(E["rew0"], "tape_rewind", g("tape_rewind", -4), length=E["rew1"] - E["rew0"] - 0.05, fade=0.15)
H(E["rew1"] - 0.02, "impact_medium", g("impact_medium", -1), take=2, rate=0.94, length=0.7, fade=0.3, **HK)   # HERO 21.9: the history is empty (the sub drop had no energy above 100 Hz: an audible impact instead)
H(SW[1][0], "block_thud", g("block_thud", -4), take=1)                          # step 2: extrude, the first solid
H(29.08, "impact_medium", g("impact_medium", 1), rate=0.94, length=0.7, fade=0.3, **HK)      # HERO 29.1: the shell is done, 'Add a standoff' follows

# ---- 4 the trick: the strip and the Parameters card, 'Change one', the typed value, the REPLAY
H(E["strip0"], "whoosh_soft", g("whoosh_soft", 2))                               # the timeline strip grows (+8 dB: it was masked)
H(E["card0"] + 0.05, "ui_swipe", g("ui_swipe", 5), pan=0.3)                      # the Parameters card slides in, top right (a transition; +8 dB: it was masked)
H(41.08, "impact_medium", g("impact_medium", 3), rate=1.06, length=0.7, fade=0.3, **HK)   # HERO 41.1: 'Change one,' (the picture punches + flashes; trimmed -6 dB instead of -8)
H(E["rep0"], "whoosh_reverse", g("whoosh_reverse", -6), mode="end")                # the history jumps back: the whole 0.9 s swell ends on 43.85 (the old length=0.3 kept its silent first third)
H(E["first"] - 0.05, "data_stream", g("data_stream", -4), pan=0.3)               # the replay runs, the nine tiles light in turn: one texture for all of it
H(E["rep1"], "success_ding", g("success_ding", -5))                              # the replay is done: the case is 32 mm
# thicker walls: the build to the drop
H(50.68, "impact_medium", g("impact_medium", 0), rate=0.97, length=0.7, fade=0.3, **HK)      # HERO 50.7: the drop; the wall ripple has just finished (the picture punches here too; the music's own riser carries the build)
H(E["cardOut"], "whoosh_soft", g("whoosh_soft", -9), pan=0.3)                    # the card leaves, the gears arrive

# ---- 5 breadth: gears (assemble), a bracket (unfold), the case (print, export)
H(E["g0"] + 1.05, "block_thud", g("block_thud", -3), take=1, rate=1.1)           # the first gear lands
H(E["b0"] - 0.03, "whoosh_fast", g("whoosh_fast", -10), rate=1.0)                # the bracket arrives
H(E["p0"] - 0.03, "whoosh_fast", g("whoosh_fast", -10), rate=0.95)               # the print starts
bed("projector_run", E["p0"] + 0.2, E["p1"] + 0.2, g("projector_run", 0), fin=0.4, fout=0.7)   # the printer's fan: one texture for the whole print (sub-audible: world sound)

# ---- 6 the catch: the title label slams in on 'The catch:' (65.1), then three tape tags, each stamped; the room goes quiet
H(65.06, "thunk_stamp", g("thunk_stamp", -7), take=3, pan=-0.2)                      # the 'THE CATCH' title tape slams in (the one marker of the beat's first 1.7 s; the old sub drop was inaudible): 40 ms before 'The' so that its attack is not hidden under the word
for tt in (E["tag1"], E["tag2"], E["tag3"]):
    H(tt + 0.12, "heavy_stamp", g("heavy_stamp", -7), take=1, pan=-0.3)             # the tag slams in over 0.25 s (overshoot peak at +0.15) and flashes at +0.12: the stamp lands on the label's impact, not 0.45 s after it

# ---- 7 payoff: the lockup on the last drop, the subscribe card, the sign-off
H(79.48, "impact_large", g("impact_large", 2), length=1.0, fade=0.45, **HK)        # HERO 79.5: 20 ms before 'Free,'; the tail is cut at 1 s (trimmed -6 dB instead of -8)
H(E["sub"] + 1.47, "confirm_chime", -21.0, pan=-0.3)                             # SUBSCRIBED: the end card's one sound (3 dB softer: it rang through 'every')
H(E["day"] + 0.05, "heavy_stamp", g("heavy_stamp", 2), take=1, pan=-0.3, length=0.6, fade=0.25, **HK)  # the sign-off: the full stop of the video (+6 dB: no voice after it)
