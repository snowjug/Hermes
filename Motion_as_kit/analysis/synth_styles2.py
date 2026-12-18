"""synth_styles2: corporate-tech, glass-ambient, chiptune-arcade and paper-folk (generation 3; see synth_styles for how the moods read the form)."""
from __future__ import annotations

import synth_lib as L
import synth_inst as I
from synth_lib import ns, mtof
from synth_moods import mood, mixset, chord_span, chord_button, bed
from synth_compose import Hook, boundaries, fill_plan, fill_toms, fill_snare, fill_hats
from synth_theory import arp_pitches
from synth_styles import play, cut, note_pan


# ------------------------------------------------------------------ 5. corporate tech (G major)
BRIGHT = Hook("bright", dict(A=[(0, 2, -3), (2, 2, 0), (4, 2, 2), (6, 2, 1), (8, 4, 2), (12, 4, 4)],  # D G B A B D over G
                             A2=[(0, 2, -1), (2, 2, 1), (4, 2, 4), (6, 2, 2), (8, 4, 1), (12, 4, -1)],  # F# A D B A F# over D
                             B=[(0, 2, -2), (2, 2, 0), (4, 2, 2), (6, 2, 4), (8, 4, 2), (12, 4, 0)],  # E G B D B G over Em
                             B2=[(0, 2, 0), (2, 2, 3), (4, 2, 0), (6, 2, -2), (8, 4, 0), (12, 4, -2)],  # G C G E G E over C
                             C=[(0, 2, 0), (2, 2, 3), (4, 2, 5), (6, 2, 3), (8, 8, 3)]), octave=5, absolute=True)  # the answer ends on C


def _bell_hook(f, n):
    return L.v_marimba(f, n) / (abs(L.v_marimba(f, n)).max() + 1e-9) * 0.8 + I.v_glass_bell(f, n, 0.9) / (abs(I.v_glass_bell(f, n, 0.9)).max() + 1e-9) * 0.45


@mood("corporate-tech", (104, 128, 118), "G major", blurb="upbeat tech: broken-beat kick, claps and snaps, plucked chord stabs, marimba-and-bell hook, bright and clean",
      style="product / SaaS / startup / dashboard / how-it-works / glass UI / explainer")
def corporate(P):
    rng = P.rng
    P.set_progression([0, 4, 5, 3], ["add9", "triad", "triad", "add9"], bpc=1, octave=3, lo=55, hi=76)
    K, CL, SH, OH, H, SN = L.kick("soft"), L.clap("tight"), L.shaker(), L.hat(True), L.hat(False, 1.2), L.snare("tight")
    fb = fill_plan(P)
    stab = [[0, 6, 10], [0, 3, 6, 10], [2, 6, 10, 14]][int(rng.integers(3))]
    kicks = ("X.....x.X.....x.", "X.....x.X..x....")
    for b in range(P.N):
        kind, i, n, _ = P.info(b)
        lv, c = P.lv(b), P.chord(b)
        t0, ln = chord_span(P, b, 0.4)
        P.put("harmony", I.v_warm_pad(tuple(c["voiced"]), ln, 2600, 0.3, 0.4, P.seed), t0, 0.45)
        if P.on("arp", b) and not P.on("stab", b):  # intro and break: a rolling e-piano arpeggio
            for k, m in enumerate(arp_pitches(c["voiced"], 8, "up", 2)):
                P.put("harmony", L.v_epiano(float(mtof(m + 12)), ns(0.5), 0.9, 0.5), P.ts(b, k * 2), 0.4, pan=-0.3 + 0.1 * k)
        if P.on("stab", b):
            for s in stab:
                for j, m in enumerate(c["voiced"]):
                    P.put("harmony", L.v_pluck(float(mtof(m)), ns(0.28), 4200, 0.13), P.ts(b, s), 0.32, pan=-0.3 + 0.2 * j)
        if P.on("bass", b):
            f = float(mtof(P.bass_root(b, 1)))
            for s, o in ((0, 1), (3, 1), (6, 2), (8, 1), (11, 1), (14, 2)):
                if b in fb and s >= 12:
                    continue
                P.put("bass", I.v_pluckbass(f * o, ns(P.beat * 0.4), 0.2, 2000.0, 180.0), P.ts(b, s), 0.9 if s % 8 == 0 else 0.7)
        if P.on("kick", b):
            P.pattern("drums", K, cut(kicks[i % 2], b, fb), b, 0.9, kick=True)
        if P.on("snare", b):
            P.pattern("drums", CL, cut("....x.......x...", b, fb), b, 0.7, snare=True)
            P.pattern("drums", SN, cut("....o.......o...", b, fb), b, 0.3)
        if P.on("hat", b):
            P.pattern("drums", H, cut("x.o.x.o.x.o.x.o.", b, fb), b, 0.26, pan=0.25)
            P.pattern("drums", OH, cut("......x.......x.", b, fb), b, 0.28, pan=-0.2)
        if P.on("perc", b) and kind in ("drop", "drop2"):
            P.pattern("drums", SH, cut("xoxoxoxoxoxoxoxo", b, fb), b, 0.16, pan=-0.3)
        play(P, b, BRIGHT, _bell_hook, 0.5, dur_scale=1.0, release=0.3, pan=0.1)

    def hit(P_, t, B):  # a rising glock figure on the first beat of every drop
        for k, m in enumerate(P_.chord(B)["voiced"][:3]):
            P_.put("lead", I.v_glock(float(mtof(m + 12)), ns(1.2), 0.9), t + k * P_.beat / 8, 0.45, pan=-0.3 + 0.3 * k)

    boundaries(P, riser=dict(f0=300.0, f1=12000.0, tone=(300.0, 2600.0), curve=2.0, gain=0.5), boom_g=0.7, crash_g=0.4, boom_args=(1.4, 100.0, 40.0), hit=hit,
               fill=lambda P_, bb: P_.roll("drums", CL, bb, 8, 15, 8, 0.3, 0.9),
               button=lambda P_, te: chord_button(P_, te, lambda n_, l_: sum(L.v_pluck(float(mtof(x)), l_, 4200, 0.9) for x in n_), 0.7))
    return mixset(rev=dict(harmony=(1.4, 0.2, 0.01, 7000, "plate"), lead=(1.2, 0.22, 0.01, 8000, "plate"), drums=(0.7, 0.1, 0.005, 7000, "room"), fx=(2.0, 0.22, 0.02, 8000, "hall")),
                  echo=dict(lead=(P.beat * 0.75, 0.3, 0.28, 5000)), pump=(0.35, 0.2), sat=1.3, carve=3.0, hshelf=1.0,
                  lvl=dict(drums=-5, bass=-4, harmony=-5, lead=-5, fx=-8))


# ------------------------------------------------------------------ 6. glass ambient (E lydian)
GLASS = Hook("glass", dict(A=[(0, 4, 4), (4, 4, 3), (8, 8, 2)],  # B A# G# over the root: the lydian fourth over a falling third
                           A2=[(0, 4, 2), (4, 4, 4), (8, 8, 7)], B=[(0, 4, 7), (4, 4, 4), (8, 4, 2), (12, 4, 0)], B2=[(0, 4, 0), (4, 4, 2), (8, 4, 4), (12, 4, 7)],
                           C=[(0, 8, 4), (8, 8, 7)]), octave=5, color={3})


@mood("glass-ambient", (54, 76, 62), "E lydian", blurb="ethereal glass: slow warm pads with a shimmer an octave up, bowl-like bells that spell a falling line, soft sub, a heartbeat of a kick, huge hall",
      style="glass / liquid / ethereal / calm / premium UI / ambient / dreamy")
def glass_ambient(P):
    rng = P.rng
    P.set_progression([0, 1, 4, 0], ["add9", "triad", "sus2", "add9"], bpc=2, octave=3, lo=52, hi=74)
    heart, SH = L.kick("heart"), L.shaker(soft=True)
    fb = fill_plan(P)
    bed(P, "air", 0.6)
    for b in range(P.N):
        kind, i, n, _ = P.info(b)
        lv, c = P.lv(b), P.chord(b)
        if b % P.bpc == 0:
            t0, ln = chord_span(P, b, 1.4)
            notes = tuple(c["voiced"])
            P.put("harmony", I.v_warm_pad(notes, ln, 1200 + 1500 * lv, 1.2, 1.4, P.seed, 0.45), t0, 0.55)
            P.put("harmony", I.v_warm_pad(tuple(m + 12 for m in notes[:3]), ln, 3500, 1.6, 1.4, P.seed + 3, 0.3), t0, 0.2)  # the shimmer
            if P.on("bass", b):
                P.put("bass", L.v_sub(float(mtof(P.bass_root(b, 2))), ns(P.bpc * P.bar + 0.4), 1.0, 6.0), P.tb(b), 0.7)
        if P.on("arp", b):  # glass bells on the chord tones, sparse
            pit = arp_pitches([m + 12 for m in c["voiced"]], 16, "up", 2)
            for k in ((0, 4, 8, 12) if lv < 0.7 else (0, 2, 4, 6, 8, 10, 12, 14)):
                if (b + k) % 3 == 0 and lv < 0.7:
                    continue
                P.put("harmony", I.v_glass_bell(float(mtof(pit[k] + 12)), ns(1.8), 1.6), P.ts(b, k), 0.22 * (1 if k % 4 == 0 else 0.7), pan=-0.5 + 0.1 * k)
        if P.on("kick", b):
            P.pattern("drums", heart, cut("X.......g......." if i % 2 == 0 else "X.......g.....g.", b, fb), b, 0.5, kick=True)
        if P.on("perc", b) and kind in ("drop", "drop2"):
            P.pattern("drums", SH, "x.o.x.o.x.o.x.o.", b, 0.2, pan=0.3)
        play(P, b, GLASS, lambda f, n_: I.v_glass_bell(f, n_, 2.4), 0.5, dur_scale=1.3, release=1.2, pan=note_pan(b, 0.25))

    def hit(P_, t, B):  # a cluster of high bells, spread over a quaver
        for k, m in enumerate(P_.chord(B)["voiced"][:4]):
            P_.put("lead", I.v_glass_bell(float(mtof(m + 24)), ns(3.0), 2.4), t + k * 0.04, 0.35, pan=-0.4 + 0.27 * k)

    def fill(P_, bb):  # a quick run of bells up the scale in the last half bar
        for k in range(8):
            P_.put("lead", I.v_glass_bell(float(mtof(P_.scale_pitch(bb, k, 5))), ns(1.2), 1.0), P_.ts(bb, 8 + k), 0.14 + 0.02 * k, pan=-0.5 + 0.14 * k)

    boundaries(P, riser=dict(f0=500.0, f1=9000.0, tone=(400.0, 2400.0), curve=2.0, q=1.0, gain=0.36), boom_g=0.4, crash_g=0.12, rev_g=0.5, boom_args=(2.2, 60.0, 30.0),
               hit=hit, fill=fill, button=lambda P_, te: chord_button(P_, te, lambda n_, l_: I.v_warm_pad(tuple(n_), l_, 2200, 0.15, 1.8, 5, 0.2), 0.8, length=3.0))
    return mixset(rev=dict(harmony=(6.0, 0.38, 0.04, 4500, "hall"), lead=(4.5, 0.4, 0.03, 6000, "hall"), drums=(2.0, 0.2, 0.01, 4000, "plate"), fx=(4.0, 0.25, 0.02, 6000, "hall")),
                  echo=dict(lead=(P.beat * 0.75, 0.5, 0.4, 4000)), pump=(0.15, 0.4), sat=1.1, carve=2.0, hshelf=1.5, width=1.15,
                  lvl=dict(drums=-10, bass=-6, harmony=-3, lead=-6, fx=-7), arc=dict(floor_db=-6.0), chorus=dict(harmony=(6.0, 0.25, 0.3)), lp=15000)


# ------------------------------------------------------------------ 7. chiptune arcade (C major)
ARCADE = Hook("arcade", dict(A=[(0, 4, 4), (4, 2, 4), (6, 2, 5), (8, 4, 4), (12, 4, 2)],  # G G A G E over C
                             A2=[(0, 4, 6), (4, 2, 6), (6, 2, 7), (8, 4, 6), (12, 4, 4)],  # B B C B G over G
                             B=[(0, 4, 5), (4, 2, 5), (6, 2, 6), (8, 4, 7), (12, 4, 9)],  # A A B C E over Am
                             B2=[(0, 4, 5), (4, 2, 5), (6, 2, 4), (8, 4, 3), (12, 4, 5)],  # A A G F A over F
                             C=[(0, 4, 6), (4, 2, 5), (6, 2, 6), (8, 4, 8), (12, 4, 6)]), octave=5, absolute=True, second=("A", "A2", "B2", "C"))


def _chip_hat():
    import numpy as np
    n = ns(0.05)
    r = np.random.default_rng(5)
    return L.bitcrush(np.sign(r.standard_normal(n)) * np.exp(-L.tt(n) / 0.012), 4)


@mood("chiptune-arcade", (126, 168, 148), "C major", blurb="8-bit arcade: pulse arpeggios, triangle bass, noise drums, a heroic quantised lead, power-up flourishes, dry and bright",
      style="voxel / arcade / game / pixel / retro-gaming / level-up")
def chiptune(P):
    rng = P.rng
    P.set_progression([0, 4, 5, 3, 0, 4, 3, 4], "triad", bpc=1, octave=4, lo=60, hi=79)
    K, S, H = L.kick("chip"), L.snare("chip"), _chip_hat()
    CR = L.bitcrush(L.crash(7, 0.8), 4)
    fb = fill_plan(P)
    arp = "updown" if rng.uniform() < 0.6 else "broken"
    for b in range(P.N):
        kind, i, n, _ = P.info(b)
        lv, c = P.lv(b), P.chord(b)
        if P.on("arp", b, 0.1) and (kind != "breakdown" or i % 2):
            for k, m in enumerate(arp_pitches(c["voiced"], 16, arp if lv > 0.4 else "up", 2)):
                if lv < 0.4 and k % 2:
                    continue
                P.put("harmony", L.v_chip(float(mtof(m)), ns(0.12), 0.125, 0, 0.09), P.ts(b, k), 0.45 * (1 if k % 4 == 0 else 0.75), pan=-0.35 if k % 2 else 0.35)
        if P.on("bass", b):
            f = float(mtof(P.bass_root(b, 2)))
            for s in range(0, 16, 2):
                if b in fb and s >= 12:
                    continue
                P.put("bass", L.v_tri(f * (2 if s in (6, 14) else (1.5 if s == 10 else 1)), ns(P.beat * 0.42), 0.4), P.ts(b, s), 0.85 if s % 4 == 0 else 0.65)
        if P.on("kick", b):
            P.pattern("drums", K, cut("X...X...X.x.X..." if i % 2 else "X...X...X...X.x.", b, fb), b, 0.9, kick=True)
        if P.on("snare", b):
            P.pattern("drums", S, cut("....X.......X...", b, fb), b, 0.7, snare=True)
        if P.on("hat", b):
            P.pattern("drums", H, cut("x.x.x.x.x.x.x.x.", b, fb), b, 0.35)
        if kind in ("drop", "drop2") and i % 4 == 0:
            P.hit("drums", CR, P.tb(b), 0.3, pan=0.2)
        play(P, b, ARCADE, lambda f, n_: I.v_square_lead(f, n_, 0.25, 1.0, 0.5, 6), 0.55, release=0.06, pan=0.1)

    def hit(P_, t, B):  # a power chord: root, fifth, octave
        c = P_.chord(B)["voiced"]
        for m in (c[0], c[0] + 7, c[0] + 12):
            P_.put("harmony", L.v_chip(float(mtof(m)), ns(0.5), 0.5, 0, 0.3), t, 0.4)

    def fill(P_, bb):  # a fast arpeggio run up the chord, then a snare roll
        c = P_.chord(bb)["voiced"]
        for k, m in enumerate(arp_pitches(c, 8, "up", 2)):
            P_.put("harmony", L.v_chip(float(mtof(m + 12)), ns(0.07), 0.25, 0, 0.06), P_.ts(bb, k), 0.5)
        P_.roll("drums", S, bb, 8, 15, 8, 0.3, 1.0)

    boundaries(P, riser=dict(f0=1500.0, f1=10000.0, tone=(220.0, 3500.0), curve=2.0, q=1.2, gain=0.5), boom_g=0.45, crash_g=0.3, boom_args=(0.9, 160.0, 60.0), hit=hit, fill=fill,
               button=lambda P_, te: [P_.put("harmony", L.v_chip(float(mtof(m)), ns(1.4), 0.25, 0, 0.5), te, 0.5) for m in P_.chord(P_.N - 1)["voiced"]])
    return mixset(rev=dict(harmony=(0.5, 0.08, 0.004, 9000, "room"), lead=(0.6, 0.1, 0.004, 9000, "room")),
                  echo=dict(lead=(P.beat * 0.75, 0.4, 0.4, 7000), harmony=(P.beat * 0.75, 0.3, 0.2, 7000)), pump=(0.25, 0.12), sat=1.1, carve=2.0,
                  lvl=dict(drums=-6, bass=-4, harmony=-6, lead=-5, fx=-9), sweep=None)


# ------------------------------------------------------------------ 8. paper folk (D major)
FOLK = Hook("folk", dict(A=[(0, 4, 2), (4, 2, 1), (6, 2, 0), (8, 4, 2), (12, 4, 4)],  # F# E D F# A over D
                         A2=[(0, 4, 4), (4, 2, 3), (6, 2, 2), (8, 4, 1), (12, 4, -1)],  # A G F# E C# over A
                         B=[(0, 4, 2), (4, 2, 2), (6, 2, 0), (8, 4, -2), (12, 4, 0)],  # F# F# D B D over Bm
                         B2=[(0, 4, 3), (4, 2, 2), (6, 2, 1), (8, 4, 0), (12, 4, -2)],  # G F# E D B over G
                         C=[(0, 4, 4), (4, 2, 3), (6, 2, 2), (8, 8, 1)]), octave=5, absolute=True, second=("A", "A2", "B2", "C"))  # the answer settles on E over A


@mood("paper-folk", (88, 116, 100), "D major", swing=(0.12, "16"), blurb="acoustic folk-pop: fingerpicked then strummed strings, a breathy flute tune, upright bass, brushes, hand claps and wood blocks",
      style="paper / craft / hand-made / folk / storybook / acoustic")
def paper_folk(P):
    rng = P.rng
    P.set_progression([0, 4, 5, 3, 0, 4, 3, 4], "triad", bpc=1, octave=3, lo=50, hi=70)
    K, BR, SH, WD, CL = L.kick("soft"), L.snare("brush"), L.shaker(soft=True), L.wood(900, 0.03), L.clap("soft")
    fb = fill_plan(P)
    strum = (0, 4, 6, 10, 12, 14)
    bed(P, "air", 0.25)
    for b in range(P.N):
        kind, i, n, _ = P.info(b)
        lv, c = P.lv(b), P.chord(b)
        notes = c["voiced"]
        if P.on("stab", b):  # strummed: down and up strokes, a few milliseconds between the strings
            for s in strum:
                up = s in (6, 10, 14)
                order = list(reversed(range(len(notes)))) if up else list(range(len(notes)))
                for k, j in enumerate(order):
                    P.put("harmony", I.v_guitar(float(mtof(notes[j])), ns(0.9 if not up else 0.45), 0.6, j), P.ts(b, s) + 0.011 * k, (0.34 if not up else 0.22) * (1.0 if s == 0 else 0.85), pan=-0.3 + 0.2 * j)
        elif P.on("arp", b):  # fingerpicked: thumb on the bass strings, fingers on the others
            seq = [0, 2, 1, 2, 0, 2, 1, 2] if i % 2 == 0 else [0, 2, 1, 3 % len(notes), 0, 2, 1, 2]
            for k, j in enumerate(seq):
                P.put("harmony", I.v_guitar(float(mtof(notes[j % len(notes)] + (0 if j == 0 else 12))), ns(1.2), 0.5, j), P.ts(b, k * 2), 0.4 if k % 4 == 0 else 0.3, pan=-0.3 + 0.2 * (j % 4))
        if P.on("bass", b):
            f = float(mtof(P.bass_root(b, 2)))
            P.put("bass", L.v_upright(f, ns(P.beat * 1.8)), P.ts(b, 0), 0.9)
            if not (b in fb):
                P.put("bass", L.v_upright(f * 1.5, ns(P.beat * 1.6)), P.ts(b, 8), 0.7)
            if kind in ("drop", "drop2") and i % 2 == 1 and b not in fb:
                P.put("bass", L.v_upright(f * 2, ns(P.beat * 0.5)), P.ts(b, 14), 0.5)
        if P.on("kick", b):
            P.pattern("drums", K, cut("X.......X.....x." if i % 2 else "X.......X.......", b, fb), b, 0.75, kick=True)
        if P.on("snare", b):
            P.pattern("drums", BR, cut("....x.......x...", b, fb), b, 0.75, snare=True)
        if P.on("hat", b):
            P.pattern("drums", SH, cut("x.o.x.o.x.o.x.o.", b, fb), b, 0.3, pan=-0.3)
        if P.on("perc", b):
            P.pattern("drums", WD, cut("...x......x.....", b, fb), b, 0.3, pan=0.4)
            if kind == "drop2":
                P.pattern("drums", CL, cut("....x.......x...", b, fb), b, 0.4, pan=0.2)
        play(P, b, FOLK, lambda f, n_: I.v_flute(f, n_, 0.12), 0.55, release=0.2, pan=0.1)

    def hit(P_, t, B):  # a full open strum and a shake
        for k, m in enumerate(P_.chord(B)["voiced"]):
            P_.put("harmony", I.v_guitar(float(mtof(m)), ns(1.6), 0.7, k), t + 0.012 * k, 0.4, pan=-0.3 + 0.2 * k)
        P_.hit("drums", SH, t, 0.5)

    def fill(P_, bb):
        P_.roll("drums", BR, bb, 8, 15, 8, 0.3, 0.9)
        P_.hit("drums", WD, P_.ts(bb, 15), 0.4)

    boundaries(P, riser=dict(f0=400.0, f1=9000.0, tone=None, curve=2.2, q=1.0, gain=0.3), boom_g=0.35, crash_g=0.18, rev_g=0.3, boom_args=(1.2, 90.0, 45.0), hit=hit, fill=fill,
               button=lambda P_, te: chord_button(P_, te, lambda n_, l_: sum(I.v_guitar(float(mtof(x)), l_, 0.7, j) for j, x in enumerate(n_)), 0.8, length=2.4))
    return mixset(rev=dict(harmony=(1.0, 0.18, 0.008, 6500, "room"), lead=(1.6, 0.26, 0.012, 7000, "plate"), drums=(0.6, 0.1, 0.004, 6000, "room"), fx=(1.6, 0.2, 0.01, 6000, "plate")),
                  echo=dict(lead=(P.beat * 0.75, 0.28, 0.2, 4000)), pump=(0.1, 0.2), sat=1.2, carve=2.0, lp=13000,
                  lvl=dict(drums=-7, bass=-5, harmony=-4, lead=-5, fx=-9))
