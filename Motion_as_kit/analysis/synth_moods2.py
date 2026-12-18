"""synth_moods2: the second half of the mood palette (swing, documentary, glitch, industrial, paper-folk, glass ambient).
See synth_moods.py for the registry and the shared helpers."""
from __future__ import annotations

from functools import lru_cache

import numpy as np

import synth_lib as L
from synth_lib import ns, mtof
from synth_theory import Motif, arp_pitches
from synth_moods import mood, pick, euclid, levels, chord_span, melody, bed, transitions, chord_button, mixset


def _approach(root_pc_next: int, rng) -> int:
    """Bass approach note a half step above or below the next chord's root (MIDI in C2..B2)."""
    n = 36 + (root_pc_next - 36) % 12
    return n + (1 if rng.uniform() > 0.5 else -1)


# ------------------------------------------------------------------ 7. newspaper swing
@mood("newspaper-swing", (112, 168, 138), "F major", swing=(1.0, "8"), blurb="swing jazz: triplet-feel ride and brushes, walking upright bass, Charleston piano comping, muted-horn melody",
      style="newspaper / editorial / headlines / print / vintage / noir")
def newspaper(P):
    rng = P.rng
    deg, kd = pick(P, [([1, 4, 0, 5], "7"), ([0, 5, 1, 4], "7"), ([0, 3, 1, 4], "7"), ([2, 5, 1, 4], "7")])
    P.set_progression(deg, kd, bpc=1, octave=3, lo=53, hi=74)
    RIDE, HAT, KK, SB, BR = L.ride(3, 0.8), L.hat(False, 0.8), L.kick("soft"), L.snare("brush"), L.snare("brush", 5)
    motif = Motif(rng, "mid", lo=0, hi=9)
    ghosts = ["..g....g..g.....", "...g..g.....g...", "..g.....g....g.."]
    prev = None
    for b in range(P.N):
        kind, i, n, _ = P.info(b)
        c = P.chord(b)
        g = levels(kind, intro=0.6, build=0.85, outro=0.65)
        raw = c["raw"]
        nxt = P.chord(b + 1)["root_pc"]
        # walking bass: root, a chord tone, another chord tone, a chromatic approach to the next root
        bnote = lambda m: 36 + (m - 36) % 12
        walk = [bnote(raw[0]), bnote(raw[int(rng.choice([1, 2]))]), bnote(raw[int(rng.choice([2, 3]))]), _approach(nxt, rng)]
        if kind != "intro" or i > 0:
            for k, m in enumerate(walk):
                P.put("bass", L.v_upright(float(mtof(m)), ns(P.beat * 0.92)), P.tb(b, k), 0.9 * (1 if k % 2 == 0 else 0.8))
        # piano comping on the Charleston rhythm
        for s in ([6] if kind == "intro" else [0, 6]):
            for j, m in enumerate(c["voiced"]):
                P.put("harmony", L.v_epiano(float(mtof(m)), ns(0.5 if s else 0.7), 1.0, 0.4), P.ts(b, s) + 0.004 * j, 0.5 * g, pan=-0.3 + 0.2 * j)
        P.pattern("drums", RIDE, "x...x.o.x...x.o.", b, 0.35 * g, pan=0.3)
        P.pattern("drums", HAT, "....x.......x...", b, 0.35 * g, pan=-0.2)
        if kind in ("drop", "drop2", "outro", "build"):
            P.pattern("drums", KK, "g...g...g...g...", b, 0.5)
            P.pattern("drums", SB, ghosts[(b + i) % 3], b, 0.45, pan=-0.2)
            P.pattern("drums", BR, "....o.......o...", b, 0.5, snare=True)
        if kind == "build" and i == n - 1:
            P.roll("drums", SB, b, 0, 15, 12, 0.3, 1.0)
        if kind in ("drop", "drop2"):
            melody(P, b, motif, lambda f, n_: L.v_brass(f, n_, True), 0.5, 5, i, True, 1.0, pan=0.15, release=0.12)
        if kind == "breakdown" and i % 2 == 0:
            melody(P, b, motif, lambda f, n_: L.v_epiano(f, n_, 0.8, 0.8), 0.4, 5, i, False, 1.0)
    def button(P_, te):
        for m in P_.chord(P_.N - 1)["voiced"]:
            P_.put("lead", L.v_brass(float(mtof(m)), ns(1.2), True, 0.003, 0.02), te, 0.4)
        chord_button(P_, te, lambda n_, l_: sum(L.v_epiano(float(mtof(x)), l_, 1.0, 1.0) for x in n_), 0.5)
    def stab(P_, t):  # a horn stab on the chord of the bar that the drop starts
        for m in P_.chord(int(round((t - P_.d0) / P_.bar)))["voiced"]:
            P_.put("lead", L.v_brass(float(mtof(m)), ns(0.8), True, 0.002, 0.015), t, 0.5)
    transitions(P, riser=dict(f0=2500.0, f1=14000.0, curve=1.8, q=0.8, gain=0.45), boom_g=0.35, crash_g=0.65, boom_args=(1.0, 90.0, 45.0), button=button, drum_hit=stab)
    return mixset(rev=dict(harmony=(1.1, 0.16, 0.008, 6500), lead=(1.0, 0.2, 0.008, 6500), drums=(0.8, 0.12, 0.004, 6500), fx=(1.5, 0.2, 0.01, 7000)),
                  sat=1.4, lp=11000, carve=2.0, lvl=dict(drums=-6, bass=-3, harmony=-5, lead=-7, fx=-9), width=0.9)


# ------------------------------------------------------------------ 8. documentary, orchestral-lite
@mood("documentary-lite", (72, 104, 90), "D major", blurb="orchestral-lite: string pad, solo piano and pizzicato, cello line, timpani and taiko hits, cymbal swells, wide hall",
      style="documentary / history / explainer / trading cards / epic reveal")
def documentary(P):
    rng = P.rng
    deg, kd = pick(P, [([0, 4, 5, 3], "triad"), ([5, 3, 0, 4], "triad"), ([0, 2, 3, 4], "triad"), ([0, 5, 3, 4], "add9")])
    P.set_progression(deg, kd, bpc=1, octave=3, lo=50, hi=72)
    TIM, TAI, SN = L.tom(74, 0.55), L.tom(96, 0.3), L.snare("tight")
    motif = Motif(rng, "sparse", lo=0, hi=9)
    for b in range(P.N):
        kind, i, n, _ = P.info(b)
        c = P.chord(b)
        g = levels(kind, intro=0.6, build=0.85, outro=0.7)
        t0, ln = chord_span(P, b, 0.8)
        cut = 2200 if kind in ("intro", "outro") else (2200 + 2400 * (i + 1) / n if kind == "build" else 4200)
        P.put("harmony", L.v_strings(tuple(c["voiced"]), ln, 0.5, 0.6, cut, 0.004, 3), t0, 0.7 * g * (0.7 if kind == "intro" else 1))
        P.put("bass", L.v_strings((P.bass_root(b, 2),), ns(P.bar + 0.3), 0.15, 0.25, 900, 0.003, 9), P.tb(b), 0.9 * g)
        if kind == "intro":
            for k, m in enumerate(arp_pitches(c["voiced"], 8, "alberti", 2)):
                P.put("lead", L.v_epiano(float(mtof(m + 12)), ns(1.2), 0.35, 1.4), P.ts(b, k * 2), 0.4, pan=-0.25 + 0.07 * k)
        if kind in ("drop", "drop2", "breakdown"):
            for k, m in enumerate(arp_pitches(c["voiced"], 8, "up", 2)):
                if kind == "breakdown" and k % 2:
                    continue
                P.put("harmony", L.v_ks(float(mtof(m + 12)), ns(0.7), 0.995), P.ts(b, k * 2), 0.35 * g, pan=-0.6 + 0.17 * k)
        if kind in ("drop", "drop2"):
            if i % 2 == 0:
                P.hit("drums", TIM, P.tb(b), 0.85)
            P.pattern("drums", TAI, "x.....x.x.......", b, 0.5, pan=-0.2)
            melody(P, b, motif, lambda f, n_: L.v_strings((int(round(69 + 12 * np.log2(f / 440.0))),), n_, 0.06, 0.2, 5000, 0.006), 0.6, 5, i, True, 1.8, release=0.3)
        if kind == "drop2":
            melody(P, b, motif, lambda f, n_: L.v_brass(f / 2, n_, False, 0.004, 0.05), 0.3, 5, i, True, 1.6, pan=0.3, release=0.3)
            P.pattern("drums", L.shaker(2, True), "x.x.x.x.x.x.x.x.", b, 0.25, pan=0.4)
        if kind == "build":
            if i < n - 1:
                P.pattern("drums", SN, "x.xx.xx.x.xx.xx.", b, 0.25 + 0.15 * i)
            else:
                P.roll("drums", SN, b, 0, 15, 16, 0.3, 1.0)
                P.roll("drums", TIM, b, 0, 15, 8, 0.3, 0.9)
    transitions(P, riser=dict(f0=180.0, f1=7500.0, tone=(110.0, 880.0), curve=2.4, q=1.0, gain=0.55), boom_g=0.9, crash_g=0.75, rev_g=0.5, boom_args=(2.2, 80.0, 30.0),
                button=lambda P_, te: [chord_button(P_, te, lambda n_, l_: L.v_strings(tuple(n_), l_, 0.01, 1.2, 4500), 0.8), P_.hit("drums", TIM, te, 0.9)])
    return mixset(rev=dict(harmony=(3.2, 0.4, 0.025, 5500), lead=(2.8, 0.38, 0.02, 6000), bass=(1.5, 0.1, 0.01, 3000), drums=(2.2, 0.28, 0.015, 5000), fx=(3.5, 0.3, 0.02, 6000)),
                  sat=1.1, carve=2.5, glue=(-14, 1.6), lvl=dict(drums=-5, bass=-5, harmony=-3, lead=-7, fx=-7), width=1.15)


# ------------------------------------------------------------------ 9. glitchy IDM
@lru_cache(maxsize=256)
def _fmbass(f, n):
    t = L.tt(n)
    return L.fm(f, 1.0, 3.0 * np.exp(-t / 0.07) + 0.5, n) * np.exp(-t / 0.22) * L.asr(n, 0.002, 0.02)


def _gate_riser(dur: float, seed: int):
    """Noise whose gate speeds up from 4 to 40 Hz while it brightens: the IDM way to build."""
    n = ns(dur)
    u = np.arange(n) / n
    r = np.random.default_rng(seed)
    w = L.sweep(r.standard_normal(n), L.expcurve(n, 400.0, 11000.0), 1.5, "bp", 96)
    ph = np.cumsum(4.0 * (40.0 / 4.0) ** u) / L.SR
    gate = (np.sin(L.TAU * ph) > -0.2).astype(float)
    gate = L.lp(gate, 3000, 1)
    x = L.bitcrush(w * gate * (0.1 + 0.9 * u ** 1.6), 7, 2)
    return L.fade_edges(L.stereo(x / (np.abs(x).max() + 1e-9)), 0.01, 0.002)


@mood("glitch-idm", (96, 150, 134), "E phrygian", blurb="glitchy IDM: euclidean kicks and snares, bit-crushed hats and stutters, FM bass, polymetric glass blips",
      style="glitch / data corruption / debug / terminals / error states")
def glitch(P):
    rng = P.rng
    deg, kd = pick(P, [([0, 1, 0, 6], "triad"), ([0, 3, 1, 0], "sus2"), ([0, 6, 3, 1], "triad")])
    P.set_progression(deg, kd, bpc=1, octave=3, lo=52, hi=72)
    K, S, H, OH, RIM, CL = L.kick("click"), L.snare("lofi"), L.bitcrush(L.hat(False, 1.3), 6, 2), L.hat(True, 1.1), L.rim(2), L.clap("soft")
    kp = [euclid(5, 16, r) for r in (0, 3, 6, 9)]
    sp = [euclid(3, 16, r) for r in (4, 5, 8, 1)]
    ghost_pool = [int(x) for x in rng.integers(0, 16, 24)]
    for b in range(P.N):
        kind, i, n, _ = P.info(b)
        c = P.chord(b)
        g = levels(kind, intro=0.55, build=0.8, outro=0.6)
        # polymeter: a glass blip every 5th sixteenth, running across bar lines
        for s in range(16):
            if (b * 16 + s) % 5 == 0 and (kind != "intro" or i > 0):
                m = P.scale_pitch(b, [0, 2, 4, 7, 9, 4, 2][(b * 16 + s) // 5 % 7], 5)
                P.put("harmony", L.v_bell(float(mtof(m)), ns(0.3), 0.16, 1.41), P.ts(b, s), 0.5 * g, pan=((b * 16 + s) // 5 % 5 - 2) * 0.3)
        if kind in ("build", "drop", "drop2", "outro"):
            f = float(mtof(P.bass_root(b, 1)))
            pat = euclid(7, 16, (b % 4) * 2)
            for s, ch in enumerate(pat):
                if ch == "x":
                    P.put("bass", _fmbass(f * (2 if s % 8 == 6 else 1), ns(P.beat / 4 * 1.6)), P.ts(b, s), 0.8)
        if kind in ("drop", "drop2", "outro") or (kind == "build" and i >= 1):
            P.pattern("drums", K, kp[(b // 2) % 4], b, 0.9, kick=True)
            P.pattern("drums", H, "x.xxx.x.xx.xxxx." if kind != "outro" else "x.x.x.x.x.x.x.x.", b, 0.3, pan=0.35)
        if kind in ("drop", "drop2"):
            P.pattern("drums", S, sp[(b // 2) % 4], b, 0.7, snare=True)
            P.pattern("drums", RIM, "".join("g" if (s + b * 3) % 16 in ghost_pool[:6] else "." for s in range(16)), b, 0.4, pan=-0.4)
            if i % 4 == 3:  # stutter fill: the snare repeated on 32nds with falling level
                for k in range(8):
                    P.hit("drums", S, P.tb(b, 3.0 + k * 0.125), 0.7 * (1 - k * 0.09), pan=0.2)
            if i % 4 == 1:
                P.pattern("drums", OH, "......x.......x.", b, 0.25, pan=-0.3)
        if kind == "drop2":
            P.pattern("drums", CL, "....x..x..x.....", b, 0.4)
        if kind == "intro" and i >= 1:
            P.pattern("drums", H, "g.g.g.g.g.g.g.g.", b, 0.3)
        if kind in ("build", "breakdown") and i == n - 1:
            for k in range(16):  # accelerating hat stutter
                P.hit("drums", H, P.tb(b, round(4 * (1 - (1 - k / 16) ** 2) * 8) / 8), 0.25 + 0.5 * k / 16, pan=0.3)
        if b % 2 == 0:  # a pad of bit-crushed glass under everything, so the intro is never silent
            t0, ln = chord_span(P, b, 0.2)
            P.put("harmony", L.bitcrush(L.v_pad(tuple(c["voiced"]), ln, 3, 8, 1800, 0.05, 0.2, "pulse", 7), 9, 2), t0, 0.28 * g)
    for j, s in enumerate(P.secs):
        if s["kind"] in ("drop", "drop2") and s["bar0"] > 0:
            P.put_end("fx", _gate_riser(min(P.secs[j - 1]["bars"], 2) * P.bar, P.seed + j), P.tb(s["bar0"]), 0.55)
    transitions(P, riser=dict(gain=0.0), boom_g=0.55, crash_g=0.35, rev_g=0.15, boom_args=(0.9, 120.0, 45.0),
                button=lambda P_, te: [P_.put("fx", L.bitcrush(L.boom(0.5, 140, 60, 3), 5, 3), te, 0.5)])
    return mixset(rev=dict(harmony=(1.8, 0.28, 0.01, 7000), lead=(1.4, 0.2, 0.01, 7000), drums=(0.5, 0.08, 0.003, 6000), fx=(1.8, 0.2, 0.01, 7000)),
                  echo=dict(harmony=(P.beat * 0.75, 0.5, 0.4, 5000)), pump=(0.3, 0.12), sat=1.6, carve=3.0, lvl=dict(drums=-4, bass=-6, harmony=-4, lead=-6, fx=-8))


# ------------------------------------------------------------------ 10. dark industrial / lab
@mood("industrial-lab", (86, 128, 98), "F# phrygian", blurb="dark industrial: distorted kick and half-time snare, metal clangs, steam hiss, grinding saw ostinato, minor-second drone",
      style="lab / security / hardware / benchmark / dark mode / warning")
def industrial(P):
    rng = P.rng
    deg, kd = pick(P, [([0, 1, 0, 5], "power"), ([0, 0, 1, 0], "cluster"), ([0, 5, 1, 0], "power")])
    P.set_progression(deg, kd, bpc=1, octave=2, lo=42, hi=66)
    K, S, SH = L.kick("hard"), L.snare("big"), L.shaker(3)
    steam = L.hp(np.random.default_rng(5).standard_normal(ns(0.22)), 2500, 1) * np.exp(-L.tt(ns(0.22)) / 0.07)
    clang_f = [float(mtof(P.key_midi(5) + o)) for o in (0, 1, 6, 7)]
    motif = Motif(rng, "sparse", lo=0, hi=6)
    bed(P, "hum", 0.45)
    for b in range(P.N):
        kind, i, n, _ = P.info(b)
        c = P.chord(b)
        g = levels(kind, intro=0.55, build=0.8, outro=0.6)
        if b % P.bpc == 0:
            t0, ln = chord_span(P, b, 0.4)
            cut = 900 + (1500 * (i + 1) / n if kind == "build" else 600)
            P.put("harmony", L.sat(L.v_pad(tuple(c["voiced"]), ln, 5, 22, cut, 0.2, 0.3), 2.0), t0, 0.5 * g)
        if kind in ("build", "drop", "drop2", "outro"):
            f = float(mtof(P.bass_root(b, 1)))
            pat = euclid(9, 16, (b % 2) * 3)
            for s, ch in enumerate(pat):
                if ch == "x":
                    o = 2 if s % 8 in (3, 6) else 1
                    P.put("bass", L.v_sawbass(f * o, ns(P.beat / 4 * 1.7), 1700, 110, 0.06, 2.5, 4.0), P.ts(b, s), 0.85 if s % 4 == 0 else 0.6)
        if kind in ("drop", "drop2", "outro") or (kind == "build" and i >= 1):
            P.pattern("drums", K, "X..x..x...X.x..." if i % 2 == 0 else "X..x..x...X...x.", b, 0.95, kick=True)
        if kind in ("drop", "drop2"):
            P.pattern("drums", S, "........X.......", b, 0.85, snare=True)
            P.pattern("drums", SH, "..x...x...x...x.", b, 0.3, pan=0.4)
            for s in (2, 10):
                P.hit("drums", steam, P.ts(b, s), 0.3, pan=-0.4)
            for k, s in enumerate((6, 14)):
                P.put("harmony", L.sat(L.v_bell(clang_f[(b + k) % 4], ns(0.5), 0.22, 2.9) * 1.5, 3.0), P.ts(b, s), 0.35, pan=0.3 - 0.6 * k)
        if kind == "drop2":
            melody(P, b, motif, lambda f, n_: L.sat(L.v_bell(f, n_, 0.35, 2.1) * 2, 3.0), 0.4, 4, i, True, 1.0, pan=0.2, release=0.1)
        if kind == "build":
            P.pattern("drums", SH, "x.x.x.x.x.x.x.x.", b, 0.2 + 0.2 * i / max(1, n - 1))
            if i == n - 1:
                P.roll("drums", S, b, 0, 15, 10, 0.3, 1.0)
    transitions(P, riser=dict(f0=150.0, f1=9000.0, tone=(70.0, 900.0), curve=2.0, q=2.5, gain=0.55), boom_g=1.0, crash_g=0.45, boom_args=(1.6, 85.0, 34.0),
                button=lambda P_, te: [P_.put("fx", L.sat(L.v_bell(clang_f[0], ns(1.6), 0.9, 2.9) * 1.5, 3.0), te, 0.5)])
    return mixset(rev=dict(harmony=(1.4, 0.2, 0.01, 4000), lead=(1.2, 0.2, 0.01, 4500), drums=(0.9, 0.16, 0.005, 5000), fx=(2.4, 0.25, 0.01, 5000)),
                  pump=(0.55, 0.14), sat=2.2, satbus=dict(drums=1.8, bass=1.5), carve=3.0, lvl=dict(drums=-4, bass=-6, harmony=-4, lead=-6, fx=-6), lshelf=0.0)


# ------------------------------------------------------------------ 11. paper folk
@mood("paper-folk", (88, 116, 100), "D major", blurb="acoustic folk-pop: fingerpicked plucked strings, marimba tune, upright bass, hand claps, wood blocks and shakers",
      style="paper-cut / craft / hand-made / collage / storybook")
def folk(P):
    rng = P.rng
    deg, kd = pick(P, [([0, 3, 4, 0], "triad"), ([0, 4, 5, 3], "triad"), ([0, 5, 3, 4], "triad"), ([0, 3, 0, 4], "triad")])
    P.set_progression(deg, kd, bpc=1, octave=3, lo=50, hi=70)
    BOX, CLP, SH = L.kick("soft"), L.clap("soft"), L.shaker(4, True)
    WB, WB2 = L.wood(1150, 0.03), L.wood(780, 0.04)
    motif = Motif(rng, "mid", lo=0, hi=7)
    pick_pat = [0, 2, 1, 2, 0, 2, 1, 2]
    for b in range(P.N):
        kind, i, n, _ = P.info(b)
        c = P.chord(b)
        g = levels(kind, intro=0.7, build=0.85, outro=0.7)
        v = c["voiced"]
        low = 48 + (c["root_pc"] - 48) % 12
        notes = [low, v[0] + 12, v[1] + 12, v[2] + 12 if len(v) > 2 else v[0] + 24]
        for k in range(8):  # fingerpicked guitar from plucked strings
            if kind == "breakdown" and k % 2:
                continue
            m = notes[0] if k % 4 == 0 else notes[1 + pick_pat[k] % 3]
            P.put("harmony", L.v_ks(float(mtof(m)), ns(0.8), 0.997, k), P.ts(b, k * 2), 0.55 * g * (1.0 if k % 4 == 0 else 0.75), pan=-0.3 + 0.08 * k)
        if kind != "intro" or i > 0:
            for k, o in ((0, 0), (2, 7)):
                P.put("bass", L.v_upright(float(mtof(36 + (c["root_pc"] - 36) % 12 + o)), ns(P.beat * 1.4)), P.tb(b, k), 0.85 * g)
        if kind in ("drop", "drop2", "outro", "build"):
            P.pattern("drums", BOX, "X.......X.......", b, 0.6, kick=True)
            P.pattern("drums", CLP, "....o.......o...", b, 0.45, snare=True)
            P.pattern("drums", SH, "x.o.x.o.x.o.x.o.", b, 0.35, pan=-0.35)
        if kind in ("drop", "drop2"):
            P.pattern("drums", WB, "..x...x...x...x.", b, 0.3, pan=0.4)
            P.pattern("drums", WB2, "......g.......g.", b, 0.3, pan=-0.4)
            melody(P, b, motif, lambda f, n_: L.v_marimba(f, n_), 0.55, 5, i, True, 1.1, pan=0.2, release=0.15)
        if kind == "intro" and i >= n - 1:
            P.pattern("drums", SH, "x.o.x.o.x.o.x.o.", b, 0.25)
        if kind == "build":
            P.roll("drums", WB, b, 0, 15, 4 + 3 * i, 0.2, 0.8, pan=0.3)
        if kind == "drop2":
            t0, ln = chord_span(P, b, 0.4)
            P.put("harmony", L.v_strings(tuple(v), ln, 0.4, 0.5, 3000, 0.004, 5), t0, 0.25)
    transitions(P, riser=dict(f0=1800.0, f1=9000.0, tone=None, curve=2.0, q=0.9, gain=0.4), boom_g=0.45, crash_g=0.25, rev_g=0.2, boom_args=(0.9, 110.0, 50.0),
                button=lambda P_, te: [P_.put("harmony", L.v_ks(float(mtof(m + 12)), ns(1.8), 0.998, 3), te + 0.012 * k, 0.6, -0.3 + 0.2 * k) for k, m in enumerate(P_.chord(P_.N - 1)["voiced"])])
    return mixset(rev=dict(harmony=(1.3, 0.2, 0.01, 6000), lead=(1.2, 0.2, 0.008, 6500), drums=(0.7, 0.1, 0.004, 6000), fx=(1.6, 0.2, 0.01, 6500)),
                  echo=dict(lead=(P.beat * 0.75, 0.3, 0.25, 4500)), sat=1.1, lp=12000, carve=2.0, lvl=dict(drums=-6, bass=-4, harmony=-3, lead=-6, fx=-10), width=1.0)


# ------------------------------------------------------------------ 12. glass ambient
@lru_cache(maxsize=128)
def _glass(notes, n):
    t = L.tt(n)
    out = np.zeros((2, n))
    for i, m in enumerate(notes):
        f = float(mtof(m))
        for k, (h, a) in enumerate(((1, 1.0), (2, 0.5), (3, 0.28), (4, 0.2), (6, 0.1))):
            for d in (-4, 4):
                out += L.pan2(a * np.sin(L.TAU * f * h * 2 ** (d / 1200) * t + 0.9 * i + k), d / 6.0)
    return L.lp(out, 5000, 1) / np.sqrt(len(notes)) * L.asr(n, 1.6, 1.6)[None, :] * 0.4


@mood("glass-ambient", (54, 76, 62), "E lydian", blurb="ethereal ambient: glass pads, slow FM bells with long echoes, soft sub pulse, micro ticks, huge shimmer reverb",
      style="microscope / science / nature / macro / calm / zoom")
def ambient(P):
    rng = P.rng
    deg, kd = pick(P, [([0, 1, 0, 4], "add9"), ([0, 4, 1, 5], "sus2"), ([0, 1, 5, 4], "triad")])
    P.set_progression(deg, kd, bpc=2, octave=3, lo=52, hi=76)
    motif = Motif(rng, "sparse", lo=2, hi=11)
    HB, TKS = L.kick("heart"), [L.wood(3600, 0.004), L.wood(5200, 0.003)]
    bed(P, "air", 0.35)
    tick_steps = [(int(rng.integers(0, 16)), int(rng.integers(2))) for _ in range(6)]
    for b in range(P.N):
        kind, i, n, _ = P.info(b)
        c = P.chord(b)
        g = levels(kind, intro=0.7, build=0.85, outro=0.7)
        if b % P.bpc == 0:
            t0, ln = chord_span(P, b, 1.5)
            P.put("harmony", _glass(tuple(c["voiced"]), ln), t0, 0.8 * g)
            P.put("harmony", L.v_pad(tuple(m + 12 for m in c["voiced"]), ln, 3, 7, 4200 if kind != "build" else 2400 + 2200 * (i + 1) / n, 1.6, 1.4), t0, 0.28 * g)
        for s, k in tick_steps[: (2 if kind == "intro" else 6)]:
            if (b + s) % 3 == 0:
                P.put("fx", TKS[k], P.ts(b, s), 0.25, pan=-0.6 + 1.2 * ((s % 5) / 4))
        if kind in ("intro", "drop", "drop2", "breakdown", "outro") and b % 2 == (0 if kind != "drop2" else 1):
            m = P.scale_pitch(b, [4, 7, 9, 11][(b // 2) % 4], 5)
            P.put("lead", L.v_bell(float(mtof(m)), ns(4.5), 2.8, 3.5), P.tb(b, (b % 4) * 0.5), 0.6 * g, pan=-0.4 if (b // 2) % 2 else 0.4)
        if kind in ("drop", "drop2"):
            P.put("bass", L.v_sub(float(mtof(P.bass_root(b, 1))), ns(P.bar * 0.95), 1.1, 2.5), P.tb(b), 0.7)
            P.pattern("drums", HB, "X.......o.......", b, 0.5, kick=True)
            P.pattern("drums", L.shaker(6, True), "..g...g...g...g.", b, 0.4, pan=0.3)
            melody(P, b, motif, lambda f, n_: L.v_bell(f, n_, 1.6, 3.5), 0.4, 5, i, True, 1.8, pan=0.3, release=0.8)
        if kind == "build":
            P.put("bass", L.v_sub(float(mtof(P.bass_root(b, 1))), ns(P.bar), 1.1, 3.0), P.tb(b), 0.5 * (i + 1) / n)
    def drop_bells(P_, t):
        c = P_.chord(P_.start_of("drop")[0])["voiced"]
        for k, m in enumerate(c):
            P_.put("lead", L.v_bell(float(mtof(m + 12)), ns(4.0), 2.6, 3.5), t + 0.03 * k, 0.45, pan=-0.4 + 0.4 * k)
    transitions(P, riser=dict(f0=1200.0, f1=9500.0, tone=(260.0, 2200.0), curve=3.0, q=0.9, gain=0.3), boom_g=0.5, crash_g=0.12, rev_g=0.2, boom_args=(2.4, 70.0, 30.0),
                button=lambda P_, te: [P_.put("lead", L.v_bell(float(mtof(m + 12)), ns(3.0), 2.6, 3.5), te + 0.03 * k, 0.5, -0.3 + 0.3 * k) for k, m in enumerate(P_.chord(P_.N - 1)["voiced"])],
                drum_hit=drop_bells)
    return mixset(rev=dict(harmony=(7.0, 0.5, 0.04, 5500), lead=(6.0, 0.5, 0.03, 6000), drums=(2.5, 0.2, 0.01, 4000), fx=(5.0, 0.3, 0.03, 6000)),
                  echo=dict(lead=(P.beat * 0.75, 0.6, 0.5, 3800)), sat=1.05, carve=2.0, glue=(-18, 1.5), lvl=dict(drums=-8, bass=-5, harmony=-3, lead=-7, fx=-8), width=1.25, hshelf=2.0,
                  breath=(0.55, 0.5))
