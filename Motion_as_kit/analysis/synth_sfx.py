"""synth_sfx: the sound-effect designs behind make_sfx.py. Every sound is a function fn(rng, k) -> mono float array (take k = 0, 1, 2),
registered with its category, the placement mode analysis/sfx_mix.py should use ("onset" | "peak" | "end" | "raw"), the recommended cue
gain in dB (relative to a take peak-normalised to -1 dBFS, which is what sfx_mix does), and a one-line description.

Original synthesis only (numpy/scipy): noise, filters, oscillators, FM, envelopes. Nothing is sampled.
"""
from __future__ import annotations

import numpy as np

import synth_lib as L
from synth_lib import SR, ns, tt, mtof

REG: dict = {}


def sfx(name: str, cat: str, mode: str, gain: float, desc: str, takes: int = 2, loop: bool = False):
    def deco(fn):
        REG[name] = dict(fn=fn, cat=cat, mode=mode, gain=gain, desc=desc, takes=takes, loop=loop)
        return fn
    return deco


# ------------------------------------------------------------------ helpers
def mono(x):
    return x if x.ndim == 1 else x.mean(axis=0)


def nz(r, n):
    return r.standard_normal(n)


def bpn(r, n, lo, hi, order=2):
    return L.bp(nz(r, n), lo, hi, order)


def place(buf, x, t, g=1.0):
    i = int(round(t * SR))
    m = min(len(x), len(buf) - i)
    if m > 0 and i >= 0:
        buf[i:i + m] += x[:m] * g


def add(*xs):
    """Sum arrays of different lengths (the shorter ones are padded with silence)."""
    out = np.zeros(max(len(x) for x in xs))
    for x in xs:
        out[: len(x)] += x
    return out


def tick(r, dur=0.02, lo=2000.0, hi=8000.0, tau=0.002):
    n = ns(dur)
    return bpn(r, n, lo, hi, 1) * np.exp(-tt(n) / tau)


def ring(f, dur, tau, parts=((1.0, 1.0), (2.76, 0.3), (5.4, 0.1))):
    t = tt(ns(dur))
    return sum(a * np.sin(L.TAU * f * p * t) * np.exp(-t / (tau / (1 + 0.6 * i))) for i, (p, a) in enumerate(parts)) * np.minimum(1, t / 0.0008)


def glide(f0, f1, n, power=1.0):
    return L.expcurve(n, f0, f1, power)


def tone(f, n, shape="sine"):
    return {"sine": L.sine, "saw": L.saw, "tri": L.tri}[shape](f, n) if shape != "pulse" else L.pulse(f, n, 0.25)


def sw_noise(r, dur, f0, f1, q=1.6, power=1.0):
    n = ns(dur)
    return L.sweep(nz(r, n), L.expcurve(n, f0, f1, power), q, "bp", 96)


def bell(f, dur, tau, ratio=2.76):
    return L.v_bell(float(f), ns(dur), tau, ratio)


def wet(x, rt=1.2, amt=0.35, seed=3, send_hp=100.0):
    return mono(L.reverb(x, rt, amt, 0.004, 5000, 0.5, seed, 0.8, send_hp))


# ------------------------------------------------------------------ the ten original sounds (code unchanged, so regenerated files are identical)
def _legacy_sweep(rng, sec, f0, f1, q=2.5, peak=0.5, width=0.28):
    n = int(sec * SR)
    x = rng.uniform(-1, 1, n)
    fc = f0 * (f1 / f0) ** (np.arange(n) / n)
    f = 2 * np.sin(np.pi * np.minimum(fc, SR / 6) / SR)
    low = band = 0.0
    out = np.empty(n)
    qd = 1.0 / q
    for i in range(n):
        low += f[i] * band
        high = x[i] - low - qd * band
        band += f[i] * high
        out[i] = band
    t = np.arange(n) / n
    out = out * np.exp(-((t - peak) / width) ** 2)
    return out / (np.abs(out).max() + 1e-9)


def _adsr(n, attack, tau):
    t = np.arange(n) / SR
    e = np.exp(-t / tau)
    a = max(1, int(attack * SR))
    e[:a] *= np.linspace(0, 1, a)
    return e


def _lbp(x, lo, hi, order=2):
    return L.bp(x, lo, hi, order)


@sfx("whoosh_soft", "whoosh", "peak", -22, "soft airy pass-by, 0.75 s, peak in the middle (cuts and slides)")
def whoosh_soft(rng, k):
    return _legacy_sweep(rng, 0.75, 350 + 60 * k, 2400 - 300 * k, q=1.6, peak=0.5, width=0.26) * 0.9


@sfx("whoosh_fast", "whoosh", "peak", -18, "fast bright whip, 0.42 s (hard cuts, whip pans)")
def whoosh_fast(rng, k):
    return _legacy_sweep(rng, 0.42, 700 + 80 * k, 6200 - 500 * k, q=2.2, peak=0.52, width=0.2)


@sfx("ui_blip", "ui", "onset", -20, "short sine blip with a second harmonic, 0.16 s (a chip lighting up)", takes=2)
def ui_blip(rng, k):
    t = tt(ns(0.16))
    f = (1318.5, 1568.0)[k % 2] * (1 + 0.04 * (1 - np.exp(-t / 0.02)))
    ph = 2 * np.pi * np.cumsum(f) / SR
    return (np.sin(ph) + 0.28 * np.sin(2 * ph) + 0.08 * np.sin(3 * ph)) * _adsr(len(t), 0.002, 0.04)


@sfx("ui_tick", "ui", "onset", -25, "tiny click with a 2.3 kHz ping, 0.06 s (counters, list rows)")
def ui_tick(rng, k):
    t = tt(ns(0.06))
    click = L.hp(rng.uniform(-1, 1, len(t)), 2500) * np.exp(-t / 0.002)
    ping = np.sin(2 * np.pi * (2300 + 300 * k) * t) * np.exp(-t / 0.012)
    return 0.7 * click + 0.6 * ping


@sfx("mouse_click", "ui", "onset", -19, "mouse button down and up, 0.14 s")
def mouse_click(rng, k):
    n = int(0.14 * SR)
    t = np.arange(n) / SR
    down = _lbp(rng.uniform(-1, 1, n), 1800, 6000) * np.exp(-t / 0.003) + 0.9 * np.sin(2 * np.pi * (380 - 30 * k) * t) * np.exp(-t / 0.014)
    up = np.zeros(n)
    s = int(0.075 * SR)
    m = n - s
    tu = np.arange(m) / SR
    up[s:] = 0.45 * (_lbp(rng.uniform(-1, 1, m), 2500, 7000) * np.exp(-tu / 0.0025) + 0.6 * np.sin(2 * np.pi * 520 * tu) * np.exp(-tu / 0.01))
    return down + up


@sfx("key_click", "keyboard", "onset", -26, "single keyboard key strike, 0.09 s", takes=3)
def key_click(rng, k):
    n = int(0.09 * SR)
    t = np.arange(n) / SR
    top = _lbp(rng.uniform(-1, 1, n), 1500 + 200 * k, 6500) * np.exp(-t / 0.004)
    thock = np.sin(2 * np.pi * (190 + 25 * k) * t) * np.exp(-t / 0.018)
    return 0.8 * top + 0.9 * thock


@sfx("impact_small", "impact", "onset", -15, "small thump with a snap, 0.5 s (a chip landing)")
def impact_small(rng, k):
    t = tt(ns(0.5))
    f = 55 + 130 * np.exp(-t / 0.05)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (0.11 + 0.02 * k))
    snap = L.lp(rng.uniform(-1, 1, len(t)), 3500) * np.exp(-t / 0.012)
    return body + 0.5 * snap


@sfx("firework_burst", "impact", "onset", -16, "a firework: a short whistle up, a bright bang and crackling sparks, 1.5 s", takes=3)
def firework_burst(r, k):
    n = ns(1.5)
    out = np.zeros(n)
    w = ns(0.22)
    tw = tt(w)
    f = 1100 + 150 * k + 1500 * (tw / 0.22) ** 1.4
    out[:w] += 0.12 * np.sin(2 * np.pi * np.cumsum(f) / SR) * (tw / 0.22) ** 2  # quiet, so the bang is what lands on the cue
    tb = tt(n - w)
    bang = _lbp(r.uniform(-1, 1, len(tb)), 700, 4200) * np.exp(-tb / (0.07 + 0.012 * k))
    body = np.sin(2 * np.pi * np.cumsum(70 + 90 * np.exp(-tb / 0.04)) / SR) * np.exp(-tb / 0.12)
    out[w:] += bang + 0.55 * body
    ticks = (r.uniform(size=len(tb)) < 0.006 * np.exp(-tb / 0.45)) * r.uniform(0.25, 1.0, len(tb)) * r.choice((-1.0, 1.0), len(tb))
    crackle = L.hp(np.convolve(ticks, np.exp(-np.arange(96) / 14.0), mode="full")[: len(tb)], 2200, 1) * (tb > 0.05)
    out[w:] += 0.75 * crackle * np.exp(-tb / 0.7)
    return out


@sfx("firework_big", "impact", "onset", -9, "the biggest firework: the bang with a deep boom and a wide crack under it, no whistle, 1.8 s (a countdown hitting zero)")
def firework_big(r, k):
    out = firework_burst(r, k)[ns(0.22):]
    out = np.pad(out, (0, ns(1.8) - len(out)))
    tb = tt(len(out))
    boom = np.sin(2 * np.pi * np.cumsum(44 + 70 * np.exp(-tb / 0.05)) / SR) * np.exp(-tb / 0.32)
    crack = _lbp(r.uniform(-1, 1, len(tb)), 500, 6000) * np.exp(-tb / 0.1)
    return out + 0.8 * boom + 0.9 * crack


@sfx("stamp", "hit", "onset", -16, "rubber stamp: thump, paper slap and a ring, 0.8 s (VERIFIED, PATCH LOCKED)")
def stamp(rng, k):
    t = tt(ns(0.8))
    f = 38 + 95 * np.exp(-t / 0.07)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.2)
    slap = L.lp(rng.uniform(-1, 1, len(t)), 2800) * np.exp(-t / 0.02)
    rg = sum(a * np.sin(2 * np.pi * fr * (1 + 0.03 * k) * t) * np.exp(-t / d) for fr, a, d in ((523, 0.12, 0.14), (1327, 0.07, 0.1), (2210, 0.04, 0.07)))
    click = L.hp(rng.uniform(-1, 1, len(t)), 3000) * np.exp(-t / 0.0015)
    return body + 0.65 * slap + rg + 0.4 * click


@sfx("confirm_chime", "ui", "onset", -17, "two-note bell chime, 1.2 s (done, confirmed, subscribe)")
def confirm_chime(rng, k):
    t = tt(ns(1.2))
    notes = ((1318.5, 0.0), (1760.0, 0.09)) if k % 2 == 0 else ((1568.0, 0.0), (2093.0, 0.09))
    out = np.zeros(len(t))
    for f0, t0 in notes:
        s = int(t0 * SR)
        tn = t[: len(t) - s]
        b = sum(a * np.sin(2 * np.pi * f0 * p * tn) * np.exp(-tn / d) for p, a, d in ((1.0, 1.0, 0.45), (2.0, 0.35, 0.3), (2.76, 0.18, 0.2), (5.4, 0.08, 0.09)))
        b *= np.minimum(1, tn / 0.002)
        out[s:] += b
    return out


@sfx("scan_sweep", "scan", "raw", -25, "rising scanner sweep with a whistle, 1.7 s (flame graph, a scan bar)")
def scan_sweep(rng, k):
    sec = 1.7
    n = int(sec * SR)
    a = _legacy_sweep(rng, sec, 250, 4200, q=4.0, peak=0.62, width=0.45)
    t = np.arange(n) / SR
    f = 300 * (4200 / 300) ** (t / sec)
    whistle = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.18
    env = np.minimum(1, t / 0.08) * np.minimum(1, (sec - t) / 0.35)
    return (a * 0.8 + whistle) * env


LEGACY = {"whoosh_soft": 1000, "whoosh_fast": 2000, "ui_blip": 3000, "ui_tick": 4000, "mouse_click": 5000, "key_click": 6000, "impact_small": 7000,
          "stamp": 8000, "confirm_chime": 9000, "scan_sweep": 10000}  # seed bases of the first library: same seeds, same files


# ------------------------------------------------------------------ whooshes
@sfx("whoosh_long", "whoosh", "peak", -21, "long cinematic pass-by that rises and falls, 1.6 s (big camera moves)")
def whoosh_long(r, k):
    n = ns(1.6 + 0.1 * k)
    u = np.arange(n) / n
    fc = 260 + (3600 - 400 * k) * np.sin(np.pi * u) ** 2
    x = L.sweep(nz(r, n), fc, 2.0, "bp", 96)
    return x * np.sin(np.pi * u) ** 2.2


@sfx("whoosh_reverse", "whoosh", "end", -21, "reverse whoosh: swells and stops on its end, 0.9 s (into a reveal)")
def whoosh_reverse(r, k):
    n = ns(0.9)
    u = np.arange(n) / n
    x = L.sweep(nz(r, n), L.expcurve(n, 300, 6500 - 500 * k, 1.2), 1.8, "bp", 96)
    return x * u ** 2.4


@sfx("whoosh_doppler", "whoosh", "peak", -21, "pass-by with a falling pitch, 1.2 s (something flies past)")
def whoosh_doppler(r, k):
    n = ns(1.2)
    u = np.arange(n) / n
    fc = 2600 * (0.2 ** (1 / (1 + np.exp(-(u - 0.45) * 9)))) + 300
    x = L.sweep(nz(r, n), fc, 3.0, "bp", 96)
    t = tt(n)
    x += 0.35 * np.sin(L.TAU * np.cumsum(fc * 0.5) / SR) * np.exp(-((u - 0.4) / 0.25) ** 2)
    return x * np.exp(-((u - 0.42 - 0.03 * k) / 0.2) ** 2)


@sfx("whoosh_sub", "whoosh", "peak", -19, "low rumbling whoosh with a sub swell, 0.9 s (heavy objects)")
def whoosh_sub(r, k):
    n = ns(0.9)
    u = np.arange(n) / n
    x = L.sweep(nz(r, n), 90 + 450 * np.sin(np.pi * u) ** 2, 1.5, "lp", 96)
    x += 0.8 * np.sin(L.TAU * np.cumsum(38 + 40 * np.sin(np.pi * u)) / SR) * np.sin(np.pi * u) ** 2
    return x * np.sin(np.pi * u) ** 1.6


# ------------------------------------------------------------------ risers and downlifters (stereo generators folded to mono)
def _riser(dur, f0, f1, seed, tone=None, curve=2.2, q=1.4):
    return mono(L.noise_riser(dur, f0, f1, seed, tone, curve, q))


@sfx("rise_short", "riser", "end", -23, "0.6 s tone-and-noise riser, ends at its loudest (quick builds into a stamp)")
def rise_short(r, k):
    return _riser(0.6, 500 + 100 * k, 9000, 11 + k, (260, 1800), 2.0)


@sfx("rise_mid", "riser", "end", -23, "1.5 s tone-and-noise riser (a reveal)")
def rise_mid(r, k):
    return _riser(1.5, 350 + 60 * k, 9000, 21 + k, (200, 2200), 2.2)


@sfx("rise_long", "riser", "end", -24, "3 s tone-and-noise riser (a section build)")
def rise_long(r, k):
    return _riser(3.0, 200 + 40 * k, 8500, 31 + k, (110, 1600), 2.4)


@sfx("rise_noise", "riser", "end", -25, "2 s noise-only riser with an accelerating flutter")
def rise_noise(r, k):
    x = _riser(2.0, 300, 11000, 41 + k, None, 2.0, 1.2)
    u = np.arange(len(x)) / len(x)
    flutter = 0.65 + 0.35 * np.sin(L.TAU * np.cumsum(5 + 26 * u ** 2) / SR)
    return x * flutter


@sfx("rise_tone", "riser", "end", -24, "1.5 s tone-only riser: stacked glides with vibrato")
def rise_tone(r, k):
    n = ns(1.5)
    u = np.arange(n) / n
    f = L.expcurve(n, 180 + 20 * k, 1450, 1.0) * (1 + 0.006 * np.sin(L.TAU * 6 * tt(n)))
    x = sum(a * L.saw(f * m, n, 0.2 * i) for i, (m, a) in enumerate(((1.0, 0.5), (1.005, 0.4), (2.0, 0.3))))
    x = L.lp(x, 4500, 2) + 0.5 * L.sine(f, n)
    return x * u ** 2.2


@sfx("riser", "riser", "end", -23, "2 s tone-and-noise riser (name used by the original library)")
def riser(r, k):
    return _riser(2.0, 280 + 40 * k, 9500, 51 + k, (150, 1900), 2.2)


@sfx("reverse_suck", "riser", "end", -20, "reverse cymbal and sub that suck into a hit, 0.9 s (name used by the original library)")
def reverse_suck(r, k):
    n = ns(0.9)
    c = L.crash(61 + k, 0.9)[::-1]
    sub = L.sine(L.expcurve(n, 30, 95, 1.0), n) * np.linspace(0, 1, n) ** 2
    return (c[:n] * 0.8 + sub * 0.7) * np.linspace(0, 1, n) ** 1.2


@sfx("downlifter_short", "downlifter", "raw", -24, "0.8 s falling noise and tone, starts on the cue (after an impact)")
def downlifter_short(r, k):
    x = _riser(0.8, 9000, 300 + 40 * k, 71 + k, None, 1.6, 1.4)[::-1].copy()
    n = len(x)
    return x + 0.35 * L.sine(L.expcurve(n, 1500, 200), n) * np.exp(-tt(n) / 0.3)


@sfx("downlifter_long", "downlifter", "raw", -24, "2.5 s falling sweep that fades out (the exhale after a drop)")
def downlifter_long(r, k):
    x = _riser(2.5, 8000, 250, 81 + k, None, 1.5, 1.2)[::-1].copy()
    n = len(x)
    return x + 0.3 * L.sine(L.expcurve(n, 900, 90), n) * np.exp(-tt(n) / 0.9)


# ------------------------------------------------------------------ impacts, booms, hits
@sfx("impact_medium", "impact", "onset", -14, "medium thump with a noise burst and a short room, 0.9 s")
def impact_medium(r, k):
    n = ns(1.0)
    t = tt(n)
    body = np.sin(L.TAU * np.cumsum(38 + (75 + 10 * k) * np.exp(-t / 0.11)) / SR) * np.exp(-t / 0.28)
    burst = L.lp(nz(r, n), 5000) * np.exp(-t / 0.03) * 0.7
    x = L.sat(body * 1.1 + burst, 1.5)
    return x + wet(x, 1.1, 0.25, 5)


@sfx("impact_large", "impact", "onset", -12, "large cinematic impact: boom, noise burst, ring and a long tail, 1.8 s")
def impact_large(r, k):
    n = ns(1.9)
    b = L.boom(1.9, 85 + 6 * k, 28, 91 + k, 0.7)[:n]
    ringing = L.v_bell(138.0 + 4 * k, n, 0.8, 2.1) * 0.15
    x = b + ringing
    return x + wet(x, 2.2, 0.3, 7)


@sfx("sub_drop", "impact", "onset", -16, "pure sub drop: a sine falling from 110 to 28 Hz, 1.4 s")
def sub_drop(r, k):
    n = ns(1.4)
    t = tt(n)
    x = np.sin(L.TAU * np.cumsum(28 + (95 + 10 * k) * np.exp(-t / 0.35)) / SR) * np.exp(-t / 0.7)
    return L.sat(x * 1.3, 1.6)


@sfx("boom_hit", "impact", "onset", -14, "cinematic boom with a rumble tail, 2.4 s (chapter title, big reveal)")
def boom_hit(r, k):
    n = ns(2.4)
    x = L.boom(2.4, 78 + 5 * k, 30, 101 + k, 0.8)
    x = x + 0.4 * L.lp(nz(r, n), 160) * np.exp(-tt(n) / 0.8)
    return x + wet(x, 2.6, 0.25, 9)


@sfx("heavy_stamp", "hit", "onset", -13, "heavy stamp: deep thump, paper slap and a knock, 0.9 s")
def heavy_stamp(r, k):
    n = ns(0.9)
    t = tt(n)
    body = np.sin(L.TAU * np.cumsum(40 + 4 * k + (110 + 25 * k) * np.exp(-t / (0.05 + 0.01 * k))) / SR) * np.exp(-t / (0.2 + 0.04 * k)) * 0.7
    slap = bpn(r, n, 600, 4800) * np.exp(-t / 0.02) * 1.5
    knock = L.wood(310 + 30 * k, 0.04)
    x = body + slap
    x[: len(knock)] += 0.9 * knock
    x[ns(0.012):] += 0.25 * L.lp(nz(r, n - ns(0.012)), 3000) * np.exp(-tt(n - ns(0.012)) / 0.08)
    return L.sat(x, 1.6)


@sfx("paper_slap", "hit", "onset", -20, "flat paper slap on a desk, 0.25 s (a page, a card, a photo landing)")
def paper_slap(r, k):
    n = ns(0.25)
    t = tt(n)
    return bpn(r, n, 1100 + 150 * k, 6500) * np.exp(-t / 0.018) + 0.45 * np.sin(L.TAU * (190 + 20 * k) * t) * np.exp(-t / 0.03)


@sfx("thump", "hit", "onset", -16, "soft low thump, 0.4 s (an object set down)")
def thump(r, k):
    n = ns(0.4)
    t = tt(n)
    return np.sin(L.TAU * np.cumsum(48 + (60 + 8 * k) * np.exp(-t / 0.045)) / SR) * np.exp(-t / 0.11) + 0.25 * L.lp(nz(r, n), 1200) * np.exp(-t / 0.01)


# ------------------------------------------------------------------ UI
@sfx("ui_click", "ui", "onset", -26, "crisp interface click, 0.04 s")
def ui_click(r, k):
    n = ns(0.05)
    t = tt(n)
    return 0.9 * bpn(r, n, 2500, 9000, 1) * np.exp(-t / 0.0015) + 0.6 * np.sin(L.TAU * (1700 + 150 * k) * t) * np.exp(-t / 0.005)


def _toggle(r, k, up):
    n = ns(0.14)
    x = np.zeros(n)
    f1, f2 = (1500, 2300) if up else (2300, 1500)
    place(x, tick(r, 0.04, 2500, 9000, 0.0015) * 0.8 + 0.7 * ring(f1 + 80 * k, 0.04, 0.008, ((1.0, 1.0),)), 0.0)
    place(x, tick(r, 0.06, 2500, 9000, 0.0015) * 0.6 + 0.6 * ring(f2 + 80 * k, 0.06, 0.012, ((1.0, 1.0),)), 0.055)
    return x


@sfx("ui_toggle_on", "ui", "onset", -24, "switch flipped on: two clicks, the second higher, 0.14 s")
def ui_toggle_on(r, k):
    return _toggle(r, k, True)


@sfx("ui_toggle_off", "ui", "onset", -24, "switch flipped off: two clicks, the second lower, 0.14 s")
def ui_toggle_off(r, k):
    return _toggle(r, k, False)


@sfx("ui_ping", "ui", "onset", -22, "clean notification ping with a bell tail, 0.9 s")
def ui_ping(r, k):
    return ring(1760 * (1 + 0.12 * k), 0.9, 0.35, ((1.0, 1.0), (2.76, 0.25), (4.1, 0.08)))


@sfx("ui_chime", "ui", "onset", -19, "three rising bell notes, 1.1 s (all done)", takes=2)
def ui_chime(r, k):
    n = ns(1.2)
    x = np.zeros(n)
    base = (1046.5, 1318.5, 1568.0) if k % 2 == 0 else (1174.7, 1480.0, 1760.0)
    for i, f in enumerate(base):
        place(x, bell(f, 1.0, 0.45, 3.5), 0.085 * i, 1.0 - 0.15 * i)
    return x


@sfx("ui_confirm", "ui", "onset", -19, "two-tone 'got it' blip, rising, 0.5 s")
def ui_confirm(r, k):
    n = ns(0.5)
    x = np.zeros(n)
    f0 = 880 * (1 + 0.1 * k)
    for i, f in enumerate((f0, f0 * 1.5)):
        t = tt(ns(0.3 if i else 0.12))
        place(x, (np.sin(L.TAU * f * t) + 0.3 * np.sin(L.TAU * 2 * f * t)) * np.exp(-t / (0.12 if i else 0.05)) * np.minimum(1, t / 0.004), 0.09 * i)
    return x


@sfx("ui_error", "ui", "onset", -21, "low double buzz, falling, 0.45 s (a failed check)")
def ui_error(r, k):
    n = ns(0.45)
    x = np.zeros(n)
    for i, f in enumerate((220 - 10 * k, 165 - 8 * k)):
        m = ns(0.17)
        t = tt(m)
        b = L.pulse(f, m, 0.5) * (0.6 + 0.4 * np.sin(L.TAU * 32 * t))
        b = L.lp(b, 1800, 2) * np.minimum(1, t / 0.004) * np.minimum(1, (0.17 - t) / 0.02)
        place(x, b, 0.19 * i)
    return x


@sfx("ui_pop", "ui", "onset", -22, "soft pop, a falling sine with a tiny click, 0.12 s")
def ui_pop(r, k):
    n = ns(0.14)
    t = tt(n)
    return np.sin(L.TAU * np.cumsum(180 + (520 + 60 * k) * np.exp(-t / 0.02)) / SR) * np.exp(-t / 0.03) + 0.3 * tick(r, 0.14, 2000, 6000, 0.001)


@sfx("ui_bubble", "ui", "onset", -23, "bubble blooping upward, 0.3 s")
def ui_bubble(r, k):
    n = ns(0.32)
    x = np.zeros(n)
    for j, (t0, f0, g) in enumerate(((0.0, 380 + 40 * k, 1.0), (0.13, 520 + 40 * k, 0.5))):
        m = ns(0.13)
        t = tt(m)
        f = f0 * (1 + 1.6 * (1 - np.exp(-t / 0.03)))
        place(x, np.sin(L.TAU * np.cumsum(f) / SR) * np.exp(-t / 0.045) * np.minimum(1, t / 0.003), t0, g)
    return x


@sfx("ui_swipe", "ui", "peak", -26, "short soft swipe, 0.3 s (a card or panel sliding)")
def ui_swipe(r, k):
    n = ns(0.3)
    u = np.arange(n) / n
    return L.sweep(nz(r, n), 700 + 2900 * u ** 1.4 * (1 + 0.1 * k), 1.4, "bp", 96) * np.sin(np.pi * u) ** 1.5


# ------------------------------------------------------------------ keyboard, counters, clocks
def _key(r, bright=1.0, thock=190.0, release=0.5):
    n = ns(0.12)
    x = np.zeros(n)
    t = tt(n)
    down = 0.8 * bpn(r, n, 1500, 6500 * bright) * np.exp(-t / 0.004) + 0.9 * np.sin(L.TAU * thock * t) * np.exp(-t / 0.018)
    place(x, down, 0.0)
    m = ns(0.04)
    place(x, release * (0.7 * bpn(r, m, 2500, 7500, 1) * np.exp(-tt(m) / 0.0025) + 0.5 * np.sin(L.TAU * 520 * tt(m)) * np.exp(-tt(m) / 0.01)), 0.075)
    return x


@sfx("key_mech", "keyboard", "onset", -26, "mechanical key: click, thock and the release click, 0.12 s", takes=3)
def key_mech(r, k):
    return _key(r, 1.0 + 0.1 * k, 175 + 25 * k)


@sfx("key_burst", "keyboard", "raw", -27, "a burst of typing, 9 uneven key strikes over 1 s")
def key_burst(r, k):
    n = ns(1.1)
    x = np.zeros(n)
    t = 0.02
    for i in range(9):
        place(x, _key(r, 0.9 + 0.3 * r.uniform(), 160 + 60 * r.uniform(), 0.4), t, 0.7 + 0.3 * r.uniform())
        t += 0.06 + 0.09 * r.uniform() ** 1.5 + (0.12 if i in (3, 6) else 0)
    return x


@sfx("key_enter", "keyboard", "onset", -22, "big key (enter or space): deep thock with a spring ring, 0.2 s")
def key_enter(r, k):
    n = ns(0.22)
    t = tt(n)
    return 0.7 * bpn(r, n, 1200, 5000) * np.exp(-t / 0.006) + np.sin(L.TAU * (120 + 15 * k) * t) * np.exp(-t / 0.03) + 0.2 * np.sin(L.TAU * 2900 * t) * np.exp(-t / 0.03)


@sfx("ticker_tick", "counter", "onset", -25, "mechanical counter tick, 0.05 s (a number rolling over)", takes=3)
def ticker_tick(r, k):
    n = ns(0.06)
    t = tt(n)
    return 0.8 * bpn(r, n, 3000, 9000, 1) * np.exp(-t / 0.0018) + 0.7 * np.sin(L.TAU * (1250 + 120 * k) * t) * np.exp(-t / 0.007)


@sfx("count_roll", "counter", "raw", -30, "an odometer roll: ticks that speed up and slow down, 1.2 s")
def count_roll(r, k):
    n = ns(1.3)
    x = np.zeros(n)
    m = 26 + 4 * k
    u = (np.arange(m) + 0.5) / m
    pos = 0.02 + 1.15 * (u - np.sin(2 * np.pi * u) / (2 * np.pi))
    for i, p in enumerate(pos):
        place(x, ticker_tick(r, i % 3), p, 0.6 + 0.4 * np.sin(np.pi * u[i]))
    return x


@sfx("stopwatch_tick", "clock", "onset", -27, "tiny metallic stopwatch tick, 0.05 s", takes=3)
def stopwatch_tick(r, k):
    n = ns(0.06)
    t = tt(n)
    return 0.7 * bpn(r, n, 3500, 9000, 1) * np.exp(-t / 0.0015) + 0.8 * np.sin(L.TAU * (4300 + 200 * k) * t) * np.exp(-t / 0.006)


@sfx("stopwatch_click", "clock", "onset", -22, "stopwatch button: thunk down and click up, 0.14 s")
def stopwatch_click(r, k):
    n = ns(0.16)
    x = np.zeros(n)
    m = ns(0.08)
    tm = tt(m)
    place(x, 0.7 * bpn(r, m, 2000, 7000, 1) * np.exp(-tm / 0.002) + np.sin(L.TAU * (620 - 40 * k) * tm) * np.exp(-tm / 0.012), 0.0)
    place(x, 0.5 * tick(r, 0.05, 3000, 8000, 0.002) + 0.4 * ring(2400, 0.05, 0.008, ((1.0, 1.0),)), 0.085)
    return x


@sfx("tick_tock", "clock", "raw", -26, "one clock tick and tock, 1 s (second hand)")
def tick_tock(r, k):
    n = ns(1.0)
    x = np.zeros(n)
    place(x, 0.8 * tick(r, 0.05, 2500, 8000, 0.002) + 0.7 * ring(2300 + 100 * k, 0.05, 0.008, ((1.0, 1.0),)), 0.0)
    place(x, 0.8 * tick(r, 0.06, 1500, 6000, 0.003) + 0.8 * L.wood(850 - 40 * k, 0.015)[: ns(0.06)], 0.5, 0.9)
    return x


@sfx("heartbeat", "body", "raw", -20, "heartbeat: two lub-dubs, 1.5 s (tension, something alive)")
def heartbeat(r, k):
    n = ns(1.6)
    x = np.zeros(n)
    for beat in range(2):
        for t0, f, g in ((0.0, 62 + 7 * k, 1.0), (0.27 + 0.035 * k, 54 + 5 * k, 0.7)):
            m = ns(0.3)
            t = tt(m)
            b = np.sin(L.TAU * np.cumsum(f * (0.6 + 0.8 * np.exp(-t / 0.05))) / SR) * np.exp(-t / (0.07 + 0.015 * k)) + 0.3 * L.lp(nz(r, m), 400) * np.exp(-t / 0.02)
            place(x, b, 0.05 + (0.78 + 0.06 * k) * beat + t0, g)
    return x


@sfx("rumble", "body", "raw", -26, "low rumble bed with slow swells, 3 s (engines, something huge)")
def rumble(r, k):
    n = ns(3.0)
    t = tt(n)
    x = L.lp(nz(r, n), 110 + 20 * k, 2) * (0.6 + 0.4 * np.sin(L.TAU * 0.7 * t + k))
    x += 0.6 * np.sin(L.TAU * (36 + 3 * k) * t) * (0.7 + 0.3 * np.sin(L.TAU * 0.4 * t))
    return x * np.sin(np.pi * np.minimum(1, np.minimum(t / 0.5, (3.0 - t) / 0.5)) / 2) ** 2


# ------------------------------------------------------------------ sonar, radar, data, power
@sfx("sonar_ping", "scan", "onset", -20, "sonar ping with a long watery tail, 2.2 s")
def sonar_ping(r, k):
    n = ns(2.2)
    t = tt(n)
    f = (1450 + 60 * k) * (1 - 0.012 * (1 - np.exp(-t / 0.2)))
    x = np.sin(L.TAU * np.cumsum(f) / SR) * np.exp(-t / 0.28) + 0.25 * np.sin(L.TAU * np.cumsum(2 * f) / SR) * np.exp(-t / 0.15)
    x *= np.minimum(1, t / 0.004)
    return x + wet(x, 2.0, 0.55, 13)


@sfx("radar_blip", "scan", "onset", -24, "short radar blip with a faint echo, 0.3 s")
def radar_blip(r, k):
    n = ns(0.32)
    x = np.zeros(n)
    m = ns(0.07)
    t = tt(m)
    b = np.sin(L.TAU * (1100 + 100 * k) * t) * np.exp(-t / 0.02) * np.minimum(1, t / 0.002)
    place(x, b, 0.0)
    place(x, b, 0.13, 0.3)
    return x


@sfx("data_stream", "scan", "raw", -30, "a stream of tiny digital blips, 1.5 s (data moving)")
def data_stream(r, k):
    n = ns(1.5)
    x = np.zeros(n)
    scale = np.array([1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2])
    t = 0.0
    while t < 1.45:
        f = 760 * scale[r.integers(len(scale))] * (1 + k * 0.05)
        m = ns(0.022)
        place(x, L.bitcrush(L.pulse(f, m, 0.5), 5) * np.exp(-tt(m) / 0.012), t, 0.4 + 0.6 * r.uniform())
        t += 0.018 + 0.03 * r.uniform()
    return x


@sfx("power_up", "power", "raw", -21, "power-up: a rising saw glide that ends in a bright blip, 1 s")
def power_up(r, k):
    n = ns(0.9)
    u = np.arange(n) / n
    f = L.expcurve(n, 70 + 10 * k, 1000, 1.0)
    x = (L.saw(f, n) * 0.6 + L.sine(f, n) * 0.5)
    x = L.sweep(x, 300 + 6000 * u ** 2, 1.2, "lp", 96) * (0.2 + 0.8 * u)
    y = np.zeros(ns(1.05))
    place(y, x, 0.0)
    m = ns(0.1)
    place(y, np.sin(L.TAU * 1760 * tt(m)) * np.exp(-tt(m) / 0.04), 0.9, 0.7)
    return y


@sfx("power_down", "power", "raw", -21, "power-down: a falling glide that closes its filter, 1.2 s")
def power_down(r, k):
    n = ns(1.2)
    u = np.arange(n) / n
    f = L.expcurve(n, 900, 35 + 5 * k, 1.0)
    x = L.saw(f, n) * 0.6 + L.sine(f, n) * 0.5
    return L.sweep(x, 6000 * (1 - u) ** 2 + 120, 1.2, "lp", 96) * (1 - u) ** 0.8


# ------------------------------------------------------------------ glitch and tape
@sfx("glitch_stutter", "glitch", "raw", -22, "a bit-crushed sliver repeated in shrinking slices, 0.5 s")
def glitch_stutter(r, k):
    src = L.bitcrush(L.saw(330 * (1 + 0.25 * k), ns(0.12)) * 0.6 + bpn(r, ns(0.12), 800, 6000) * 0.4, 7)
    out = np.zeros(ns(0.55))
    t = 0.0
    for ln in (0.07, 0.07, 0.05, 0.05, 0.035, 0.035, 0.022, 0.022, 0.014, 0.014, 0.01, 0.01, 0.008, 0.008):
        sl = src[: ns(ln)].copy()
        L.fade_edges(sl, 0.001, 0.001)
        place(out, sl, t)
        t += ln
    return out


@sfx("glitch_burst", "glitch", "raw", -22, "a gated burst of crushed digital noise, 0.3 s")
def glitch_burst(r, k):
    n = ns(0.3)
    t = tt(n)
    gate = (np.sin(L.TAU * (48 + 20 * k) * t) > -0.2) * (np.sin(L.TAU * 7 * t) > -0.5)
    x = L.bitcrush(nz(r, n) * 0.5, 4, 3 + k) * gate
    return L.fade_edges(x * np.exp(-t / 0.18), 0.002, 0.01)


@sfx("tape_stop", "tape", "raw", -22, "tape stop: pitch and speed fall to nothing, 1 s")
def tape_stop(r, k):
    n = ns(1.1)
    u = np.arange(n) / n
    sp = np.clip(1 - np.maximum(0, (u - 0.08) / 0.92) ** 0.8, 0, 1)
    ph = np.cumsum(sp) / SR
    x = sum(a * np.sign(np.sin(L.TAU * f * ph)) * 0.5 + a * np.sin(L.TAU * f * ph) for f, a in ((220, 1.0), (330 + 20 * k, 0.6), (440, 0.4)))
    x = L.lp(x, 3500, 2) + 0.05 * bpn(r, n, 3000, 9000) * sp
    return x * np.minimum(1, sp * 3)


@sfx("tape_rewind", "tape", "raw", -22, "tape rewind whirr: a sliding tone with flutter, 1.3 s (name used by the original library)")
def tape_rewind(r, k):
    n = ns(1.3)
    u = np.arange(n) / n
    t = tt(n)
    f = L.expcurve(n, 260, 2800 + 200 * k, 1.0) * (1 + 0.01 * np.sin(L.TAU * 23 * t))
    x = 0.5 * L.saw(f, n) + 0.8 * bpn(r, n, 1800, 7000) * (0.5 + 0.5 * np.sin(L.TAU * 31 * t)) * 0.3
    return L.lp(x, 6000, 2) * np.minimum(1, t / 0.03) * np.minimum(1, (1.3 - t) / 0.08)


# ------------------------------------------------------------------ camera, paper, cards
@sfx("camera_shutter", "camera", "onset", -19, "camera shutter: open and close, 0.25 s")
def camera_shutter(r, k):
    n = ns(0.26)
    x = np.zeros(n)
    place(x, add(0.9 * tick(r, 0.03, 1800, 6500, 0.0025), 0.8 * L.wood(640 - 40 * k, 0.012)), 0.0)
    place(x, add(0.7 * tick(r, 0.03, 1500, 5500, 0.003), 0.6 * L.wood(480 - 30 * k, 0.015)), 0.075)
    return x


@sfx("paper_rip", "paper", "raw", -23, "paper tearing, 0.8 s")
def paper_rip(r, k):
    n = ns(0.85)
    t = tt(n)
    mod = np.abs(L.lp(nz(r, n), 400 + 60 * k, 1)) * 6
    x = L.hp(nz(r, n), 1300, 2) * np.minimum(1, mod) * np.minimum(1, t / 0.02) * np.minimum(1, (0.85 - t) / 0.12)
    imp = (r.uniform(size=n) > 0.9992) * r.uniform(0.5, 1.5, n)
    return x + 0.5 * L.bp(imp, 1500, 9000, 1)


@sfx("paper_flip", "paper", "peak", -24, "a page flipped over: swish and a soft flap, 0.45 s")
def paper_flip(r, k):
    n = ns(0.45)
    x = np.zeros(n)
    sw = L.sweep(nz(r, ns(0.28)), L.expcurve(ns(0.28), 1200, 5500 + 400 * k), 1.2, "bp", 96) * np.sin(np.pi * np.arange(ns(0.28)) / ns(0.28)) ** 1.4
    place(x, sw, 0.0)
    place(x, 0.6 * bpn(r, ns(0.05), 900, 4500) * np.exp(-tt(ns(0.05)) / 0.012), 0.27)
    return x


@sfx("paper_slide", "paper", "onset", -26, "paper sliding over paper, 0.6 s (name used by the original library)")
def paper_slide(r, k):
    n = ns(0.6)
    t = tt(n)
    x = L.lp(L.hp(nz(r, n), 700, 1), 3800 - 300 * k, 2) * (0.6 + 0.4 * np.abs(L.lp(nz(r, n), 30, 1)) * 8)
    return x * np.minimum(1, t / 0.03) * np.minimum(1, (0.6 - t) / 0.2)


@sfx("paper_crumple", "paper", "raw", -24, "a sheet crumpled in a hand: random crackles, 0.9 s")
def paper_crumple(r, k):
    n = ns(0.95)
    x = np.zeros(n)
    t = 0.0
    while t < 0.85:
        m = ns(0.004 + 0.012 * r.uniform())
        place(x, bpn(r, m, 800 + 1500 * r.uniform(), 7000) * np.exp(-tt(m) / 0.003), t, 0.3 + 0.7 * r.uniform() * (1 - t / 1.2))
        t += 0.004 + 0.03 * r.uniform() ** 2
    return x


@sfx("card_flip", "card", "onset", -24, "a playing card flipped over: snap and rustle, 0.25 s")
def card_flip(r, k):
    n = ns(0.26)
    x = np.zeros(n)
    place(x, 0.9 * tick(r, 0.02, 2500, 9000, 0.0018) + 0.3 * np.sin(L.TAU * 1900 * tt(ns(0.02))) * np.exp(-tt(ns(0.02)) / 0.004), 0.0)
    place(x, L.sweep(nz(r, ns(0.2)), L.expcurve(ns(0.2), 6500, 2200 + 200 * k), 1.2, "bp", 96) * np.exp(-tt(ns(0.2)) / 0.05) * 0.5, 0.01)
    return x


@sfx("card_deal", "card", "peak", -24, "a card slid across a table and set down, 0.3 s")
def card_deal(r, k):
    n = ns(0.32)
    x = np.zeros(n)
    m = ns(0.17)
    u = np.arange(m) / m
    place(x, L.sweep(nz(r, m), 900 + 4500 * u ** 1.3, 1.3, "bp", 96) * u ** 1.2, 0.0, 0.8)
    place(x, 0.6 * L.lp(nz(r, ns(0.06)), 2500) * np.exp(-tt(ns(0.06)) / 0.012) + 0.5 * np.sin(L.TAU * (230 + 20 * k) * tt(ns(0.06))) * np.exp(-tt(ns(0.06)) / 0.02), 0.17)
    return x


@sfx("card_shuffle", "card", "raw", -26, "riffle shuffle: a cascade of flicks, 1.2 s")
def card_shuffle(r, k):
    n = ns(1.25)
    x = np.zeros(n)
    t = 0.02
    while t < 1.1:
        m = ns(0.01)
        place(x, tick(r, 0.012, 2000, 8000, 0.0025), t, 0.4 + 0.6 * r.uniform())
        t += 0.022 + 0.02 * r.uniform()
    return L.lp(x, 9000, 1) * np.minimum(1, np.minimum(tt(n) / 0.05, (1.25 - tt(n)) / 0.12))


# ------------------------------------------------------------------ arcade
def _pulse_note(f, dur, tau, duty=0.5):
    m = ns(dur)
    return L.bitcrush(L.pulse(f, m, duty), 7) * np.exp(-tt(m) / tau) * np.minimum(1, tt(m) / 0.001)


@sfx("coin_pickup", "arcade", "onset", -22, "coin: two bright pulse notes, B5 then E6, 0.5 s")
def coin_pickup(r, k):
    n = ns(0.55)
    x = np.zeros(n)
    place(x, _pulse_note(987.8 * (1 + 0.03 * k), 0.07, 0.06), 0.0)
    place(x, _pulse_note(1318.5 * (1 + 0.03 * k), 0.45, 0.16), 0.07)
    return x


@sfx("pickup", "arcade", "onset", -22, "item pickup: three quick rising notes, 0.35 s")
def pickup(r, k):
    n = ns(0.38)
    x = np.zeros(n)
    for i, m in enumerate((72, 76, 79) if k % 2 == 0 else (74, 78, 81)):
        place(x, _pulse_note(float(mtof(m)), 0.12 if i < 2 else 0.2, 0.05 if i < 2 else 0.1, 0.25), 0.055 * i)
    return x


@sfx("level_up", "arcade", "onset", -20, "level up: a six-note arpeggio with a held top note, 1.1 s")
def level_up(r, k):
    n = ns(1.2)
    x = np.zeros(n)
    notes = (60, 64, 67, 72, 76, 79) if k % 2 == 0 else (62, 66, 69, 74, 78, 81)
    for i, m in enumerate(notes):
        place(x, _pulse_note(float(mtof(m)), 0.1 if i < 5 else 0.7, 0.05 if i < 5 else 0.3, 0.25), 0.075 * i, 0.8 + 0.04 * i)
    return x + 0.25 * np.roll(x, ns(0.12)) * (np.arange(n) > ns(0.12))


# ------------------------------------------------------------------ split-flap board
def _flap(r, bright=1.0, g=1.0):
    n = ns(0.045)
    t = tt(n)
    return g * (0.9 * bpn(r, n, 1800, 9000 * bright, 1) * np.exp(-t / 0.0015) + 0.6 * np.sin(L.TAU * (2300 + 500 * r.uniform()) * t) * np.exp(-t / 0.005)
                + 0.3 * np.sin(L.TAU * 480 * t) * np.exp(-t / 0.01))


@sfx("splitflap_flap", "splitflap", "onset", -30, "a single split-flap card dropping, 0.06 s", takes=3)
def splitflap_flap(r, k):
    return _flap(r, 1.0 + 0.1 * k)


@sfx("splitflap_short", "splitflap", "raw", -26, "split-flap clatter, 0.45 s: a dozen flaps that speed up and settle")
def splitflap_short(r, k):
    n = ns(0.5)
    x = np.zeros(n)
    t = 0.0
    for i in range(13):
        place(x, _flap(r, 1.0, 0.5 + 0.5 * np.sin(np.pi * (i + 1) / 14)), t, 1.0)
        t += 0.024 + 0.012 * (i / 12) + 0.008 * r.uniform()
    place(x, 0.7 * L.wood(900, 0.02), t + 0.01)
    return x


@sfx("splitflap_long", "splitflap", "raw", -27, "split-flap board changing, 1.2 s: two overlapping rows of flaps and a final clack")
def splitflap_long(r, k):
    n = ns(1.35)
    x = np.zeros(n)
    for row, (t0, span, count) in enumerate(((0.0, 1.0, 46), (0.06, 0.92, 38))):
        t = t0
        for i in range(count):
            u = i / count
            place(x, _flap(r, 0.9 + 0.2 * r.uniform(), 0.35 + 0.65 * np.sin(np.pi * min(1, u * 1.1 + 0.05)) ** 0.8), t, 1.0 - 0.3 * row)
            t += span / count * (0.7 + 0.6 * r.uniform())
    place(x, add(0.9 * L.wood(800 - 30 * k, 0.03), 0.3 * _flap(r)), 1.12)
    return x


# ------------------------------------------------------------------ lasers, dings, beds, and a few more names from the original library
@sfx("laser_zap", "zap", "onset", -22, "laser zap: a saw falling from 4 kHz to 250 Hz, 0.35 s")
def laser_zap(r, k):
    n = ns(0.35)
    t = tt(n)
    f = L.expcurve(n, 4000 + 400 * k, 250, 1.0)
    return (L.saw(f, n) * 0.7 + 0.3 * L.sine(f, n)) * np.exp(-t / 0.12) * np.minimum(1, t / 0.001) + 0.15 * L.hp(nz(r, n), 4000, 1) * np.exp(-t / 0.02)


@sfx("zap_short", "zap", "onset", -24, "short electric zap, 0.15 s")
def zap_short(r, k):
    n = ns(0.16)
    t = tt(n)
    f = L.expcurve(n, 5200, 900 + 100 * k, 1.0)
    return L.bitcrush(L.pulse(f, n, 0.3), 6) * np.exp(-t / 0.045) * np.minimum(1, t / 0.0008)


@sfx("success_ding", "ui", "onset", -19, "single bright success bell, 1 s")
def success_ding(r, k):
    return ring(1568 * (1 + 0.05 * k), 1.1, 0.5, ((1.0, 1.0), (2.0, 0.4), (3.01, 0.15), (5.4, 0.07)))


def _loop(x, overlap=0.25):
    """Make a bed seamless: the tail is cross-faded into the head, so the file can be tiled by sfx_mix.bed()."""
    L_ = ns(overlap)
    y = x[: len(x) - L_].copy()
    w = np.linspace(0, np.pi / 2, L_)
    y[:L_] = y[:L_] * np.sin(w) + x[len(x) - L_:] * np.cos(w)
    return y


@sfx("vinyl_crackle", "bed", "raw", -38, "vinyl crackle bed: hiss, pops and rumble; loops seamlessly, 6 s", loop=True)
def vinyl_crackle(r, k):
    n = ns(6.25)
    x = L.hp(nz(r, n), 3500, 1) * 0.035 + L.lp(nz(r, n), 90, 1) * 0.02
    pops = np.zeros(n)
    idx = r.integers(0, n, int(6.25 * 9))
    pops[idx] = r.uniform(0.2, 1.0, len(idx)) * np.where(r.uniform(size=len(idx)) > 0.5, 1, -1)
    x += 0.5 * L.bp(np.convolve(pops, np.exp(-np.arange(280) / 36.0), mode="same"), 500, 7000, 1)
    return _loop(x)


@sfx("room_tone", "bed", "raw", -40, "room tone bed: soft broadband air with a faint hum; loops seamlessly, 6 s", loop=True)
def room_tone(r, k):
    n = ns(6.25)
    t = tt(n)
    x = L.lp(nz(r, n), 1800, 1) * 0.5 + L.lp(nz(r, n), 300, 1) * 0.8 + 0.05 * np.sin(L.TAU * 118 * t) + 0.03 * np.sin(L.TAU * 236 * t)
    return _loop(x * (0.9 + 0.1 * np.sin(L.TAU * 0.3 * t)))


@sfx("spark_sizzle", "electric", "raw", -26, "frying-pan sizzle of tiny sparks, 1.6 s (name used by the original library)")
def spark_sizzle(r, k):
    n = ns(1.7)
    x = np.zeros(n)
    t = 0.0
    while t < 1.6:
        m = ns(0.002 + 0.004 * r.uniform())
        place(x, L.hp(nz(r, m), 3000, 1) * np.exp(-tt(m) / 0.0015), t, 0.3 + 0.7 * r.uniform() * (1 - 0.5 * t / 1.6))
        t += 0.0015 + 0.012 * r.uniform() ** 2
    return x * np.minimum(1, np.minimum(tt(n) / 0.03, (1.7 - tt(n)) / 0.2))


@sfx("spark_zip", "electric", "raw", -23, "a fast rising zip with crackle, 0.5 s (name used by the original library)")
def spark_zip(r, k):
    n = ns(0.5)
    u = np.arange(n) / n
    x = L.sweep(nz(r, n), L.expcurve(n, 900, 9500, 1.0), 3.0, "bp", 96) * u ** 0.8
    crackle = (r.uniform(size=n) > 0.995) * r.uniform(0.3, 1.0, n)
    return (x + 0.5 * L.hp(np.convolve(crackle, np.exp(-np.arange(80) / 12.0), mode="same"), 2500, 1)) * np.minimum(1, (0.5 - tt(n)) / 0.05)


@sfx("projector_run", "mechanical", "raw", -30, "film projector running at 24 frames a second, 3 s; loops (name used by the original library)", loop=True)
def projector_run(r, k):
    n = ns(3.0)
    x = np.zeros(n)
    fp = 1 / 24
    for i in range(72):
        m = ns(0.03)
        place(x, 0.8 * bpn(r, m, 400, 3500, 1) * np.exp(-tt(m) / 0.004) + 0.5 * np.sin(L.TAU * 160 * tt(m)) * np.exp(-tt(m) / 0.008), i * fp, 0.7 + 0.3 * r.uniform())
    t = tt(n)
    x += 0.12 * np.sin(L.TAU * 48 * t) + 0.06 * L.lp(nz(r, n), 1500, 1)
    return x


@sfx("falling_pieces", "mechanical", "onset", -24, "small pieces falling and bouncing, 1.4 s (a pile of tiles)")
def falling_pieces(r, k):
    n = ns(1.5)
    x = np.zeros(n)
    t = 0.0
    gap = 0.03
    for i in range(16):
        f = 700 + 2200 * r.uniform()
        place(x, L.wood(f, 0.006 + 0.01 * r.uniform()) * (1.0 if i else 1.4), t, np.exp(-i / 6.0) * (0.6 + 0.4 * r.uniform()))
        t += gap * (1 + i * 0.35) * (0.6 + 0.8 * r.uniform())
    return x
