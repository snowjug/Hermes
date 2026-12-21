"""synth_sfx_kits: batch 2 of the sound library, the "sound of the world" kits of the eight pieces (see analysis/SOUND.md). Original synthesis only
(numpy/scipy), seeded per name and take like the rest of the library; every function is fn(rng, k) -> mono array, registered with @sfx.

deep sea (DeskDive video)   pressure_creak hull_knock bubble_stream bubble_burst air_escape descent_whoosh deep_ping sonar_return
split-flap / station        flap_cascade flap_row station_chime printer_feed thunk_stamp
VHS / tape (Argus video)    vhs_tracking tape_hiss vcr_clunk static_burst
lens / slide (Argus Short)  focus_whirr lens_clink slide_click macro_tick
glass (Liquid Glass)        glass_chime_low glass_chime_mid glass_chime_high glass_cascade refraction_swoosh soft_tap foil_crinkle
voxel (Cloud Lab video)     voxel_place voxel_stack block_thud block_break arp_pickup
paper (Cloud Lab Short)     paper_rustle paper_fold scissor_snip page_turn
library (Magnitude video)   desk_bell book_knock page_flick pencil_tick
KITS (bottom): which sounds, old and new, belong to which look; make_sfx.py writes it into sfx_catalog.json under "kits".
"""
from __future__ import annotations

import numpy as np

import synth_lib as L
from synth_lib import SR, ns, tt
from synth_sfx import sfx, nz, bpn, place, add, ring, wet, _loop, _flap


def _fall(u: np.ndarray, tau: float) -> np.ndarray:
    return np.exp(-u / tau)


def _chirp(f0: float, f1: float, n: int) -> np.ndarray:
    """A sine gliding linearly from f0 to f1 over n samples."""
    return np.sin(L.TAU * np.cumsum(np.linspace(f0, f1, n)) / SR)


# ------------------------------------------------------------------ deep sea
@sfx("pressure_creak", "mechanical", "raw", -26, "hull creak under pressure, 1.8 s: a falling groan with stick-slip judder (deep sea)", takes=3)
def pressure_creak(r, k):
    n = ns(1.8)
    t = tt(n)
    f = (170 + 40 * k) * np.exp(-0.7 * t / 1.8) * (1 + 0.03 * np.sin(L.TAU * 6.5 * t))
    slip = 0.5 + 0.5 * np.sin(L.TAU * (17 + 7 * r.uniform()) * t + r.uniform(0, 6)) ** 3
    x = L.bp(L.saw(f, n), 220, 1500, 2) * slip + 0.5 * L.lp(nz(r, n), 400, 2) * (0.4 + 0.6 * slip)
    return x * np.sin(np.pi * t / 1.8) ** 1.5


@sfx("hull_knock", "hit", "onset", -20, "a dull metallic knock on the hull, 0.6 s, with a watery tail", takes=3)
def hull_knock(r, k):
    n = ns(0.6)
    t = tt(n)
    x = (np.sin(L.TAU * (150 + 25 * k) * t) * _fall(t, 0.06) + 0.6 * np.sin(L.TAU * (362 + 40 * k) * t) * _fall(t, 0.045) + 0.35 * np.sin(L.TAU * 811 * t) * _fall(t, 0.03))
    x = x * np.minimum(1, t / 0.0006) + 0.3 * bpn(r, n, 800, 3000, 1) * _fall(t, 0.004)
    return wet(x, 1.6, 0.5, 17 + k)


@sfx("bubble_stream", "body", "raw", -26, "a stream of bubbles rising and thinning out, 1.6 s (breathing gear, a vent)", takes=3)
def bubble_stream(r, k):
    n = ns(1.6)
    x = np.zeros(n)
    t = 0.0
    while t < 1.45:
        f0 = 350 + 1300 * r.uniform() ** 2
        m = ns(0.04 + 0.05 * r.uniform())
        u = tt(m)
        b = _chirp(f0, f0 * 2.0, m) * _fall(u, 0.018) * np.minimum(1, u / 0.002)
        place(x, b, t, 0.3 + 0.7 * r.uniform())
        t += (0.012 + 0.05 * r.uniform()) * (1 + 1.2 * t)
    return L.lp(L.hp(x, 200, 1), 6000, 1)


@sfx("bubble_burst", "ui", "onset", -22, "one big bubble glugging up and a spray of small ones, 0.8 s", takes=3)
def bubble_burst(r, k):
    n = ns(0.8)
    x = np.zeros(n)
    m = ns(0.14)
    u = tt(m)
    place(x, _chirp(160 + 30 * k, 520 + 60 * k, m) * _fall(u, 0.05) * np.minimum(1, u / 0.003), 0.0)
    t = 0.07
    for i in range(14):
        mm = ns(0.03 + 0.03 * r.uniform())
        f0 = 500 + 1800 * r.uniform()
        place(x, _chirp(f0, f0 * 2.2, mm) * _fall(tt(mm), 0.012) * np.minimum(1, tt(mm) / 0.002), t, 0.5 * np.exp(-i / 8) * (0.5 + 0.5 * r.uniform()))
        t += 0.02 + 0.03 * r.uniform()
    return x


@sfx("air_escape", "whoosh", "raw", -24, "air escaping a valve, 1.4 s: a pop, then a hiss that falls in pitch and dies", takes=3)
def air_escape(r, k):
    n = ns(1.4)
    t = tt(n)
    hiss = L.sweep(nz(r, n), L.expcurve(n, 7500 - 600 * k, 2200, 1.0), 1.2, "bp", 96) * _fall(t, 0.5) * np.minimum(1, t / 0.01)
    return hiss + 0.8 * np.sin(L.TAU * 140 * t) * _fall(t, 0.025) + 0.3 * bpn(r, n, 3000, 9000, 1) * _fall(t, 0.05)


@sfx("descent_whoosh", "whoosh", "raw", -22, "descent: a long falling whoosh with a sub swell and a squeeze of pressure, 2.6 s", takes=2)
def descent_whoosh(r, k):
    n = ns(2.6)
    t = tt(n)
    u = t / 2.6
    body = L.sweep(nz(r, n), L.expcurve(n, 3200, 160, 1.0), 1.4, "bp", 96) * np.sin(np.pi * np.minimum(1, u * 1.15) ** 0.8) ** 1.2
    sub = np.sin(L.TAU * np.cumsum(70 * (1 - 0.35 * u)) / SR) * np.sin(np.pi * u) ** 2 * 0.8
    return body + sub


@sfx("deep_ping", "scan", "onset", -22, "a deep sonar ping, 3.2 s: a low pure tone, a long watery tail and a faint echo returning", takes=3)
def deep_ping(r, k):
    n = ns(3.2)
    t = tt(n)
    f = (820 + 50 * k) * (1 - 0.01 * (1 - np.exp(-t / 0.25)))
    x = np.sin(L.TAU * np.cumsum(f) / SR) * _fall(t, 0.35) * np.minimum(1, t / 0.004) + 0.18 * np.sin(L.TAU * np.cumsum(2 * f) / SR) * _fall(t, 0.18)
    echo = np.zeros(n)
    place(echo, 0.22 * L.lp(x[: ns(1.4)], 1500, 2), 1.15 + 0.1 * k)
    return wet(x + echo, 3.0, 0.6, 21 + k)


@sfx("sonar_return", "scan", "onset", -26, "a sonar echo coming back: a soft muffled ping with a slow swell, 2.4 s", takes=3)
def sonar_return(r, k):
    n = ns(2.4)
    t = tt(n)
    x = np.sin(L.TAU * (1100 + 60 * k) * t) * (1 - np.exp(-t / 0.012)) * _fall(t, 0.4)
    return wet(L.lp(x, 2500, 2), 2.5, 0.7, 25 + k)


# ------------------------------------------------------------------ split-flap board and station
@sfx("flap_cascade", "splitflap", "raw", -30, "a whole board of split-flaps clattering, 1.6 s: three rows overlap, speed up, then settle with heavy last clacks", takes=3)
def flap_cascade(r, k):
    n = ns(1.6)
    x = np.zeros(n)
    for row in range(3):
        t = 0.05 * row
        while t < 1.35:
            u = t / 1.35
            place(x, _flap(r, 1.0, 0.5 + 0.5 * np.sin(np.pi * min(1.0, u * 1.05))), t)
            t += (0.022 + 0.03 * u ** 2) * (0.7 + 0.6 * r.uniform())
    for j, tc in enumerate((1.38, 1.46, 1.54)):
        place(x, 0.8 * L.wood(850 - 90 * j, 0.02), tc)
    return x


@sfx("flap_row", "splitflap", "raw", -30, "one row of ten flaps slowing down, 1.1 s (a single line of the board changing)", takes=3)
def flap_row(r, k):
    n = ns(1.1)
    x = np.zeros(n)
    t = 0.0
    for i in range(10):
        place(x, _flap(r, 1.0, 1.0 - 0.04 * i), t)
        t += 0.035 + 0.012 * i * (0.7 + 0.6 * r.uniform())
    place(x, 0.8 * L.wood(800, 0.02), t + 0.02)
    return x


@sfx("station_chime", "ui", "onset", -20, "a station announcement chime, 2.4 s: a soft three-note ding-dong-ding with an airy room", takes=3)
def station_chime(r, k):
    x = np.zeros(ns(2.4))
    seq = ((659.3, 523.3, 784.0), (587.3, 440.0, 740.0), (698.5, 523.3, 880.0))[k % 3]
    for i, f in enumerate(seq):
        place(x, ring(f, 1.6, 0.7, ((1.0, 1.0), (2.0, 0.25), (3.0, 0.12), (4.1, 0.05))), 0.42 * i, 1.0 - 0.12 * i)
    return wet(x, 1.8, 0.4, 31 + k)


@sfx("printer_feed", "mechanical", "raw", -26, "a dot-matrix printer printing a line and feeding paper, 1.4 s: a ratchet buzz and a carriage sweep", takes=2)
def printer_feed(r, k):
    n = ns(1.4)
    t = tt(n)
    x = np.zeros(n)
    for i in range(14):
        m = ns(0.07)
        u = tt(m)
        buzz = np.sign(np.sin(L.TAU * (95 + 8 * i) * u)) * L.bp(nz(r, m), 1200, 4200, 1) * 2.0
        place(x, L.bp(buzz, 900, 5000, 1) * np.sin(np.pi * u / u[-1]), 0.06 + i * 0.085, 0.8)
    x += 0.12 * np.sin(L.TAU * np.cumsum(220 + 700 * (t / 1.4)) / SR) * np.sin(np.pi * t / 1.4) ** 2
    for j in range(5):
        m = ns(0.012)
        place(x, 0.7 * bpn(r, m, 1500, 6000, 1) * _fall(tt(m), 0.003), 1.15 + 0.045 * j)
    return x


@sfx("thunk_stamp", "hit", "onset", -17, "a dry office stamp thunk, 0.45 s: a hollow knock, a click and a paper tap (receipts, approvals)", takes=3)
def thunk_stamp(r, k):
    n = ns(0.45)
    t = tt(n)
    x = np.sin(L.TAU * np.cumsum(120 * (1 + 0.8 * np.exp(-t / 0.02)) + 20 * k) / SR) * _fall(t, 0.07)
    x += 0.5 * bpn(r, n, 600, 4000, 1) * _fall(t, 0.012) + 0.35 * np.sin(L.TAU * 1900 * t) * _fall(t, 0.004)
    m = ns(0.06)
    place(x, 0.3 * bpn(r, m, 1500, 6000, 1) * _fall(tt(m), 0.02), 0.045)
    return x


# ------------------------------------------------------------------ VHS and tape
@sfx("vhs_tracking", "glitch", "raw", -24, "VHS tracking error, 1.6 s: a warbling band of noise that rolls through, head buzz and sync dropouts", takes=3)
def vhs_tracking(r, k):
    n = ns(1.6)
    t = tt(n)
    roll = (0.5 + 0.5 * np.sin(L.TAU * (2.2 + 0.8 * k) * t)) ** 2
    x = L.bp(nz(r, n), 1500, 7000, 1) * roll * 0.9
    x += 0.5 * np.sign(np.sin(L.TAU * 59.5 * t)) * L.lp(nz(r, n), 900, 1) * (0.3 + 0.7 * roll)
    gate = (np.sin(L.TAU * 9 * t + r.uniform(0, 6)) > -0.6).astype(float)
    drop = np.ones(n)
    for _ in range(5):
        a = int(r.uniform(0.05, 1.5) * SR)
        drop[a: a + ns(0.012 + 0.03 * r.uniform())] = 0.0
    return L.lp(x * gate * drop, 9000, 1) * np.minimum(1, t / 0.02)


@sfx("tape_hiss", "bed", "raw", -40, "tape hiss bed: a soft high-passed hiss with a slow flutter; loops seamlessly, 6 s", takes=2, loop=True)
def tape_hiss(r, k):
    n = ns(6.25)
    t = tt(n)
    x = L.hp(L.lp(nz(r, n), 11000, 1), 1800, 1) * (0.85 + 0.15 * np.sin(L.TAU * 0.4 * t)) + 0.15 * L.lp(nz(r, n), 200, 1)
    return _loop(x)


@sfx("vcr_clunk", "hit", "onset", -20, "a VCR button clunk, 0.4 s: a low mechanical thud, a plastic click and a small spring rattle", takes=3)
def vcr_clunk(r, k):
    n = ns(0.4)
    t = tt(n)
    x = np.sin(L.TAU * (95 + 10 * k) * t) * _fall(t, 0.045) + 0.5 * bpn(r, n, 300, 2500, 1) * _fall(t, 0.02)
    m = ns(0.02)
    place(x, 0.6 * bpn(r, m, 2500, 8000, 1) * _fall(tt(m), 0.003), 0.055)
    m = ns(0.12)
    place(x, 0.2 * np.sin(L.TAU * 1450 * tt(m)) * _fall(tt(m), 0.03), 0.07)
    return x


@sfx("static_burst", "glitch", "raw", -24, "TV static, 0.7 s: a burst of white noise with a mains hum and a rolling crackle that dies away", takes=3)
def static_burst(r, k):
    n = ns(0.7)
    t = tt(n)
    x = nz(r, n) * _fall(t, 0.25) * np.minimum(1, t / 0.003) * (0.7 + 0.3 * (r.uniform(size=n) > 0.5))
    return L.bp(x, 400, 9000, 1) + 0.25 * np.sin(L.TAU * 60 * t) * _fall(t, 0.3)


# ------------------------------------------------------------------ lens, slide and macro
@sfx("focus_whirr", "mechanical", "raw", -26, "a lens focus motor, 0.9 s: a small servo whirr that glides up and settles with a tick", takes=3)
def focus_whirr(r, k):
    n = ns(0.9)
    t = tt(n)
    f = 380 * (1 + 2.3 * (1 - np.exp(-t / 0.12))) * (1 + 0.02 * k)
    cutoff = np.exp(-np.maximum(t - 0.55, 0) / 0.08)
    x = (L.saw(f, n) * 0.5 + np.sin(L.TAU * np.cumsum(f * 3.01) / SR) * 0.25) * np.minimum(1, t / 0.01) * cutoff
    x = L.bp(x, 300, 5000, 1) + 0.12 * bpn(r, n, 2000, 7000, 1) * cutoff
    place(x, 0.8 * L.wood(1500, 0.006), 0.62)
    return x


@sfx("lens_clink", "ui", "onset", -22, "glass lens clink, 0.6 s: a bright inharmonic tap with a short ring", takes=3)
def lens_clink(r, k):
    t = tt(ns(0.6))
    x = sum(a * np.sin(L.TAU * f * (1 + 0.01 * k) * t) * _fall(t, d) for f, a, d in ((3150, 1.0, 0.12), (5080, 0.7, 0.07), (7620, 0.5, 0.04), (1270, 0.3, 0.2)))
    return (x + 0.4 * bpn(r, len(t), 4000, 12000, 1) * _fall(t, 0.002)) * np.minimum(1, t / 0.0005)


@sfx("slide_click", "mechanical", "onset", -22, "slide projector advance, 0.35 s: a clack, a slider shuffle and a second click as the slide drops", takes=3)
def slide_click(r, k):
    x = np.zeros(ns(0.35))
    m, m2 = ns(0.03), ns(0.05)
    place(x, add(0.9 * bpn(r, m, 500, 4500, 1) * _fall(tt(m), 0.006), 0.7 * np.sin(L.TAU * 210 * tt(m2)) * _fall(tt(m2), 0.015)), 0.0)
    m = ns(0.14)
    place(x, 0.3 * bpn(r, m, 1500, 7000, 1) * np.sin(np.pi * np.arange(m) / m), 0.05)
    m = ns(0.025)
    place(x, add(0.7 * bpn(r, m, 800, 5000, 1) * _fall(tt(m), 0.005), 0.5 * L.wood(1100, 0.01)), 0.2 + 0.01 * k)
    return x


@sfx("macro_tick", "clock", "onset", -25, "a tiny watch-movement tick, 0.12 s, for close-up shots", takes=3)
def macro_tick(r, k):
    t = tt(ns(0.12))
    return 0.8 * np.sin(L.TAU * (4100 + 250 * k) * t) * _fall(t, 0.006) + 0.5 * np.sin(L.TAU * 2300 * t) * _fall(t, 0.012) + 0.4 * bpn(r, len(t), 3000, 9000, 1) * _fall(t, 0.0015)


# ------------------------------------------------------------------ glass
def _glass(f: float, dur: float, tau: float) -> np.ndarray:
    """A glass bowl: partials at 1, 2.32, 4.25 and 6.63 with their own decays and a slow beating between two copies of each."""
    t = tt(ns(dur))
    parts = ((1.0, 1.0, 1.0), (2.32, 0.45, 0.7), (4.25, 0.25, 0.5), (6.63, 0.12, 0.35))
    x = sum(a * (np.sin(L.TAU * f * p * t) + np.sin(L.TAU * (f * p + 0.9 + 0.3 * i) * t)) * 0.5 * _fall(t, tau * d) for i, (p, a, d) in enumerate(parts))
    return x * np.minimum(1, t / 0.0015)


@sfx("glass_chime_low", "ui", "onset", -22, "a glass bowl chime, low (about A5), 2.4 s, with a slow beating shimmer", takes=3)
def glass_chime_low(r, k):
    return wet(_glass((880.0, 987.8, 783.99)[k % 3], 2.4, 0.9), 1.8, 0.35, 41 + k)


@sfx("glass_chime_mid", "ui", "onset", -22, "a glass bowl chime, middle (about D6), 2.2 s", takes=3)
def glass_chime_mid(r, k):
    return wet(_glass((1174.7, 1318.5, 1046.5)[k % 3], 2.2, 0.8), 1.8, 0.35, 44 + k)


@sfx("glass_chime_high", "ui", "onset", -23, "a glass bowl chime, high (about G6), 2.0 s", takes=3)
def glass_chime_high(r, k):
    return wet(_glass((1568.0, 1760.0, 1396.9)[k % 3], 2.0, 0.7), 1.8, 0.35, 47 + k)


@sfx("glass_cascade", "ui", "raw", -24, "six glass notes tumbling downward, 1.8 s (a glass UI settling)", takes=3)
def glass_cascade(r, k):
    x = np.zeros(ns(1.8))
    for i, f in enumerate((2093.0, 1760.0, 1568.0, 1318.5, 1174.7, 987.8)):
        place(x, _glass(f * (1.0, 1.122, 0.891)[k % 3], 1.0, 0.5), 0.09 * i + 0.01 * r.uniform(), 1.0 - 0.09 * i)
    return wet(x, 2.0, 0.35, 50 + k)


@sfx("refraction_swoosh", "whoosh", "peak", -24, "a glassy refraction swoosh, 1.0 s: bright air that bends upward with a shimmering comb and a high glint", takes=3)
def refraction_swoosh(r, k):
    n = ns(1.0)
    t = tt(n)
    air = L.sweep(nz(r, n), L.expcurve(n, 1800, 9500, 1.0), 2.0, "bp", 96) * np.sin(np.pi * t) ** 2
    d = ns(0.004 + 0.001 * k)
    comb = air + 0.8 * np.concatenate([np.zeros(d), air[: n - d]])
    glint = np.sin(L.TAU * np.cumsum(L.expcurve(n, 2600, 6200, 1.0)) / SR) * np.sin(np.pi * np.clip((t - 0.25) / 0.6, 0, 1)) ** 2 * 0.25
    return comb + glint


@sfx("soft_tap", "ui", "onset", -24, "a soft fingertip tap on glass, 0.15 s", takes=3)
def soft_tap(r, k):
    t = tt(ns(0.15))
    return 0.8 * np.sin(L.TAU * (950 + 90 * k) * t) * _fall(t, 0.012) + 0.5 * bpn(r, len(t), 800, 5000, 1) * _fall(t, 0.004) + 0.2 * np.sin(L.TAU * 2400 * t) * _fall(t, 0.02)


@sfx("foil_crinkle", "paper", "raw", -24, "foil crinkling in a hand, 1.0 s: bright crackles in bursts with a metallic sheen", takes=3)
def foil_crinkle(r, k):
    n = ns(1.0)
    x = np.zeros(n)
    t = 0.0
    while t < 0.9:
        m = ns(0.004 + 0.012 * r.uniform())
        place(x, bpn(r, m, 3000, 11000, 1) * _fall(tt(m), 0.002 + 0.004 * r.uniform()), t, 0.4 + 0.6 * r.uniform())
        t += 0.004 + 0.03 * r.uniform() ** 2
    env = 0.5 + 0.5 * np.sin(L.TAU * (2.0 + k) * tt(n) + 1.0) ** 2
    return x * env + 0.1 * L.bp(nz(r, n), 5000, 9000, 1) * env


# ------------------------------------------------------------------ voxel and arcade
@sfx("voxel_place", "arcade", "onset", -22, "a voxel block placed: a short square blip that steps up, a tiny knock under it, 0.16 s", takes=3)
def voxel_place(r, k):
    n = ns(0.16)
    t = tt(n)
    f = (330.0, 392.0, 440.0)[k % 3] * np.where(t < 0.045, 1.0, 1.5)
    x = L.bitcrush(L.pulse(f, n, 0.25), 6) * _fall(t, 0.07) * 0.8 + 0.6 * np.sin(L.TAU * 95 * t) * _fall(t, 0.03)
    return x * np.minimum(1, t / 0.001)


@sfx("voxel_stack", "arcade", "raw", -23, "four blocks placed in a quick rising run, 0.8 s (building, stacking)", takes=2)
def voxel_stack(r, k):
    x = np.zeros(ns(0.8))
    for i, f in enumerate((262.0, 330.0, 392.0, 523.0)):
        m = ns(0.14)
        u = tt(m)
        place(x, L.bitcrush(L.pulse(f * (1 + 0.5 * (u > 0.04)), m, 0.25), 6) * _fall(u, 0.07) + 0.5 * np.sin(L.TAU * 90 * u) * _fall(u, 0.03), 0.16 * i + 0.005 * k, 0.8 + 0.07 * i)
    return x


@sfx("block_thud", "hit", "onset", -17, "a heavy voxel block landing, 0.45 s: a low stone knock with a dry crunch", takes=3)
def block_thud(r, k):
    n = ns(0.45)
    t = tt(n)
    x = np.sin(L.TAU * np.cumsum(110 * np.exp(-t / 0.08) + 48 + 6 * k) / SR) * _fall(t, 0.11)
    x += 0.6 * L.lp(nz(r, n), 1400, 2) * _fall(t, 0.02) + 0.25 * bpn(r, n, 1500, 5000, 1) * _fall(t, 0.008)
    return L.sat(x, 1.4)


@sfx("block_break", "mechanical", "onset", -22, "a voxel block breaking, 0.6 s: a crunch, then little pieces tumbling", takes=3)
def block_break(r, k):
    x = np.zeros(ns(0.6))
    m = ns(0.12)
    place(x, add(bpn(r, m, 300, 5000, 1) * _fall(tt(m), 0.03), 0.7 * np.sin(L.TAU * 140 * tt(m)) * _fall(tt(m), 0.04)), 0.0)
    t = 0.05
    for i in range(12):
        place(x, L.wood(600 + 2400 * r.uniform(), 0.004 + 0.008 * r.uniform()), t, 0.7 * np.exp(-i / 6))
        t += 0.02 + 0.035 * r.uniform()
    return x


@sfx("arp_pickup", "arcade", "onset", -21, "a quick arpeggio pickup, 0.6 s: five rising square notes with a short echo", takes=3)
def arp_pickup(r, k):
    n = ns(0.6)
    x = np.zeros(n)
    base = (523.25, 587.33, 659.25)[k % 3]
    for i, ratio in enumerate((1.0, 1.2599, 1.4983, 2.0, 2.5198)):
        place(x, L.v_chip(base * ratio, ns(0.12), 0.25, 0, 0.07), 0.055 * i)
    d = ns(0.11)
    return x + 0.35 * np.concatenate([np.zeros(d), x[: n - d]])


# ------------------------------------------------------------------ paper
@sfx("paper_rustle", "paper", "raw", -26, "paper rustling softly, 1.3 s: low-level swishes and tiny crackles (a hand moving over sheets)", takes=3)
def paper_rustle(r, k):
    n = ns(1.3)
    env = np.zeros(n)
    for _ in range(7):
        a = ns(r.uniform(0, 1.1))
        m = min(ns(r.uniform(0.08, 0.25)), n - a)
        env[a: a + m] += np.sin(np.pi * np.arange(m) / max(1, m)) ** 2 * r.uniform(0.4, 1.0)
    x = L.bp(nz(r, n), 2200, 8500, 1) * env
    crack = (r.uniform(size=n) > 0.9985) * r.uniform(0.3, 1.0, n)
    return x + 0.5 * L.hp(np.convolve(crack, np.exp(-np.arange(60) / 9.0), mode="same"), 2500, 1) * (env > 0.1)


@sfx("paper_fold", "paper", "peak", -22, "a sheet folded in half, 0.55 s: a swish, then a crisp crease (the crease is the loudest point and lands on the cue)", takes=3)
def paper_fold(r, k):
    x = np.zeros(ns(0.55))
    m = ns(0.22)
    place(x, 0.25 * L.sweep(nz(r, m), L.expcurve(m, 1500, 5200), 1.1, "bp", 96) * np.sin(np.pi * np.arange(m) / m) ** 1.3, 0.0)
    m = ns(0.05)
    place(x, add(2.2 * bpn(r, m, 1800, 8000, 1) * _fall(tt(m), 0.012), 0.8 * np.sin(L.TAU * 300 * tt(m)) * _fall(tt(m), 0.02)), 0.22)
    m = ns(0.12)
    place(x, 0.5 * bpn(r, m, 2500, 9000, 1) * _fall(tt(m), 0.03), 0.29 + 0.01 * k)
    return x


@sfx("scissor_snip", "paper", "onset", -22, "scissors snipping, 0.3 s: two quick metallic snicks", takes=3)
def scissor_snip(r, k):
    x = np.zeros(ns(0.3))
    for i, t0 in enumerate((0.0, 0.11 + 0.01 * k)):
        m = ns(0.08)
        u = tt(m)
        s = bpn(r, m, 3500, 12000, 1) * _fall(u, 0.006) + 0.5 * np.sin(L.TAU * (5200 + 400 * i) * u) * _fall(u, 0.012) + 0.3 * np.sin(L.TAU * 2300 * u) * _fall(u, 0.02)
        place(x, s, t0, 1.0 - 0.15 * i)
    return x


@sfx("page_turn", "paper", "peak", -22, "a page turning over, 0.8 s: a soft swell, the page lifting and a gentle flap as it lands", takes=3)
def page_turn(r, k):
    x = np.zeros(ns(0.8))
    m = ns(0.5)
    place(x, L.sweep(nz(r, m), L.expcurve(m, 900, 4800 + 300 * k), 1.0, "bp", 96) * np.sin(np.pi * np.arange(m) / m) ** 1.6, 0.0)
    m = ns(0.12)
    place(x, 0.7 * bpn(r, m, 300, 3000, 1) * _fall(tt(m), 0.03), 0.5)
    return x


# ------------------------------------------------------------------ library (Magnitude video): a night reading room
@sfx("desk_bell", "ui", "onset", -22, "a brass desk bell, 1.6 s: a bright strike with a short click, a clear tone with an octave and two inharmonic partials and a slow shimmer; takes F6, A6, C7 (use rate for the other notes of F major)", takes=3)
def desk_bell(r, k):
    f = (1396.9, 1760.0, 2093.0)[k % 3]
    n = ns(1.6)
    t = tt(n)
    x = np.zeros(n)
    for i, (p, a, d) in enumerate(((1.0, 1.0, 1.0), (2.0, 0.42, 0.62), (2.76, 0.30, 0.42), (5.4, 0.12, 0.25))):
        ph = L.TAU * np.cumsum(f * p * (1 + 0.010 * np.exp(-t / 0.006))) / SR       # the clapper pushes the pitch up for a few ms
        x += a * 0.5 * (np.sin(ph) + np.sin(ph * (1 + 0.0009 * (1 + i)))) * _fall(t, 0.38 * d)   # two slightly detuned copies: a slow beating shimmer
    x += 0.3 * bpn(r, n, 2500, 9000, 1) * _fall(t, 0.0025)
    return x * np.minimum(1, t / 0.0008)


@sfx("book_knock", "hit", "onset", -19, "a knock on a book spine or a wooden desk, 0.3 s: a damped wooden tone, the desk under it and a dry contact tick; takes at about 175, 215 and 262 Hz", takes=3)
def book_knock(r, k):
    f = (175.0, 215.0, 262.0)[k % 3]
    n = ns(0.3)
    t = tt(n)
    x = np.sin(L.TAU * np.cumsum(f * (1 + 0.16 * np.exp(-t / 0.012))) / SR) * _fall(t, 0.05)          # the pitch falls a little in the first 20 ms
    x += 0.8 * np.sin(L.TAU * f * 2.3 * t) * _fall(t, 0.03) + 0.35 * np.sin(L.TAU * f * 4.1 * t) * _fall(t, 0.016) + 0.35 * np.sin(L.TAU * 78 * t) * _fall(t, 0.045)
    x += 1.3 * bpn(r, n, 600, 3500, 1) * _fall(t, 0.003)
    return x * np.minimum(1, t / 0.0004)


@sfx("page_flick", "paper", "onset", -23, "a page flicked open, 0.28 s: a crisp flap and a short falling swish", takes=3)
def page_flick(r, k):
    n = ns(0.28)
    t = tt(n)
    flap = 1.2 * bpn(r, n, 1200, 6500, 1) * _fall(t, 0.006)
    swish = 0.5 * L.sweep(nz(r, n), L.expcurve(n, 7000, 1800 + 150 * k, 1.0), 1.0, "bp", 96) * np.sin(np.pi * np.clip(t / 0.2, 0, 1)) ** 0.8 * _fall(t, 0.07)
    return flap + swish


@sfx("pencil_tick", "ui", "onset", -26, "a pencil tick on paper, 0.07 s: a bright woody tick (a check mark drawn on a slip)", takes=3)
def pencil_tick(r, k):
    n = ns(0.07)
    t = tt(n)
    return 0.9 * np.sin(L.TAU * (2700 + 220 * k) * t) * _fall(t, 0.006) + 0.6 * bpn(r, n, 1800, 7500, 1) * _fall(t, 0.0018) + 0.3 * np.sin(L.TAU * 900 * t) * _fall(t, 0.012)


# ------------------------------------------------------------------ which sounds belong to which look (old and new)
KITS = {
    "deskdive-video": dict(look="DeskDive video: deep-sea sonar", sounds=[
        "sonar_ping", "deep_ping", "sonar_return", "pressure_creak", "hull_knock", "bubble_stream", "bubble_burst", "air_escape", "descent_whoosh", "heartbeat", "rumble",
        "sub_drop", "boom_hit", "whoosh_sub", "rise_long", "downlifter_long", "ui_bubble", "data_stream", "radar_blip", "room_tone"]),
    "deskdive-short": dict(look="DeskDive Short: split-flap board and station", sounds=[
        "flap_cascade", "flap_row", "splitflap_long", "splitflap_short", "splitflap_flap", "station_chime", "printer_feed", "thunk_stamp", "stamp", "heavy_stamp",
        "confirm_chime", "ui_ping", "success_ding", "count_roll", "ticker_tick", "key_enter"]),
    "argus-video": dict(look="Argus video: VHS and tape", sounds=[
        "vhs_tracking", "tape_hiss", "vcr_clunk", "static_burst", "tape_rewind", "tape_stop", "glitch_burst", "glitch_stutter", "power_down", "power_up", "key_enter",
        "mouse_click", "vinyl_crackle"]),
    "argus-short": dict(look="Argus Short: lens, slide and macro", sounds=[
        "focus_whirr", "lens_clink", "slide_click", "macro_tick", "camera_shutter", "stopwatch_click", "ui_tick", "ui_swipe", "whoosh_soft", "card_flip", "paper_slide", "ui_pop"]),
    "liquid-glass": dict(look="Liquid Glass (video and Short): glass", sounds=[
        "glass_chime_low", "glass_chime_mid", "glass_chime_high", "glass_cascade", "refraction_swoosh", "soft_tap", "foil_crinkle", "ui_chime", "ui_ping", "success_ding",
        "confirm_chime", "ui_pop", "ui_swipe", "whoosh_soft", "rise_mid", "rise_tone"]),
    "cloudlab-video": dict(look="Cloud Lab video: voxel and arcade", sounds=[
        "voxel_place", "voxel_stack", "block_thud", "block_break", "arp_pickup", "coin_pickup", "pickup", "level_up", "power_up", "ui_blip", "thump", "impact_small",
        "falling_pieces", "laser_zap"]),
    "cloudlab-short": dict(look="Cloud Lab Short: paper craft", sounds=[
        "paper_rustle", "paper_fold", "scissor_snip", "page_turn", "paper_rip", "paper_flip", "paper_slide", "paper_crumple", "paper_slap", "card_deal", "card_shuffle", "thump"]),
    "magnitude-video": dict(look="Magnitude video: a night reading room (paper, wood, brass, typewriter keys, rubber stamps)", sounds=[
        "desk_bell", "book_knock", "page_flick", "pencil_tick", "page_turn", "paper_slide", "paper_slap", "paper_rustle", "card_deal", "card_shuffle", "key_mech", "ticker_tick",
        "stamp", "heavy_stamp", "thump", "room_tone", "whoosh_soft", "whoosh_long", "rise_short", "rumble", "mouse_click", "ui_blip", "sub_drop", "impact_small"]),
}
