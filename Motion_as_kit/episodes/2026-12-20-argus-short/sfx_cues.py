# The sound cue sheet of the Argus Short, run by analysis/sfx_mix.py (cue, bed, typing, LY, DUR, EP in scope). Every effect sits on a picture event of
# scenes/main.ts (the same word anchors and offsets as its T[] table): a focus whirr and a glass clink as the field locks, the freeze (tape stop +
# frost crackle), glass shattering when it thaws, a tick as each pen ring closes, the iris and the slides, the logo stamp, the history sweep, one
# tick per recorded column, one pop per metric card, the click on the spike, a riser into the culprit, the lamp going out (power down) and back
# on (power up), the three catch slides, the video card, the subscribe graphic and the focus whirr that closes the loop.
# flake8: noqa
import json
from pathlib import Path
from cues_lib import Sheet

S = Sheet(globals())
_cat = json.loads((Path(EP).parent.parent / "analysis" / "sfx_catalog.json").read_text(encoding="utf-8"))["sounds"]
g = lambda n, d=0.0: _cat[n]["gain_db"] + d
t = S.t
L0, L1, L2, L3, L4, L5 = "Which program", "Task Manager's charts", "Every 5 seconds", "Click the spike", "The catch", "Full video"
ls = lambda q: S.line(q)["start"]
bar_near = lambda x: min(S.downbeats, key=lambda b: abs(b - x))
END = DUR

# ---- the same anchors as scenes/main.ts build()
froze = t(L0, "froze") - 0.03
thaw = t(L0, "Argus") - 0.35
crack = thaw - 0.45
logo0 = t(L0, "Argus") - 0.05
open1 = ls(L1) - 0.55
strip_in = ls(L1) - 0.40
strip_out = ls(L2) - 0.15
tick0 = bar_near(strip_out + 0.30)
cards_out = ls(L3) - 0.80
hist_in = ls(L3) - 0.50
t_click = t(L3, "click") - 0.05
t_sel = t(L3, "spike") + 0.02
cul = t(L3, "theres") - 0.25
drop = bar_near(cul)                 # the music's drop (bar 7): the lamp goes out here
hero_in = drop + 0.85
hero_out = bar_near(t(L4, "catch") - 0.10)          # the break's downbeat: the lamp comes back on
imp2 = bar_near(t(L4, "running") + 0.3)   # the music's drop2 impact (bar 10): the REC light comes on
slides_out = S.beat_near(ls(L5) - 0.70)
fun_in = slides_out + 0.18
sub0 = t(L5, "Subscribe") - 0.80
close2 = END - 1.5

# ---- room: a faint lab hum under everything
bed("room_tone", 0.0, END, g("room_tone", 2))

# ---- the hook: the field is sharp on frame 0 and swims fast; the label drops in, the busy cursor pops up, the focus locks, then "froze"
S.hit(0.0, "focus_whirr", g("focus_whirr", 1))
S.hit(0.10, "ui_pop", g("ui_pop", -2), rate=0.8)     # the busy cursor
S.hit(0.40, "paper_slap", g("paper_slap", -5))      # the blank label drops in (and peels away at the end: the loop)
S.hit(0.60, "lens_clink", g("lens_clink", 0))
S.hit(froze, "tape_stop", g("tape_stop", 1))
S.hit(froze + 0.06, "foil_crinkle", g("foil_crinkle", -3), length=1.0, fade=0.25)
S.hit(froze + 0.02, "hull_knock", g("hull_knock", -3), rate=1.3)
# the pen writes the label (soft scratching under the words)
S.hit(t(L0, "froze") - 0.05, "paper_rustle", g("paper_rustle", -7), length=0.9, fade=0.2, pan=-0.3)
S.hit(t(L0, "yesterday") - 0.05, "paper_rustle", g("paper_rustle", -8), length=0.9, fade=0.2, pan=-0.3, rate=1.1)
# the pen rings the four suspects on the frozen cells; a hairline crack runs in, then the glass shatters on "Argus" and the logo is stamped
for k in range(4):
    t0 = t(L0, "yesterday") + 0.05 + k * 0.2
    S.hit(t0 + 0.02, "paper_rustle", g("paper_rustle", -9), length=0.4, fade=0.1, rate=1.2 + 0.05 * k, pan=0.15 * k - 0.2)
    S.hit(t0 + 0.42, "macro_tick", g("macro_tick", 1), rate=0.9 + 0.1 * k)
S.hit(crack - 0.30, "pressure_creak", g("pressure_creak", -5), length=0.7, fade=0.25)
S.hit(crack, "block_break", g("block_break", -9), rate=1.4)
S.hit(thaw, "glass_cascade", g("glass_cascade", 5))
S.hit(logo0, "thunk_stamp", g("thunk_stamp", 6), length=0.2, fade=0.08)      # short: its tail must not cover "Ar-" at 3.62
S.hit(logo0, "sub_drop", g("sub_drop", -4), length=0.35, fade=0.15)
S.hit(logo0 + 0.02, "ui_pop", g("ui_pop", 0), rate=1.2)

# ---- the iris opens, the slide arrives
S.hit(open1 + 0.37, "whoosh_soft", g("whoosh_soft", 0))
S.hit(strip_in + 0.12, "paper_slide", g("paper_slide", 0), pan=0.2)
S.hit(strip_in + 0.65, "slide_click", g("slide_click", 1))
# Task Manager's 60 seconds: a ring on the speck, then the callout
t60 = t(L1, "60") - 0.30
S.hit(t60 + 0.40, "lens_clink", g("lens_clink", -2), rate=1.25)
S.hit(t60 + 0.20, "paper_rustle", g("paper_rustle", -8), length=0.7, fade=0.2, pan=0.3)
# the second "Argus": a bump and a ring on the logo, then the history line sweeps, the brace and "30 days" are written
S.hit(t(L1, "Argus") - 0.02, "ui_pop", g("ui_pop", 0), rate=1.2)
S.hit(t(L1, "remembers") - 0.05, "scan_sweep", g("scan_sweep", 0), length=1.15, fade=0.3)
S.hit(t(L1, "30") - 0.35 + 0.15, "paper_rustle", g("paper_rustle", -7), length=0.8, fade=0.2, pan=-0.2)
S.hit(t(L1, "30") - 0.35 + 0.55, "ui_pop", g("ui_pop", -2), rate=0.9)

# ---- the slide leaves, the logo scrolls: a column (a sample) on every eighth note, the fifth one on "CPU"
S.hit(strip_out + 0.35, "whoosh_soft", g("whoosh_soft", -2))      # peak: the slide is fastest as it leaves
S.hit(strip_out + 0.20, "ui_swipe", g("ui_swipe", 1))             # peak: the logo flies to the centre
for k in range(5):
    S.hit(tick0 + 0.357 * k, "ticker_tick", g("ticker_tick", 3 - (4 if k == 3 else 0)), rate=1.0 + 0.05 * k)   # k == 3 lands on the word 'it' (critic S19)
S.hit(t(L2, "every") + 0.0, "paper_rustle", g("paper_rustle", -7), length=1.0, fade=0.25, pan=0.2)
# five metric cards, one per word, rising in pitch
for i, w in enumerate(["CPU,", "memory,", "disk,", "network", "GPU."]):
    tw = t(L2, w)
    S.hit(tw - 0.02, "ui_pop", g("ui_pop", 1 - (3 if i == 4 else 0)), rate=0.9 + 0.1 * i, pan=0.0)   # the 'GPU.' pop sits on the end of 'and' (critic S19)
    S.hit(tw + 0.10, "card_flip", g("card_flip", 0), rate=0.95 + 0.07 * i)
S.hit(t(L2, "CPU,") - 0.10, "ui_swipe", g("ui_swipe", 0), rate=1.1)   # peak: the logo flies to the corner
S.hit(t(L2, "GPU.") + 0.62, "success_ding", g("success_ding", -4), rate=1.19)

# ---- the History page: the window rises, the pointer glides, the click on the spike, the spike and "15:05" are ringed
S.hit(hist_in + 0.05, "whoosh_soft", g("whoosh_soft", 0))        # peak: the cards leave and the window rises
S.hit(hist_in + 0.55, "slide_click", g("slide_click", 1))
S.hit(t_click + 0.05, "ui_swipe", g("ui_swipe", 1), rate=0.9)      # peak: the pointer is fastest mid-glide
S.hit(t_sel - 0.04, "mouse_click", g("mouse_click", 2))
S.hit(t_sel + 0.03, "ui_confirm", g("ui_confirm", 0))
S.hit(t_sel + 0.05, "paper_rustle", g("paper_rustle", -7), length=0.5, fade=0.15, pan=0.1)
S.hit(t_sel + 0.12, "paper_rustle", g("paper_rustle", -7), length=0.7, fade=0.2, pan=-0.3, rate=1.1)
S.hit(t_sel + 0.45, "macro_tick", g("macro_tick", 1), rate=1.1)
S.hit(t(L3, "list") - 0.10, "card_flip", g("card_flip", 1), rate=0.9)
for k, (w, d) in enumerate([("busiest", -0.10), ("processes", -0.05), ("at", -0.30)]):
    S.hit(t(L3, w) + d + 0.12, "ui_tick", g("ui_tick", 2), rate=1.0 + 0.12 * k)
# tension under "moment" (the heartbeat of the picture is 0.8 s), then the music's drop: the lamp goes out
S.hit(t(L3, "moment") - 0.10, "heartbeat", g("heartbeat", -3), length=1.5, fade=0.3)
S.hit(drop - 0.02, "power_down", g("power_down", 0))
S.hit(drop, "boom_hit", g("boom_hit", -3), length=0.6, fade=0.25)         # the drop lands in the voice gap (19.60-20.44)
S.hit(drop, "heavy_stamp", g("heavy_stamp", -2), length=0.4, fade=0.15)   # mid-range body for phone speakers: the boom is mostly sub (critic S16)
S.hit(drop, "rise_mid", g("rise_mid", -1))                      # end: builds into the music's drop, then power_down takes over
# the suspect lands: the name types in, the share counts up, the label gets its tick
S.hit(hero_in, "impact_medium", g("impact_medium", 1))
S.hit(hero_in, "sub_drop", g("sub_drop", 0))
S.hit(hero_in + 0.05, "glass_chime_low", g("glass_chime_low", -4))
S.hit(drop + 0.55, "key_burst", g("key_burst", -4), length=0.55, fade=0.15)
S.hit(drop + 0.80, "count_roll", g("count_roll", -2), length=0.6, fade=0.2)
S.hit(t(L3, "suspect") + 0.45, "success_ding", g("success_ding", -6.5), rate=1.07)   # the magnifier handle finishes, after the word; rate 1.07 = A6, in tune with the ping (critic S18)
S.hit(hero_in + 0.35, "ui_ping", g("ui_ping", -5), rate=1.0)

# ---- the lamp comes back for the catch: three slides, three honest warnings
S.hit(hero_out + 0.03, "power_up", g("power_up", 6), mode="peak")     # peak: its crest lands on the lamp-on, it builds through the silent hold before (+6: the lamp-on is a beat, critic S17)
items = [
    (t(L4, "catch") + 0.12, t(L4, "windows") - 0.05, t(L4, "only", 0) + 0.40),
    (t(L4, "aren't") - 0.55, t(L4, "aren't") - 0.05, t(L4, "yet") + 0.15),
    (t(L4, "only", 1) - 0.60, t(L4, "only", 1) - 0.10, t(L4, "running") + 0.0),
]
for i, (tin, p0, p1) in enumerate(items):
    S.hit(tin + 0.06, "paper_slide", g("paper_slide", 0), pan=-0.3 if i % 2 == 0 else 0.3)
    S.hit(tin + 0.50, "paper_slap", g("paper_slap", -3))
    S.hit(tin + 0.52, "slide_click", g("slide_click", -3))
    S.hit(p0, "paper_rustle", g("paper_rustle", -6), length=max(0.5, p1 - p0), fade=0.2, pan=-0.2 + 0.2 * i)
    if i < 2:
        S.hit(p1 + 0.08, "ui_error", g("ui_error", 1), rate=1.0 - 0.05 * i)
# the third catch: the REC light comes on with the music's drop2 ("so leave it on")
S.hit(imp2, "ui_toggle_on", g("ui_toggle_on", 2))
S.hit(imp2 + 0.02, "ui_confirm", g("ui_confirm", -1), rate=0.9)

# ---- the slides leave, the video card arrives (the music is already in its drop2)
S.hit(slides_out + 0.06, "whoosh_soft", g("whoosh_soft", 1), mode="onset", length=0.60, fade=0.25)   # gone before the /f/ of "Full" (30.914; critic S14)
S.hit(fun_in + 0.10, "paper_slide", g("paper_slide", 1), pan=0.3, length=0.40, fade=0.15)
for k in range(3):
    S.hit(fun_in + 0.2 + 0.09 * k, "ui_tick", g("ui_tick", 0), rate=0.9 + 0.12 * k)
S.hit(fun_in + 0.63, "ui_pop", g("ui_pop", 1), rate=0.85)
S.hit(t(L5, "Full") + 0.05, "paper_rustle", g("paper_rustle", -7), length=0.8, fade=0.2)
S.hit(t(L5, "channel") - 0.2, "ui_pop", g("ui_pop", -1), rate=1.05)       # the github pill

# ---- the subscribe graphic (scenes/main.ts: subscribe() from sub0)
for dt, name, db, kw in [(0.10, "whoosh_soft", -21, {}), (0.9, "mouse_click", -21, {}), (0.92, "ui_blip", -23, {}), (1.45, "mouse_click", -21, {}), (1.47, "confirm_chime", -23, dict(length=0.45, fade=0.2))]:
    S.hit(sub0 + dt, name, db, **kw)

# ---- the loop: the iris closes and the field goes soft again, the label peels away
S.hit(close2 + 0.10, "focus_whirr", g("focus_whirr", 0))
S.hit(close2 + 0.95, "lens_clink", g("lens_clink", -3))
S.hit(END - 0.12, "paper_flip", g("paper_flip", -2))              # peak: the label peels away fastest at the very end
