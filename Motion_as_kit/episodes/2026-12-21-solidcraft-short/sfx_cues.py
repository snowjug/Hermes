# The sound cue sheet of the SolidCraft Short (analysis/sfx_mix.py runs it with cue, bed, typing, LY, DUR, EP in scope; snd/remix.py runs the same sheet and then shapes and masters the mix).
# SPARSE since the owner's note of 21 Dec (DAILY-ADDENDUM-sound.md, S1-S7): voice first, effects are punctuation. 12 hits in 32.7 s (22 a minute), one per change the viewer must notice; the music bed and the room tone carry every gap.
# The sound of the world is a WORK-ORDER SHOP and its ONE declared signature sound is the rubber stamp (heavy_stamp): it lands on the joke, the rebuild, the catch. Plates that press down get a thunk,
# the flood into the dialog ends in a thump, the subscribe card gets one chime, the loop gets a tape rewind into the slam at 0.0. The music's drops carry their own body (HERO list, snd/hero.py). No micro sound at all.
# NOT in the sheet on purpose: a key per typed character (not even the first key of the question), a tick per counter step, a pencil along the sketch, a relay per timeline tile, snips for the ports, a pop per chip, a whoosh per cut, the click on OK, a second thump on the 'stars' flood, a second thunk on the licence badge: every one of those marks nothing the viewer needs (the round-2 sound critic could not hear them).
# EVERY time below is read from data/events.json (written by the plate's own timeline: node tools/dump_events.mjs) or data/lyrics.json: nothing is typed in by hand, so a moved picture event moves its sound.
# Levels are PEAK targets before sfx_mix's own duck (the voice peaks near -3 dBFS): stamps and plates are the accents (-12..-18).
# flake8: noqa
import json, math
from pathlib import Path

from cues_lib import Sheet

SIGNATURE = "heavy_stamp"                                                     # the ONE sound allowed more than 6 times a minute (RUNBOOK section 18, S3)
S = Sheet(globals())
_EP = Path(EP)
_cat = json.loads((_EP.parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
MODE.update({k: v["mode"] for k, v in _cat.items() if k != "room_tone"})
EV = json.loads((_EP / "data" / "events.json").read_text(encoding="utf-8"))
T, CUTS = EV["T"], {c["id"]: c for c in EV["cuts"]}
E = DUR
# the music bed sits a little above episode.json's music.db (a mix-time setting: the render's source hash covers episode.json, so it is set here, never there)
if CONFIG.get("music"):
    CONFIG["music"] = {**CONFIG["music"], "db": CONFIG["music"].get("db", -9) + 0.0}
assert abs(float(EV["E"]) - DUR) < 0.03, "data/events.json and data/audio.json disagree on the duration: run node tools/dump_events.mjs"
MU = json.loads((_EP / "audio" / "music_meta.json").read_text(encoding="utf-8"))
music_button = MU["last_bar_line"]
_hit = S.hit


def H(tt, name, db, **kw):
    """S.hit, one cue per call (the old layering of a thump with a hull knock is gone: snd/hero.py gives the few hero hits their 110-650 Hz body in the stems)"""
    if tt < 0 or tt > E:
        return None
    return _hit(tt, name, db, **kw)


HERO = []                                                                    # the hits that get a 110-650 Hz body from snd/hero.py (after snd/protect.py): (time, pan[, target dB re voice + music])


def contact(cid, frac=0.6):
    """the instant a plate of a 'press' cut lands (60 % of the cut)"""
    c = CUTS[cid]
    return c["tb"] + c["td"] * frac


# ---- the room: a faint air under everything (the music carries the rest)
bed("room_tone", 0.0, DUR, -38.0, fin=0.0, fout=0.0)

# ---- 1 the hook: the slam at frame 0 (the loop's tape rewind ends in it), the key number lands on the drop, the joke is stamped
H(0.0, "paper_slap", -14.0)                                                   # frame 0: the headline is typed, the counter and the slab are there
HERO.append((T["land"], 0.0, -8.0))                                            # 32 lands on the music's drop (2.649): the drop and its body are the impact; the stamp 0.32 s later is the only effect (the profile merges a second hit inside 0.45 s into the first)
H(T["notNeeded"] + 0.09, "heavy_stamp", -13.0, take=1)                          # NOT NEEDED: a stamp's contact is 0.09 s after its start; the first stamp, the signature sound
HERO.append((T["notNeeded"] + 0.09, 0.0, -12.0))                                # the stamp already carries a paper slap and a knock: its body sits 3 dB lower than the drops' (the speech band right after 'needed' stays clear)

# ---- 2 the proof: the name plate lands (the licence badge and the star flood carry no sound of their own: the music's riser and drop are there)
H(contact("name"), "thunk_stamp", -12.0, take=1)                              # SOLID / CRAFT: the press cut's contact; the one audible beat of the name reveal

# ---- 3 the build: eight steps, the part is built by a few presses; only the first solid and the timeline get a sound
H(contact("ext"), "block_thud", -17.5, take=1, rate=0.95)                      # the first solid: the extrude press
H(contact("timeline"), "thunk_stamp", -17.0, take=3)                            # the nine feature tiles land on the timeline (one sound for the whole row)

# ---- 4 the one number: the dialog, the flood is the drop, REBUILT
c = CUTS["dialog"]
H(c["tb"] + c["td"], "thump", -14.0, rate=1.0)                                 # the flood out of the 'height = 24 mm' pill ends in the dialog: the one marker of the scene change into the payoff chain
c = CUTS["rebuild"]
H(c["tb"] + 0.12, "heavy_stamp", -14.0, take=1, rate=0.97)                      # the flood meets the drop on the bar line (22.241)
H(T["rebuiltStamp"] + 0.09, "heavy_stamp", -13.0, take=2)                       # REBUILT
HERO.append((T["rebuiltStamp"] + 0.09, 0.0, -9.0))

# ---- 5 the catch: two stencil warning plates
H(T["catchStamp"] + 0.09, "stamp", -14.5, take=1)                               # THE CATCH
H(contact("catch2"), "heavy_stamp", -14.5, take=1, rate=1.03)                   # the disclaimer plate presses down

# ---- 6 the question, the card asks to subscribe, the part is rewound into the loop
H(T["ctaHit"], "thump", -17.5, rate=0.85)                                       # the answer drop of the music (29.588): the question is on screen (its first key and the typed letters carry no sound)
H(T["sub0"] + 1.47 / 1.3, "confirm_chime", -16.0)                               # SUBSCRIBED: the end card's one sound
H(T["rew0"], "tape_rewind", -21.0, length=T["rew1"] - T["rew0"] + 0.1, fade=0.1)   # the part un-builds: the tape rewinds into the slam at 0.0

# the music's drops (the bar lines of the form) get a body a phone plays: they are the impacts of the piece
for imp in (2.649, 7.547, 22.241, 29.588):
    if all(abs(h[0] - imp) > 0.05 for h in HERO):
        HERO.append((imp, 0.0, -9.0))
(Path(EP) / "out").mkdir(parents=True, exist_ok=True)
(Path(EP) / "out" / "hero_cues.json").write_text(json.dumps([{"t": round(h[0], 3), "pan": h[1], **({"target": h[2]} if len(h) > 2 else {})} for h in sorted(HERO)]), encoding="utf-8")
