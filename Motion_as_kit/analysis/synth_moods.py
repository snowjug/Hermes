"""synth_moods: the mood palette of make_music.py (part 1: registry, shared helpers, six moods). See synth_moods2.py for the rest.

Every mood is a function fn(P) that fills the five stems of a Piece bar by bar (intro / build / drop / breakdown / drop2 / outro) and
returns its mix settings. They differ by construction: tempo range, key/mode and chord vocabulary, rhythm (straight, swung, euclidean,
half-time), instrumentation and space.
"""
from __future__ import annotations

from functools import lru_cache

import numpy as np

import synth_lib as L
from synth_lib import ns, mtof, SR
from synth_theory import Motif, arp_pitches
from synth_compose import boundaries

MOODS: dict = {}


def mood(name, bpm, key, swing=(0.0, "16"), blurb="", style=""):
    def deco(fn):
        MOODS[name] = dict(fn=fn, bpm=bpm, key=key, swing=swing, blurb=blurb, style=style)
        return fn
    return deco


# ------------------------------------------------------------------ shared helpers
def pick(P, pool):
    deg, kind = pool[int(P.rng.integers(len(pool)))]
    return deg, kind


def euclid(k: int, n: int = 16, rot: int = 0, on: str = "x", off: str = ".") -> str:
    """Euclidean rhythm as a 16-step pattern string (k onsets spread evenly, rotated)."""
    p = [on if (i * k) % n < k else off for i in range(n)]
    r = rot % n
    return "".join(p[r:] + p[:r])


def levels(kind: str, **kw) -> float:
    base = dict(intro=0.5, build=0.8, drop=1.0, breakdown=0.6, drop2=1.0, outro=0.6)
    base.update(kw)
    return base[kind]


def chord_span(P, b: int, extra: float = 0.6):
    """(start seconds, length samples) of the chord that begins at bar b; the first chord also covers the pre-roll."""
    t0 = 0.0 if b == 0 else P.tb(b)
    return t0, ns(P.bpc * P.bar + extra + (P.d0 if b == 0 else 0.0))


def melody(P, b, motif, voice, gain, octave, i, second=False, dur_scale=1.0, pan=0.0, track="lead", release=0.25, skip_ends=False, extra=()):
    """Play bar b of the motif's 4-bar phrase with `voice(freq, nsamples)`. The whole bar is moved by an octave when the chord it sits on
    would push it out of the lead register (about 1.7 octaves from `octave`), so the contour inside a bar never breaks."""
    cell = motif.phrase(i % 4, second=second and (i // 4) % 2 == 1)
    pitches = [P.scale_pitch(b, off, octave) for _, _, off in cell]
    lo, hi = 12 * (octave + 1) - 3, 12 * (octave + 1) + 17
    shift = 0
    if max(pitches) > hi:
        shift = -12
    elif min(pitches) < lo:
        shift = 12
    for (s, ln, off), m in zip(cell, pitches):
        dur = ln * P.beat / 4 * dur_scale + release
        P.put(track, voice(float(mtof(m + shift)), ns(dur), *extra), P.ts(b, s), gain * (1.0 if s % 4 == 0 else 0.82), pan)


def bed(P, kind: str, gain: float = 1.0, track: str = "fx", seed: int = 0) -> None:
    """Continuous texture over the whole piece: vinyl (hiss and pops), air (slow filtered noise), hum (mains and machine), water."""
    n = P.n
    r = np.random.default_rng(P.seed + 77 + seed)
    t = L.tt(n)
    if kind == "vinyl":
        x = L.hp(r.standard_normal(n), 3500, 1) * 0.04
        pops = np.zeros(n)
        idx = r.integers(0, n, int(P.T * 7))
        pops[idx] = r.uniform(0.2, 1.0, len(idx)) * np.where(r.uniform(size=len(idx)) > 0.5, 1, -1)
        pops = L.bp(np.convolve(pops, np.exp(-np.arange(300) / 40.0), mode="same"), 600, 7000, 1)
        x = x + pops * 0.5 + L.lp(r.standard_normal(n), 120) * 0.02
    elif kind == "air":
        x = L.lp(r.standard_normal(n), 900, 2) * (0.5 + 0.5 * np.sin(L.TAU * t / (P.bar * 2)))
    elif kind == "water":
        x = L.bp(r.standard_normal(n), 180, 1400, 2) * (0.55 + 0.45 * np.sin(L.TAU * t / (P.bar * 1.5) + 1))
    elif kind == "hum":
        x = sum(np.sin(L.TAU * f * t) / (k + 1) for k, f in enumerate((50, 100, 150, 200))) * 0.4 + L.lp(r.standard_normal(n), 300, 1) * 0.15
    else:
        raise ValueError(kind)
    P.tracks[track] += L.stereo(x * gain / (np.abs(x).max() + 1e-9)).astype(np.float32)


def transitions(P, riser=None, boom_g=0.9, crash_g=0.5, rev_g=0.35, boom_args=(1.8, 90.0, 32.0), button=None, down=True, rise_bars=None, drum_hit=None, fill=None):
    """Risers into every drop, an impact on the drop's downbeat, a downlifter at the outro, and the button on the last bar line (see synth_compose.boundaries:
    it follows the form, so a form with intensities gets its boundaries wherever the energy changes)."""
    boundaries(P, riser, boom_g, crash_g, rev_g, boom_args, button, down, rise_bars, (lambda P_, t, B: drum_hit(P_, t)) if drum_hit else None, fill)


def chord_button(P, te, voice=None, gain=0.8, track="harmony", length=2.4, notes=None):
    """Final chord on the last bar line (the same voiced chord as the outro, or `notes`)."""
    c = P.chord(P.N - 1)
    ns_ = notes or c["voiced"]
    if voice is None:
        P.put(track, L.v_pad(tuple(ns_), ns(length), 5, 12, 2600, 0.004, 1.2), te, gain)
    else:
        P.put(track, voice(tuple(ns_), ns(length)), te, gain)


def mixset(**kw):
    base = dict(rev={}, echo={}, pump=None, sat=1.2, satbus={}, lp=16000, hp=35, carve=3.0, glue=(-16, 2.0), lvl={}, wobble=None, width=1.0, hshelf=0.0, lshelf=-2.5,
                sweep=(450.0, 16000.0, ("harmony", "lead")), arc={}, breath=(0.3, 0.5))
    base.update(kw)
    return base


# ------------------------------------------------------------------ 1. deep-sea pulse
@mood("deep-sea-pulse", (64, 84, 72), "D phrygian", blurb="cinematic-tense: sub drone, gated sub pulse, sonar pings, heartbeat kick, vast reverb",
      style="deep-sea / sonar / thriller / dark data")
def deep_sea(P):
    rng = P.rng
    deg, kd = pick(P, [([0, 0, 5, 6], "triad"), ([0, 1, 0, 5], "sus2"), ([0, 3, 0, 6], "triad"), ([0, 6, 5, 6], "sus2")])
    P.set_progression(deg, kd, bpc=2, octave=3, lo=48, hi=67)
    heart, k808 = L.kick("heart"), L.kick("808")
    tick = L.rim(3)
    motif = Motif(rng, "sparse", lo=0, hi=7)
    bed(P, "water", 0.5)
    for b in range(P.N):
        kind, i, n, _ = P.info(b)
        g = levels(kind, intro=0.55, outro=0.55)
        f1 = float(mtof(P.bass_root(b, 1)))
        if b % P.bpc == 0:
            t0, ln = chord_span(P, b, 1.0)
            cut = 650 if kind in ("intro", "outro") else (650 + 1700 * (i + 1) / n if kind == "build" else 1500)
            P.put("harmony", L.v_strings(tuple(P.chord(b)["voiced"]), ln, 1.8, 1.3, cut), t0, 0.7 * g)
            P.put("bass", L.v_sub(f1, ns(P.bpc * P.bar + 0.3), 1.3, 9.0), P.tb(b), 0.8 * g)
        if kind == "build":  # a tense minor-second shimmer that grows
            hi = (P.chord(b)["voiced"][-1], P.chord(b)["voiced"][-1] + 1)
            P.put("harmony", L.v_pad(hi, ns(P.bar + 0.6), 3, 6, 1800, 0.5, 0.5), P.tb(b), 0.22 * (i + 1) / n)
        if kind in ("drop", "drop2"):
            f2 = float(mtof(P.bass_root(b, 2)))
            for s in range(0, 16, 2):
                P.put("bass", L.v_sub(f2, ns(P.beat * 0.42), 2.0, 0.35), P.ts(b, s), 0.9 if s % 8 == 0 else 0.62)
            P.pattern("drums", heart, "X.x.....X.x....." if i % 2 == 0 else "X.x.....X.....x.", b, 0.9, kick=True)
            P.pattern("drums", tick, "..g...g...g..o..", b, 0.35, pan=0.5)
        elif kind in ("build", "outro"):
            P.pattern("drums", heart, "X.x....." + (".......o" if kind == "build" else "........"), b, 0.8 * g, kick=True)
        if kind in ("intro", "breakdown", "drop2") and b % 2 == 0:
            m = P.scale_pitch(b, 4 if (b // 2) % 2 == 0 else 7, 6)  # sonar ping on a chord tone, long tail
            P.put("lead", L.v_bell(float(mtof(m)), ns(3.2), 2.4, 3.5), P.tb(b), 0.7 * g, pan=-0.3 if (b // 2) % 2 else 0.3)
        if kind in ("drop", "drop2") and i % 4 in (2, 3):
            melody(P, b, motif, lambda f, n_: L.v_bell(f, n_, 1.8, 2.76), 0.55, 5, i, True, 1.6, pan=0.25)
        if kind == "build":
            for k in range(i + 1):  # tom pulses thicken through the build
                P.hit("drums", L.tom(70, 0.35), P.tb(b, 1 + k * (3 / (i + 1))), 0.5 + 0.1 * i)
    transitions(P, riser=dict(f0=110.0, f1=4800.0, tone=(55.0, 420.0), curve=2.6, q=1.0, gain=0.5), boom_g=1.0, boom_args=(2.6, 72.0, 28.0),
                button=lambda P_, te: chord_button(P_, te, None, 0.7))
    return mixset(rev=dict(harmony=(5.5, 0.55, 0.03, 3200), lead=(4.5, 0.5, 0.02, 4500), drums=(2.4, 0.22, 0.01, 3000), fx=(4.0, 0.3, 0.02, 4000)),
                  echo=dict(lead=(P.beat * 0.75, 0.55, 0.45, 2600)), sat=1.3, lp=9000, carve=2.0,
                  lvl=dict(drums=-7, bass=-5, harmony=-3, lead=-7, fx=-6))


# ------------------------------------------------------------------ 2. synthwave
@lru_cache(maxsize=256)
def _swlead(f, n):
    x = L.lp(L.unison(f, n, 3, 11, 0.6), 4200, 2) * L.asr(n, 0.01, 0.15)[None, :]
    return x


@mood("synthwave", (100, 122, 108), "A minor", blurb="glossy outrun: four-on-the-floor, gated snare, rolling saw bass, supersaw pad, 16th arpeggios, ping-pong delay",
      style="synthwave / retro-futurist / neon / cyber")
def synthwave(P):
    rng = P.rng
    deg, kd = pick(P, [([0, 5, 2, 6], "triad"), ([0, 6, 5, 6], "triad"), ([5, 6, 0, 0], "triad"), ([0, 3, 5, 6], "triad")])
    P.set_progression(deg, kd, bpc=1, octave=3, lo=52, hi=72)
    K, S, CL, H, OH = L.kick("punch"), L.snare("gated"), L.clap(), L.hat(), L.hat(True)
    toms = [L.tom(210, 0.2), L.tom(160, 0.22), L.tom(115, 0.26)]
    motif = Motif(rng, "mid", lo=0, hi=9)
    for b in range(P.N):
        kind, i, n, _ = P.info(b)
        c = P.chord(b)
        g = levels(kind, intro=0.55, outro=0.65)
        t0, ln = chord_span(P, b, 0.5)
        cut = 1100 + 2400 * (i + 1) / n if kind == "build" else 2800
        P.put("harmony", L.v_pad(tuple(c["voiced"]), ln, 5, 16, cut, 0.25, 0.5), t0, 0.8 * g)
        # 16th arpeggio (rises in the build, quieter in the breakdown)
        if kind != "breakdown" or i % 2 == 0:
            pit = arp_pitches([m + 12 for m in c["voiced"]], 16, "trance" if kind in ("drop", "drop2") else "updown")
            for k, m in enumerate(pit):
                if kind == "intro" and k % 2:
                    continue
                P.put("harmony", L.v_pluck(float(mtof(m)), ns(0.22), 5200, 0.14), P.ts(b, k), 0.42 * g * (1 if k % 4 == 0 else 0.7), pan=-0.5 if k % 2 else 0.5)
        if kind in ("build", "drop", "drop2", "outro"):
            f = float(mtof(P.bass_root(b, 1)))
            for s in range(0, 16, 2):
                f_ = f * (2 if s in (6, 14) else 1)
                P.put("bass", L.v_sawbass(f_, ns(P.beat * 0.45), 2600, 170, 0.09, 1.0, 1.8), P.ts(b, s), 0.9 if s % 4 == 0 else 0.7)
        if kind in ("drop", "drop2", "outro") or (kind == "build" and i >= n // 2):
            P.pattern("drums", K, "X...X...X...X...", b, 0.95, kick=True)
            P.pattern("drums", H, "o.x.o.x.o.x.o.x.", b, 0.3, pan=0.25)
            P.pattern("drums", OH, "..............x.", b, 0.35, pan=-0.2)
        if kind in ("drop", "drop2"):
            P.pattern("drums", S, "....X.......X...", b, 0.8, snare=True)
            P.pattern("drums", CL, "....x.......x...", b, 0.45, pan=0.1)
            if i % 4 == 3:
                for k, tm in enumerate((toms[0], toms[0], toms[1], toms[2])):
                    P.hit("drums", tm, P.ts(b, 12 + k), 0.6, pan=-0.3 + 0.2 * k)
        if kind == "build" and i == n - 1:
            P.roll("drums", S, b, 0, 15, 12, 0.25, 0.9)
        if kind == "intro" and i == n - 1:
            P.pattern("drums", H, "x.x.x.x.x.x.x.x.", b, 0.25)
        if kind in ("drop", "drop2") and i % 4 in (0, 1, 2, 3) and (kind == "drop2" or i >= 4 or n <= 6):
            melody(P, b, motif, lambda f, n_: _swlead(f, n_), 0.5, 5, i, True, 1.3, pan=0.0)
    transitions(P, riser=dict(f0=300.0, f1=11000.0, tone=(180.0, 2400.0), curve=2.0, gain=0.55), boom_args=(1.6, 95.0, 36.0),
                button=lambda P_, te: chord_button(P_, te, None, 0.8))
    return mixset(rev=dict(harmony=(2.6, 0.32, 0.02, 6500), lead=(2.2, 0.28, 0.015, 7000), drums=(1.1, 0.22, 0.005, 6000), fx=(3.0, 0.3, 0.02, 7000)),
                  echo=dict(lead=(P.beat * 0.75, 0.45, 0.5, 4200), harmony=(P.beat * 0.75, 0.35, 0.22, 4800)), pump=(0.5, 0.2), sat=1.5, carve=3.0,
                  lvl=dict(drums=-4, bass=-3, harmony=-5, lead=-6, fx=-6), hshelf=0.0, lp=12000, lshelf=-1.0)


# ------------------------------------------------------------------ 3. lo-fi warm
@mood("lofi-warm", (68, 90, 80), "F major", swing=(0.55, "16"), blurb="warm lo-fi: swung dusty drums, tape-wobbled e-piano 7th/9th chords, soft sub, vinyl crackle",
      style="lo-fi / study / cosy / notebook / cafe")
def lofi(P):
    rng = P.rng
    deg, kd = pick(P, [([1, 4, 0, 5], "7"), ([0, 5, 1, 4], "7"), ([3, 2, 1, 4], "7"), ([5, 1, 4, 0], "9")])
    P.set_progression(deg, kd, bpc=1, octave=3, lo=53, hi=72)
    K, S, H, SH = L.kick("soft"), L.snare("lofi"), L.hat(False, 1.2), L.shaker(soft=True)
    comp = [[0, 6, 10], [0, 7, 10], [0, 3, 8, 11]][int(rng.integers(3))]
    motif = Motif(rng, "sparse", lo=0, hi=8)
    bed(P, "vinyl", 0.9)
    for b in range(P.N):
        kind, i, n, _ = P.info(b)
        c = P.chord(b)
        g = levels(kind, intro=0.7, build=0.85, outro=0.65)
        for k, s in enumerate(comp):
            if kind == "intro" and k > 0:
                continue
            for j, m in enumerate(c["voiced"]):
                P.put("harmony", L.v_epiano(float(mtof(m)), ns(1.4 if s == 0 else 0.7), 0.55, 0.8), P.ts(b, s) + 0.006 * j, 0.5 * g * (1 if s == 0 else 0.75), pan=-0.2 + 0.13 * j)
        f = float(mtof(P.bass_root(b, 2)))
        if kind != "intro" or i >= n - 1:
            for s, ln in ((0, 6), (10, 4)):
                P.put("bass", L.v_sub(f * (1 if s == 0 else 1.5), ns(ln * P.beat / 4), 1.2, 0.5), P.ts(b, s), 0.9 * (1 if s == 0 else 0.7))
        if kind in ("build", "drop", "drop2", "outro") or (kind == "intro" and i >= n - 1):
            P.pattern("drums", K, "X.....g...x.g..." if i % 2 == 0 else "X.....g...x...g.", b, 0.9, kick=True)
            P.pattern("drums", S, "....x.......x...", b, 0.7, snare=True)
            P.pattern("drums", H, "x.o.x.o.x.o.x.og", b, 0.3, pan=0.3)
        if kind in ("drop", "drop2"):
            P.pattern("drums", SH, "..g...g...g...g.", b, 0.35, pan=-0.3)
            melody(P, b, motif, lambda f, n_: L.v_marimba(f, n_), 0.42, 5, i, True, 1.2, pan=0.2)
        if kind == "breakdown" and i % 2 == 0:
            melody(P, b, motif, lambda f, n_: L.v_epiano(f, n_, 0.4, 1.0), 0.4, 5, i, False, 1.4)
        if kind == "build" and i == n - 1:
            P.roll("drums", S, b, 8, 15, 6, 0.3, 0.8)
    transitions(P, riser=dict(f0=200.0, f1=6000.0, tone=None, curve=2.4, q=1.1, gain=0.4), boom_g=0.7, crash_g=0.25, boom_args=(1.4, 80.0, 38.0),
                button=lambda P_, te: chord_button(P_, te, lambda n_, l_: L.v_epiano(float(mtof(n_[0])), l_, 0.55, 1.4) + sum(L.v_epiano(float(mtof(x)), l_, 0.55, 1.4) for x in n_[1:]), 0.6))
    return mixset(rev=dict(harmony=(2.0, 0.28, 0.015, 4500), lead=(1.6, 0.3, 0.01, 5000), drums=(0.9, 0.1, 0.005, 4000), fx=(2.0, 0.2, 0.01, 4500)),
                  echo=dict(lead=(P.beat * 0.75, 0.4, 0.35, 2800)), pump=(0.18, 0.25), sat=1.6, lp=7500, carve=2.0, wobble=(1.4, 0.45, ("harmony", "lead")),
                  lvl=dict(drums=-5, bass=-4, harmony=-4, lead=-8, fx=-9), width=0.8, breath=(0.5, 0.5))


# ------------------------------------------------------------------ 4. chiptune arcade
def _chip_hat():
    n = ns(0.05)
    r = np.random.default_rng(5)
    return L.bitcrush(np.sign(r.standard_normal(n)) * np.exp(-L.tt(n) / 0.012), 4)


@mood("chiptune-arcade", (126, 168, 148), "C major", blurb="8-bit arcade: pulse arpeggios, triangle bass, noise drums, fast echoing lead, dry and bright",
      style="voxel / arcade / game / pixel / retro-gaming")
def chiptune(P):
    rng = P.rng
    deg, kd = pick(P, [([0, 4, 5, 3], "triad"), ([0, 5, 3, 4], "triad"), ([0, 3, 4, 0], "triad"), ([5, 3, 0, 4], "triad")])
    P.set_progression(deg, kd, bpc=1, octave=4, lo=60, hi=79)
    K, S, H = L.kick("chip"), L.snare("chip"), _chip_hat()
    motif = Motif(rng, "busy", lo=0, hi=9)
    for b in range(P.N):
        kind, i, n, _ = P.info(b)
        c = P.chord(b)
        g = levels(kind, intro=0.7, build=0.85, outro=0.7)
        if kind != "breakdown" or i % 2:
            pit = arp_pitches(c["voiced"], 16, "updown" if kind != "intro" else "up", 2)
            for k, m in enumerate(pit):
                if kind == "intro" and k % 2:
                    continue
                P.put("harmony", L.v_chip(float(mtof(m)), ns(0.12), 0.125, 0, 0.09), P.ts(b, k), 0.45 * g * (1 if k % 4 == 0 else 0.75), pan=-0.35 if k % 2 else 0.35)
        if kind != "intro" or i == n - 1:
            f = float(mtof(P.bass_root(b, 2)))
            for s in range(0, 16, 2):
                f_ = f * (2 if s in (6, 14) else (1.5 if s == 10 else 1))
                P.put("bass", L.v_tri(f_, ns(P.beat * 0.42), 0.4), P.ts(b, s), 0.85 if s % 4 == 0 else 0.65)
        if kind in ("drop", "drop2", "outro") or (kind == "build" and i >= n // 2):
            P.pattern("drums", K, "X...X...X.x.X..." if i % 2 else "X...X...X...X.x.", b, 0.9, kick=True)
            P.pattern("drums", S, "....X.......X...", b, 0.7, snare=True)
            P.pattern("drums", H, "x.x.x.x.x.x.x.x.", b, 0.35)
        if kind == "build" and i == n - 1:
            P.roll("drums", S, b, 0, 15, 16, 0.3, 1.0)
        if kind in ("drop", "drop2"):
            melody(P, b, motif, lambda f, n_: L.v_chip(f, n_, 0.25, 1, 0.25), 0.55, 5, i, True, 1.0, pan=0.1, release=0.06)
    transitions(P, riser=dict(f0=1500.0, f1=10000.0, tone=(220.0, 3500.0), curve=2.0, q=1.2, gain=0.5), boom_g=0.45, crash_g=0.3, boom_args=(0.9, 160.0, 60.0),
                button=lambda P_, te: [P_.put("harmony", L.v_chip(float(mtof(m)), ns(1.4), 0.25, 0, 0.5), te, 0.5) for m in P_.chord(P_.N - 1)["voiced"]])
    return mixset(rev=dict(harmony=(0.5, 0.08, 0.004, 9000), lead=(0.6, 0.1, 0.004, 9000)), echo=dict(lead=(P.beat * 0.75, 0.4, 0.4, 7000), harmony=(P.beat * 0.75, 0.3, 0.2, 7000)),
                  pump=(0.25, 0.12), sat=1.1, carve=2.0, lvl=dict(drums=-6, bass=-4, harmony=-6, lead=-6, fx=-9), sweep=None)


# ------------------------------------------------------------------ 5. upbeat corporate tech
@mood("corporate-tech", (104, 128, 118), "G major", blurb="upbeat tech: broken-beat kick, snaps and claps, plucked chord stabs, bell hook, bright and clean",
      style="product / SaaS / startup / dashboard / how-it-works")
def corporate(P):
    rng = P.rng
    deg, kd = pick(P, [([0, 4, 5, 3], "triad"), ([5, 3, 0, 4], "triad"), ([0, 3, 5, 4], "triad"), ([0, 4, 5, 3], "add9")])
    P.set_progression(deg, kd, bpc=1, octave=3, lo=55, hi=76)
    K, CL, SH, OH, SN = L.kick("soft"), L.clap("tight"), L.shaker(), L.hat(True), L.snare("tight")
    motif = Motif(rng, "mid", lo=0, hi=9)
    stab = [[0, 6, 10], [0, 3, 6, 10], [2, 6, 10, 14]][int(rng.integers(3))]
    for b in range(P.N):
        kind, i, n, _ = P.info(b)
        c = P.chord(b)
        g = levels(kind, intro=0.65, outro=0.65)
        t0, ln = chord_span(P, b, 0.4)
        P.put("harmony", L.v_pad(tuple(c["voiced"]), ln, 3, 9, 3200, 0.3, 0.4, "saw", 3), t0, 0.5 * g)
        if kind in ("intro", "breakdown"):
            for k, m in enumerate(arp_pitches(c["voiced"], 8, "up", 2)):
                P.put("harmony", L.v_epiano(float(mtof(m + 12)), ns(0.5), 0.9, 0.5), P.ts(b, k * 2), 0.4 * g, pan=-0.3 + 0.1 * k)
        else:
            for s in stab:
                for j, m in enumerate(c["voiced"]):
                    P.put("harmony", L.v_pluck(float(mtof(m)), ns(0.28), 4200, 0.13), P.ts(b, s), 0.32 * g, pan=-0.3 + 0.2 * j)
        if kind in ("build", "drop", "drop2", "outro"):
            f = float(mtof(P.bass_root(b, 1)))
            for s, o in ((0, 1), (3, 1), (6, 2), (8, 1), (11, 1), (14, 2)):
                P.put("bass", L.v_sawbass(f * o, ns(0.2), 1800, 160, 0.07, 0.9, 1.4), P.ts(b, s), 0.85 if s % 8 == 0 else 0.6)
        if kind in ("drop", "drop2", "outro") or (kind == "build" and i >= n // 2):
            P.pattern("drums", K, "X.....x.X..x...." if i % 2 == 0 else "X..x..x...x.X...", b, 0.8, kick=True)
            P.pattern("drums", OH, "..x...x...x...x.", b, 0.22, pan=0.25)
        if kind in ("intro", "build", "drop", "drop2", "outro"):
            P.pattern("drums", CL, "....x.......x...", b, 0.55 * (0.6 if kind == "intro" else 1), snare=True)
            P.pattern("drums", SH, "x.o.x.o.x.o.x.o.", b, 0.3, pan=-0.35)
        if kind == "build" and i == n - 1:
            P.roll("drums", SN, b, 0, 15, 8, 0.3, 0.9)
        if kind in ("drop", "drop2") or (kind == "intro" and i >= n - 2):
            melody(P, b, motif, lambda f, n_: L.v_bell(f, n_, 0.9, 3.5), 0.45, 6, i, True, 1.3, pan=0.25)
        if kind == "drop2":
            melody(P, b, motif, lambda f, n_: L.v_pluck(f, n_, 5000, 0.12), 0.35, 5, i, True, 0.9, pan=-0.25, release=0.05)
    transitions(P, riser=dict(f0=400.0, f1=12000.0, tone=(260.0, 2600.0), curve=2.0, gain=0.5), boom_g=0.6, crash_g=0.45, boom_args=(1.2, 100.0, 42.0),
                button=lambda P_, te: chord_button(P_, te, None, 0.8))
    return mixset(rev=dict(harmony=(1.6, 0.2, 0.01, 7500), lead=(1.4, 0.22, 0.01, 8000), drums=(0.7, 0.1, 0.004, 6500), fx=(2.2, 0.25, 0.015, 8000)),
                  echo=dict(lead=(P.beat * 0.75, 0.35, 0.3, 5000)), pump=(0.18, 0.15), sat=1.3, carve=3.0, lvl=dict(drums=-4, bass=-6, harmony=-4, lead=-6, fx=-7),
                  hshelf=2.5, lshelf=-5.0)


# ------------------------------------------------------------------ 6. mission control (minimal techno)
@mood("mission-control", (118, 134, 124), "C dorian", blurb="minimal techno: click kick, off-beat bass, euclidean ticks, dub-chord stabs with long echo, slow filter pad",
      style="split-flap / terminals / dashboards / data / monitoring / control-room")
def mission(P):
    rng = P.rng
    deg, kd = pick(P, [([0, 0, 0, 0], "7"), ([0, 0, 6, 6], "triad"), ([0, 3, 0, 3], "sus2")])
    P.set_progression(deg, kd, bpc=2, octave=3, lo=52, hi=70)
    K, OH, H, CL, RIM, TK = L.kick("click"), L.hat(True), L.hat(False, 1.0), L.clap("tight"), L.rim(1), L.wood(2100, 0.008)
    r1, r2 = int(rng.integers(0, 5)), int(rng.integers(0, 7))
    acid = euclid(9, 16, r1)
    motif_notes = [0, 2, 4, 2, 7, 4, 2, 0, 4]
    for b in range(P.N):
        kind, i, n, _ = P.info(b)
        c = P.chord(b)
        g = levels(kind, intro=0.55, build=0.8, outro=0.6)
        if b % P.bpc == 0:
            t0, ln = chord_span(P, b, 0.8)
            c0, c1 = (500 + 1200 * i / max(1, n), 500 + 1200 * (i + P.bpc) / max(1, n)) if kind == "build" else (900, 0)
            P.put("harmony", L.v_pad(tuple(c["voiced"]), ln, 4, 10, c0, 0.8, 0.8, "saw", 5, c1 * 2 if kind == "build" else 0), t0, 0.35 * g)
        if kind in ("drop", "drop2", "breakdown"):
            for s in (2, 6, 10) if kind != "breakdown" else (6,):
                for j, m in enumerate(c["voiced"][:3]):
                    P.put("harmony", L.v_pluck(float(mtof(m)), ns(0.3), 3200, 0.11, 6, "pulse"), P.ts(b, s), 0.45 * g, pan=-0.25 + 0.25 * j)
        if kind in ("build", "drop", "drop2", "outro"):
            f = float(mtof(P.bass_root(b, 1)))
            for s in (2, 6, 10, 14):
                P.put("bass", L.v_sub(f, ns(P.beat * 0.4), 2.6, 0.3), P.ts(b, s), 0.9)
            if kind in ("drop", "drop2"):
                P.put("bass", L.v_sub(f, ns(P.beat * 0.3), 2.0, 0.2), P.ts(b, 0), 0.4)
        if kind in ("drop", "drop2", "outro", "build", "intro") and not (kind == "intro" and i == 0):
            P.pattern("drums", K, "X...X...X...X...", b, 0.95 * (0.8 if kind == "intro" else 1), kick=True)
        if kind in ("drop", "drop2", "outro", "build"):
            P.pattern("drums", OH, "..x...x...x...x.", b, 0.28, pan=0.3)
            P.pattern("drums", H, "o.g.o.g.o.g.o.g.", b, 0.22, pan=-0.3)
        if kind in ("intro",) and i >= 1:
            P.pattern("drums", H, "..g...g...g...g.", b, 0.25)
        if kind in ("drop", "drop2", "breakdown"):
            P.pattern("drums", RIM, euclid(5, 16, r2), b, 0.4, pan=-0.45)
            P.pattern("drums", TK, euclid(7, 16, r1 + 3, "o"), b, 0.5, pan=0.45)
        if kind == "drop2" or (kind == "drop" and i % 2 == 1):
            P.pattern("drums", CL, "............x...", b, 0.4)
        if kind == "drop2":  # sequenced mono line on the scale
            for k, ch in enumerate(acid):
                if ch == "x":
                    off = motif_notes[(k * 3 + b) % len(motif_notes)]
                    m = P.scale_pitch(b, off, 3)
                    P.put("lead", L.v_sawbass(float(mtof(m)), ns(P.beat / 4 * 0.9), 3200, 260, 0.07, 3.2, 2.2), P.ts(b, k), 0.5 * (1 if k % 4 == 0 else 0.7), pan=0.1)
        if kind == "build" and i == n - 1:
            P.roll("drums", CL, b, 4, 15, 10, 0.3, 0.8)
    transitions(P, riser=dict(f0=500.0, f1=14000.0, tone=None, curve=2.6, q=2.2, gain=0.5), boom_g=0.7, crash_g=0.3, boom_args=(1.0, 110.0, 40.0),
                button=lambda P_, te: chord_button(P_, te, None, 0.6, length=1.6))
    return mixset(rev=dict(harmony=(2.4, 0.3, 0.02, 5000), lead=(1.4, 0.2, 0.01, 6000), drums=(0.5, 0.1, 0.004, 6000), fx=(2.0, 0.22, 0.012, 7000)),
                  echo=dict(harmony=(P.beat * 0.75, 0.6, 0.45, 3000), lead=(P.beat * 0.75, 0.4, 0.3, 3500)), pump=(0.4, 0.16), sat=1.4, carve=3.0,
                  lvl=dict(drums=-4, bass=-6, harmony=-4, lead=-5, fx=-8))
