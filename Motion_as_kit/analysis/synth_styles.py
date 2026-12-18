"""synth_styles: the composed moods (generation 3). Each one has a fixed chord progression, a hand-composed hook (the melodic identity of the mood), its own
drum programming with ghost notes and fills, layers that come in and out with the form's intensity (Piece.on), its own hit and fill at every section
boundary, and a mix (plate / hall reverb, kick side-chain, chorus, tape or crush) that suits it. They replace the first-generation arrangements of the
same names in synth_moods.MOODS (the old ones stay available as episode.json "engine": 1).

Here: deep-sea-pulse, mission-control, synthwave, lofi-warm. synth_styles2: corporate-tech, glass-ambient, chiptune-arcade, paper-folk.

How a mood reads the form (see synth_form): P.info(b) -> (kind, bar within the section, bars in it, name); P.lv(b) the intensity 0..1 of the bar;
P.on(layer, b) whether a layer plays (pad arp stab texture kick snare hat perc fill bass lead counter), so the same code gives a sparse intro, a rising
build, a full drop, a thin breakdown and a fading outro for any form the episode asks for.
"""
from __future__ import annotations

import numpy as np

import synth_lib as L
import synth_inst as I
from synth_lib import ns, mtof
from synth_moods import mood, mixset, chord_span, chord_button, bed, euclid
from synth_compose import Hook, play_hook, boundaries, fill_plan, fill_toms, fill_snare, fill_hats
from synth_theory import arp_pitches


# ------------------------------------------------------------------ shared
def hook_plan(P, b: int):
    """How the hook is played in bar b: None (silent) or dict(idx, frag, second, shift, gain, harm). Teased in the intro (the first notes, on the last bar of
    every four), a fragment through the build (silent in its last bar, where the riser speaks), whole in the drops (the answering phrase every second
    phrase, a harmony a third below in a final drop), stripped in a breakdown (two bars of four), once in the outro."""
    kind, i, n, _ = P.info(b)
    if kind in ("drop", "drop2"):
        if not P.on("lead", b):
            return None
        return dict(idx=i, frag=None, second=(i // 4) % 2 == 1, shift=0, gain=1.0 if kind == "drop" else 1.08, harm=-2 if (kind == "drop2" and P.on("counter", b)) else 0)
    if kind == "build":
        if (i == n - 1 and n >= 2) or not P.on("lead", b):
            return None
        return dict(idx=0, frag=3, second=False, shift=0, gain=0.8, harm=0)
    if kind == "breakdown":
        if i % 4 < 2 and P.on("lead", b, 0.3):
            return dict(idx=i, frag=None, second=False, shift=0, gain=0.7, harm=0)
        return None
    if kind == "outro":
        if i == 0 and P.on("lead", b, 0.1):
            return dict(idx=0, frag=None, second=False, shift=0, gain=0.7, harm=0)
        return None
    if i % 4 == 3 and P.on("lead", b, 0.15):
        return dict(idx=0, frag=3, second=False, shift=0, gain=0.55, harm=0)
    return None


def play(P, b: int, hook: Hook, voice, gain: float, **kw) -> bool:
    hp = hook_plan(P, b)
    if hp is None:
        return False
    play_hook(P, b, hook, voice, gain * hp["gain"], hp["idx"], hp["second"], hp["shift"], hp["frag"], harmony_steps=hp["harm"], **kw)
    return True


def cut(pat: str, b: int, fb: set) -> str:
    """The first half of a pattern only, in a bar that holds a drum fill."""
    return pat[:8] + "." * 8 if b in fb else pat


def note_pan(b: int, w: float = 0.3) -> float:
    return w if b % 2 else -w


# ------------------------------------------------------------------ 1. deep-sea pulse (D phrygian)
SONAR = Hook("sonar", dict(A=[(0, 5, 11), (6, 5, 9), (11, 5, 7)], A2=[(0, 5, 11), (6, 5, 9), (11, 5, 8)], B=[(0, 5, 9), (6, 5, 7), (11, 5, 4)],
                           B2=[(0, 5, 11), (6, 5, 9), (11, 5, 11)], C=[(0, 8, 11), (8, 8, 9)]), octave=4, color={8})


def _creak(seed: int, dur: float = 1.8) -> np.ndarray:
    """Hull creaking: a falling saw with a stick-slip amplitude, band-passed."""
    r = np.random.default_rng(seed)
    n = ns(dur)
    t = L.tt(n)
    f = 190 * np.exp(-0.55 * t / dur) * (1 + 0.03 * np.sin(L.TAU * 6.5 * t))
    x = L.saw(f, n) * (0.55 + 0.45 * np.sin(L.TAU * (19 + 8 * r.uniform()) * t + r.uniform(0, 6)))
    return L.bp(x, 260, 1700, 2) * np.sin(np.pi * t / dur) ** 2


@mood("deep-sea-pulse", (64, 84, 72), "D phrygian", blurb="deep-sea thriller: sub drone, heartbeat pulse that pumps the pad, sonar pings that spell a descending hook, hull creaks, vast hall",
      style="deep-sea / sonar / thriller / dark data / underwater")
def deep_sea(P):
    P.set_progression([0, 1, 0, 5], "triad", bpc=2, octave=3, lo=48, hi=67)
    heart, tick = L.kick("heart"), L.rim(3)
    toms = [L.tom(100, 0.3), L.tom(78, 0.35), L.tom(58, 0.42)]
    fb = fill_plan(P)
    bed(P, "water", 0.5)
    for b in range(P.N):
        kind, i, n, _ = P.info(b)
        lv, c = P.lv(b), P.chord(b)
        if b % P.bpc == 0:
            t0, ln = chord_span(P, b, 1.0)
            P.put("harmony", L.v_strings(tuple(c["voiced"]), ln, 1.8, 1.3, 600 + 2100 * lv), t0, 0.7)
            if P.on("bass", b):
                P.put("bass", L.v_sub(float(mtof(P.bass_root(b, 1))), ns(P.bpc * P.bar + 0.3), 1.3, 9.0), P.tb(b), 0.8)
        if kind == "build" and P.on("arp", b):  # a minor second that grows: the shimmer of rising pressure
            hi = (c["voiced"][-1], c["voiced"][-1] + 1)
            P.put("harmony", L.v_pad(hi, ns(P.bar + 0.6), 3, 6, 1800, 0.5, 0.5), P.tb(b), 0.22 * (i + 1) / n)
        if lv >= 0.8 and P.on("bass", b):  # the gated sub pulse
            f2 = float(mtof(P.bass_root(b, 2)))
            for s in range(0, 16, 2):
                P.put("bass", L.v_sub(f2, ns(P.beat * 0.42), 2.0, 0.35), P.ts(b, s), 0.9 if s % 8 == 0 else 0.62)
        if P.on("kick", b):  # lub-dub
            P.pattern("drums", heart, cut("X.x.....X.x....." if i % 2 == 0 else "X.x.....X.....x.", b, fb), b, 0.9, kick=True)
        if P.on("perc", b):
            P.pattern("drums", tick, cut("..g...g...g..o..", b, fb), b, 0.35, pan=0.5)
        if kind == "build" and P.on("perc", b):  # tom pulses thicken through the build
            for s in (4, 8, 12)[: min(3, 1 + i)]:
                P.hit("drums", toms[2], P.ts(b, s), 0.5 + 0.1 * i)
        if kind in ("intro", "breakdown", "drop2", "outro") and b % 2 == 0 and P.on("texture", b):  # a lone ping on a chord tone
            P.put("lead", I.v_ping(float(mtof(P.scale_pitch(b, 4 if (b // 2) % 2 == 0 else 7, 6))), ns(3.2), 1.1), P.tb(b), 0.5, pan=-note_pan(b))
        if kind in ("intro", "breakdown") and b % 4 == 2 and P.on("texture", b):
            P.put("fx", _creak(P.seed + b), P.tb(b, 1.5), 0.3, pan=note_pan(b, 0.5))
        play(P, b, SONAR, lambda f, n_: I.v_ping(f, n_, 0.9), 0.62, release=1.2, pan=note_pan(b))
    boundaries(P, riser=dict(f0=110.0, f1=4800.0, tone=(55.0, 420.0), curve=2.6, q=1.0, gain=0.5), boom_g=1.0, boom_args=(2.6, 72.0, 28.0),
               button=lambda P_, te: chord_button(P_, te, None, 0.7), hit=lambda P_, t, B: P_.hit("drums", toms[2], t, 0.9),
               fill=lambda P_, bb: fill_toms(P_, bb, toms, 0.7, 8))
    return mixset(rev=dict(harmony=(5.5, 0.34, 0.03, 3200, "hall"), lead=(4.2, 0.42, 0.02, 4500, "hall"), drums=(1.6, 0.16, 0.01, 3000, "plate"), fx=(4.0, 0.25, 0.02, 4000, "hall")),
                  echo=dict(lead=(P.beat * 0.75, 0.55, 0.42, 2600)), pump=(0.32, 0.4), sat=1.3, lp=9000, carve=2.0,
                  lvl=dict(drums=-7, bass=-5, harmony=-3, lead=-6, fx=-6), arc=dict(floor_db=-7.0))


# ------------------------------------------------------------------ 2. mission control (C dorian)
TELE = Hook("telemetry", dict(A=[(0, 2, 0), (3, 1, 2), (6, 2, 4), (8, 2, 2), (11, 1, 0), (12, 4, -3)], A2=[(0, 2, 0), (3, 1, 2), (6, 2, 4), (8, 2, 4), (11, 1, 2), (12, 4, 0)],
                         B=[(0, 2, 7), (3, 1, 4), (6, 2, 2), (8, 2, 4), (11, 1, 7), (12, 4, 9)], B2=[(0, 2, 7), (3, 1, 4), (6, 2, 2), (8, 2, 4), (11, 1, 2), (12, 4, 0)]), octave=5)
ACID = [[(0, 0), (2, 0), (3, 1), (5, 0), (6, 2), (8, 0), (10, 0), (11, 1), (13, 0), (14, 3)],  # (step, 0 root / 1 octave / 2 minor seventh / 3 fifth)
        [(0, 0), (1, 0), (3, 0), (4, 1), (6, 0), (8, 0), (9, 0), (11, 2), (12, 1), (14, 0)]]
INTERVAL = (1.0, 2.0, 2 ** (10 / 12), 2 ** (7 / 12))


@mood("mission-control", (118, 134, 124), "C dorian", blurb="mission control: four-on-the-floor, acid 16th bass, dub chord stabs with echo, telemetry blips, radar pings, a staccato riff",
      style="dashboard / data / terminal / station / split-flap / operations / monitoring")
def mission_control(P):
    rng = P.rng
    P.set_progression([0, 3, 0, 6], "7", bpc=2, octave=3, lo=52, hi=70)
    K, CL, S, H, OH = L.kick("click"), L.clap("tight"), L.snare("tight"), L.hat(False, 1.1), L.hat(True)
    RM, SH = L.rim(5), L.shaker(soft=True)
    fb = fill_plan(P)
    acid = ACID[int(rng.integers(len(ACID)))]
    stab_steps = [3, 6, 10] if rng.uniform() < 0.5 else [2, 5, 10]
    blips = ([0, 3, 4, 7, 8, 11, 12, 14] if rng.uniform() < 0.5 else [0, 2, 5, 7, 8, 10, 13, 15])
    for b in range(P.N):
        kind, i, n, _ = P.info(b)
        lv, c = P.lv(b), P.chord(b)
        t0, ln = chord_span(P, b, 0.4)
        if b % P.bpc == 0:
            P.put("harmony", I.v_warm_pad(tuple(c["voiced"][:3]), ln, 650 + 600 * lv, 0.4, 0.6, P.seed), t0, 0.4)
            if P.on("texture", b) and kind != "drop":  # radar ping
                P.put("lead", I.v_ping(float(mtof(P.scale_pitch(b, 4, 6))), ns(2.4), 0.9), P.tb(b, 2), 0.42, pan=note_pan(b, 0.5))
        if P.on("arp", b):  # telemetry: a data stream of blips on the chord tones
            pit = arp_pitches([m + 12 for m in c["voiced"]], 16, "broken", 2)
            for k in blips:
                if kind == "intro" and k % 2:
                    continue
                P.put("harmony", L.v_pluck(float(mtof(pit[k])), ns(0.11), 5200, 0.05, 5, "pulse"), P.ts(b, k), 0.3 * (1 if k % 4 == 0 else 0.7), pan=-0.5 if k % 2 else 0.5)
        if P.on("stab", b):
            for s in stab_steps:
                P.put("harmony", I.v_stab(tuple(c["voiced"]), ns(0.32)), P.ts(b, s), 0.42 if s != stab_steps[0] else 0.5, pan=0.0)
        if P.on("bass", b):
            f = float(mtof(P.bass_root(b, 2)))
            for s, kd in acid:
                if b in fb and s >= 12:
                    continue
                P.put("bass", L.v_sawbass(f * INTERVAL[kd], ns(P.beat * 0.2), 2800 if lv > 0.8 else 1500, 190, 0.09, 1.5, 1.8), P.ts(b, s), 0.9 if s % 4 == 0 else 0.7)
        if P.on("kick", b):
            P.pattern("drums", K, "X...X...X...X.g." if i % 4 == 3 else "X...X...X...X...", b, 0.95, kick=True)
        if P.on("snare", b):
            P.pattern("drums", CL, cut("....x.......x...", b, fb), b, 0.6, snare=True)
            if kind in ("drop", "drop2") and i % 4 == 3:
                P.pattern("drums", RM, cut("...............x", b, fb), b, 0.3, pan=0.3)
        if P.on("hat", b):
            P.pattern("drums", H, cut("o.x.o.x.o.x.o.xo" if i % 2 else "x.o.x.o.x.o.x.o.", b, fb), b, 0.28, pan=0.2)
            P.pattern("drums", OH, cut("..x...x...x...x.", b, fb), b, 0.32, pan=-0.2)
        if P.on("perc", b):
            P.pattern("drums", RM, cut(euclid(5, 16, i % 4), b, fb), b, 0.3, pan=0.4)
            if kind in ("drop", "drop2"):
                P.pattern("drums", SH, "x.x.x.x.x.x.x.x.", b, 0.18, pan=-0.3)
        play(P, b, TELE, lambda f, n_: I.v_lead(f, n_, 0.002, 0.5, 3200, 6, "pulse"), 0.45, dur_scale=0.7, release=0.08)

    def hit(P_, t, B):
        P_.put("harmony", I.v_stab(tuple(P_.chord(B)["voiced"]), ns(0.9), 4500, 600, 0.25), t, 0.7)

    boundaries(P, riser=dict(f0=300.0, f1=11000.0, tone=(260.0, 3200.0), curve=2.0, q=1.2, gain=0.5), boom_g=0.8, boom_args=(1.2, 110.0, 40.0), hit=hit,
               button=lambda P_, te: chord_button(P_, te, lambda n_, l_: I.v_stab(tuple(n_), l_, 3800, 400, 0.6), 0.8, length=2.0),
               fill=lambda P_, bb: (fill_snare(P_, bb, S, 0.3, 1.0, 8, 8), P_.hit("drums", OH, P_.ts(bb, 14), 0.4)))
    return mixset(rev=dict(harmony=(1.6, 0.18, 0.01, 6000, "plate"), lead=(1.2, 0.22, 0.01, 7000, "plate"), drums=(0.5, 0.1, 0.004, 6000, "room"), fx=(2.6, 0.25, 0.02, 7000, "hall")),
                  echo=dict(harmony=(P.beat * 0.75, 0.42, 0.28, 3800), lead=(P.beat * 0.75, 0.35, 0.3, 4200)), pump=(0.5, 0.2), sat=1.7, carve=3.0, lp=10500, hshelf=-1.5,
                  lvl=dict(drums=-3, bass=-2, harmony=-9, lead=-8, fx=-7))


# ------------------------------------------------------------------ 3. synthwave (A minor)
OUTRUN = Hook("outrun", dict(A=[(0, 3, 4), (3, 3, 4), (6, 2, 3), (8, 4, 2), (12, 4, 4)],  # E E D C E over Am
                             A2=[(0, 3, 2), (3, 3, 2), (6, 2, 1), (8, 4, 0), (12, 4, 2)],  # C C B A C over F
                             B=[(0, 3, 4), (3, 3, 6), (6, 2, 7), (8, 8, 6)],  # E G A G over C: the climb
                             B2=[(0, 3, 3), (3, 3, 3), (6, 2, 4), (8, 4, 3), (12, 4, 1)],  # D D E D B over G
                             C=[(0, 3, 3), (3, 3, 3), (6, 2, 4), (8, 4, 3), (12, 4, 6)]), octave=4, absolute=True)  # the answer climbs to G


@mood("synthwave", (100, 122, 108), "A minor", blurb="outrun: four-on-the-floor, gated snare, rolling saw bass, supersaw pads, 16th arpeggios, a singing detuned lead with dotted echo",
      style="synthwave / retro-futurist / neon / cyber / night drive / VHS")
def synthwave(P):
    rng = P.rng
    P.set_progression([0, 5, 2, 6], "triad", bpc=1, octave=3, lo=52, hi=72)
    K, S, CL, H, OH = L.kick("punch"), L.snare("gated"), L.clap(), L.hat(), L.hat(True)
    toms = [L.tom(210, 0.2), L.tom(160, 0.22), L.tom(115, 0.26)]
    fb = fill_plan(P)
    arpname = "trance" if rng.uniform() < 0.6 else "updown"
    for b in range(P.N):
        kind, i, n, _ = P.info(b)
        lv, c = P.lv(b), P.chord(b)
        t0, ln = chord_span(P, b, 0.5)
        P.put("harmony", L.v_pad(tuple(c["voiced"]), ln, 5, 16, 1100 + 1700 * lv, 0.25, 0.5), t0, 0.8)
        if P.on("arp", b) and (kind != "breakdown" or i % 2 == 0):
            pit = arp_pitches([m + 12 for m in c["voiced"]], 16, arpname if lv > 0.6 else "updown")
            for k, m in enumerate(pit):
                if lv < 0.35 and k % 2:
                    continue
                P.put("harmony", L.v_pluck(float(mtof(m)), ns(0.22), 5200, 0.14), P.ts(b, k), 0.42 * (1 if k % 4 == 0 else 0.7), pan=-0.5 if k % 2 else 0.5)
        if P.on("bass", b):
            f = float(mtof(P.bass_root(b, 1)))
            for s in range(0, 16, 2):
                if b in fb and s >= 12:
                    continue
                P.put("bass", L.v_sawbass(f * (2 if s in (6, 14) else 1), ns(P.beat * 0.45), 2600, 170, 0.09, 1.0, 1.8), P.ts(b, s), 0.9 if s % 4 == 0 else 0.7)
        if P.on("kick", b):
            P.pattern("drums", K, cut("X...X...X...X...", b, fb), b, 0.95, kick=True)
        if P.on("hat", b):
            P.pattern("drums", H, cut("o.x.o.x.o.x.o.x.", b, fb), b, 0.3, pan=0.25)
            P.pattern("drums", OH, cut("..............x.", b, fb), b, 0.35, pan=-0.2)
        if P.on("snare", b):
            P.pattern("drums", S, cut("....X.......X...", b, fb), b, 0.8, snare=True)
            P.pattern("drums", CL, cut("....x.......x...", b, fb), b, 0.45, pan=0.1)
        if kind in ("drop", "drop2") and i % 4 == 3 and P.on("fill", b) and b not in fb:  # the usual tom fill at the end of every fourth bar
            for k, tm in enumerate((toms[0], toms[0], toms[1], toms[2])):
                P.hit("drums", tm, P.ts(b, 12 + k), 0.6, pan=-0.3 + 0.2 * k)
        play(P, b, OUTRUN, lambda f, n_: I.v_lead(f, n_, 0.005, 0.14, 4200, 9, "saw"), 0.5, release=0.2)

    def fill(P_, bb):
        if P_.info(bb)[0] == "build":
            P_.roll("drums", S, bb, 0, 15, 12, 0.25, 0.9)
        else:
            fill_toms(P_, bb, toms, 0.7, 10)

    boundaries(P, riser=dict(f0=300.0, f1=11000.0, tone=(180.0, 2400.0), curve=2.0, gain=0.55), boom_args=(1.6, 95.0, 36.0), fill=fill,
               hit=lambda P_, t, B: P_.hit("drums", S, t, 0.85, snare=False), button=lambda P_, te: chord_button(P_, te, None, 0.8))
    return mixset(rev=dict(harmony=(2.8, 0.3, 0.02, 6500, "hall"), lead=(2.2, 0.26, 0.015, 7000, "plate"), drums=(1.1, 0.2, 0.005, 6000, "plate"), fx=(3.0, 0.28, 0.02, 7000, "hall")),
                  echo=dict(lead=(P.beat * 0.75, 0.45, 0.5, 4200), harmony=(P.beat * 0.75, 0.35, 0.22, 4800)), pump=(0.5, 0.2), sat=1.5, carve=3.0,
                  lvl=dict(drums=-4, bass=-3, harmony=-5, lead=-5, fx=-6), lp=12000, lshelf=-1.0, chorus=dict(harmony=(5.0, 0.3, 0.3)))


# ------------------------------------------------------------------ 4. lo-fi warm (F major)
DUSK = Hook("dusk", dict(A=[(2, 4, 5), (6, 2, 4), (8, 6, 3)],  # D C Bb over Gm9
                         A2=[(2, 4, 4), (6, 2, 5), (8, 6, 6)],  # C D E over C9
                         B=[(0, 4, 7), (4, 2, 6), (8, 8, 4)],  # F E C over Fmaj9
                         B2=[(2, 4, 5), (6, 2, 4), (8, 8, 2)],  # D C A over Dm9
                         C=[(2, 4, 5), (6, 2, 6), (8, 8, 7)]), octave=4, absolute=True, tones=(0, 2, 4, 6), color={8})  # the answer rises to F


@mood("lofi-warm", (68, 90, 80), "F major", swing=(0.55, "16"), blurb="warm lo-fi: swung dusty drums, tape-wobbled e-piano 9th chords, soft sub, vibraphone tune, vinyl crackle",
      style="lo-fi / study / cosy / notebook / cafe / macro / lens")
def lofi(P):
    rng = P.rng
    P.set_progression([1, 4, 0, 5], "9", bpc=1, octave=3, lo=53, hi=72)
    K, S, H, SH = L.kick("soft"), L.snare("lofi"), L.hat(False, 1.2), L.shaker(soft=True)
    comp = [[0, 6, 10], [0, 7, 10], [0, 3, 8, 11]][int(rng.integers(3))]
    fb = fill_plan(P)
    bed(P, "vinyl", 0.9)
    for b in range(P.N):
        kind, i, n, _ = P.info(b)
        lv, c = P.lv(b), P.chord(b)
        for k, s in enumerate(comp):
            if lv < 0.3 and k > 0:
                continue
            for j, m in enumerate(c["voiced"]):
                P.put("harmony", L.v_epiano(float(mtof(m)), ns(1.4 if s == 0 else 0.7), 0.55, 0.8), P.ts(b, s) + 0.006 * j, 0.5 * (1 if s == 0 else 0.75), pan=-0.2 + 0.13 * j)
        if P.on("bass", b) or (kind == "intro" and i >= n - 1):
            f = float(mtof(P.bass_root(b, 2)))
            for s, ln_ in ((0, 6), (10, 4)):
                P.put("bass", L.v_sub(f * (1 if s == 0 else 1.5), ns(ln_ * P.beat / 4), 1.2, 0.5), P.ts(b, s), 0.9 * (1 if s == 0 else 0.7))
        if P.on("kick", b) or (kind == "intro" and i >= n - 1):
            P.pattern("drums", K, cut("X.....g...x.g..." if i % 2 == 0 else "X.....g...x...g.", b, fb), b, 0.9, kick=True)
        if P.on("snare", b) or (kind == "intro" and i >= n - 1):
            P.pattern("drums", S, cut("....x.......x...", b, fb), b, 0.7, snare=True)
        if P.on("hat", b) or (kind == "intro" and i >= n - 1):
            P.pattern("drums", H, cut("x.o.x.o.x.o.x.og", b, fb), b, 0.3, pan=0.3)
        if P.on("perc", b) and kind in ("drop", "drop2"):
            P.pattern("drums", SH, "..g...g...g...g.", b, 0.35, pan=-0.3)
        play(P, b, DUSK, lambda f, n_: I.v_vibes(f, n_, 1.1), 0.46, dur_scale=1.2, pan=0.2)

    def fill(P_, bb):
        P_.roll("drums", S, bb, 8, 15, 6, 0.3, 0.8)

    boundaries(P, riser=dict(f0=200.0, f1=6000.0, tone=None, curve=2.4, q=1.1, gain=0.4), boom_g=0.7, crash_g=0.25, boom_args=(1.4, 80.0, 38.0), fill=fill,
               button=lambda P_, te: chord_button(P_, te, lambda n_, l_: sum(L.v_epiano(float(mtof(x)), l_, 0.55, 1.4) for x in n_), 0.6))
    return mixset(rev=dict(harmony=(2.0, 0.26, 0.015, 4500, "plate"), lead=(1.6, 0.3, 0.01, 5000, "plate"), drums=(0.9, 0.1, 0.005, 4000, "room"), fx=(2.0, 0.2, 0.01, 4500, "plate")),
                  echo=dict(lead=(P.beat * 0.75, 0.4, 0.35, 2800)), pump=(0.18, 0.25), sat=1.6, lp=7500, carve=2.0, wobble=(1.4, 0.45, ("harmony", "lead")),
                  lvl=dict(drums=-5, bass=-4, harmony=-4, lead=-7, fx=-9), width=0.8, breath=(0.5, 0.5))


import synth_styles2  # noqa: E402,F401  (corporate-tech, glass-ambient, chiptune-arcade, paper-folk)
