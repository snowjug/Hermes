"""synth_lib: the shared DSP toolbox of make_music.py and make_sfx.py. Everything is synthesised from maths (numpy/scipy),
seeded and deterministic: no samples, no downloads, no third-party audio. 48 kHz throughout.

Contents: filters (RBJ biquads, swept filters), band-limited oscillators (polyBLEP saw/pulse), FM, Karplus-Strong, a drum kit
(kick, snare, clap, hats, toms, ride, crash, shaker, rim, cowbell), synth voices (supersaw, pads, bass, e-piano, bells, plucks,
marimba, brass-ish), effects (reverb from a synthesised impulse response, tempo delay, saturation, bit-crush, sidechain pump,
glue compressor, look-ahead limiter), a BS.1770 loudness meter, and audio file I/O.
"""
from __future__ import annotations

import subprocess
from functools import lru_cache
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal as sg
from scipy.ndimage import maximum_filter1d, minimum_filter1d, uniform_filter1d

SR = 48000
TAU = 2 * np.pi


# ------------------------------------------------------------------ small helpers
def ns(sec: float) -> int:
    return max(0, int(round(sec * SR)))


def tt(n: int) -> np.ndarray:
    return np.arange(n) / SR


def mtof(m):
    return 440.0 * 2.0 ** ((np.asarray(m, dtype=np.float64) - 69.0) / 12.0)


def dbg(db: float) -> float:
    return 10.0 ** (db / 20.0)


def todb(x: float) -> float:
    return 20.0 * np.log10(max(float(x), 1e-12))


def expd(n: int, tau: float) -> np.ndarray:
    return np.exp(-np.arange(n) / (SR * tau))


def ar(n: int, att: float, tau: float) -> np.ndarray:
    """Linear attack then exponential decay (tau seconds)."""
    e = np.exp(-np.arange(n) / (SR * tau))
    a = min(n, max(1, ns(att)))
    e[:a] *= np.linspace(0.0, 1.0, a, endpoint=False)
    return e


def asr(n: int, att: float, rel: float) -> np.ndarray:
    """Sustained envelope with linear attack and (cosine) release at the end."""
    e = np.ones(n)
    a, r = min(n, ns(att)), min(n, ns(rel))
    if a > 1:
        e[:a] = np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    if r > 1:
        e[n - r:] *= np.cos(np.linspace(0, np.pi / 2, r)) ** 2
    return e


def fade_edges(x: np.ndarray, a: float = 0.002, b: float = 0.004) -> np.ndarray:
    """Raised-cosine fade in/out (seconds), in place; works on (n,) and (2, n)."""
    n = x.shape[-1]
    ia, ib = min(n, ns(a)), min(n, ns(b))
    if ia > 1:
        x[..., :ia] *= (0.5 - 0.5 * np.cos(np.linspace(0, np.pi, ia)))
    if ib > 1:
        x[..., n - ib:] *= (0.5 + 0.5 * np.cos(np.linspace(0, np.pi, ib)))
    return x


def pan2(x: np.ndarray, p: float = 0.0) -> np.ndarray:
    """Mono -> stereo, equal power, p in [-1, 1]."""
    a = (p + 1.0) * np.pi / 4.0
    return np.stack([x * np.cos(a), x * np.sin(a)])


def stereo(x: np.ndarray) -> np.ndarray:
    return pan2(x, 0.0) if x.ndim == 1 else x


def mix_into(buf: np.ndarray, x: np.ndarray, start: int, gain: float = 1.0, p: float = 0.0) -> None:
    """Add x (mono or stereo) into a (2, n) buffer at sample index `start` (may be negative or run past the end)."""
    if x.ndim == 1:
        x = pan2(x, p)
    n = buf.shape[1]
    s0, j0 = max(0, start), max(0, -start)
    m = min(x.shape[1] - j0, n - s0)
    if m > 0:
        buf[:, s0:s0 + m] += (x[:, j0:j0 + m] * gain).astype(buf.dtype, copy=False)


def noise(rng, n: int) -> np.ndarray:
    return rng.standard_normal(n)


# ------------------------------------------------------------------ filters
def rbj(kind: str, fc, q=0.7071, gain_db=0.0):
    """Audio-EQ-cookbook biquad coefficients (b, a); fc may be an array (one set of coefficients per element)."""
    fc = np.clip(np.asarray(fc, dtype=np.float64), 8.0, SR * 0.46)
    w0 = TAU * fc / SR
    cw, sw = np.cos(w0), np.sin(w0)
    al = sw / (2.0 * q)
    A = 10.0 ** (gain_db / 40.0)
    one = np.ones_like(fc)
    if kind == "lp":
        b = [(1 - cw) / 2, 1 - cw, (1 - cw) / 2]; a = [1 + al, -2 * cw, 1 - al]
    elif kind == "hp":
        b = [(1 + cw) / 2, -(1 + cw), (1 + cw) / 2]; a = [1 + al, -2 * cw, 1 - al]
    elif kind == "bp":
        b = [al, 0 * one, -al]; a = [1 + al, -2 * cw, 1 - al]
    elif kind == "notch":
        b = [one, -2 * cw, one]; a = [1 + al, -2 * cw, 1 - al]
    elif kind == "peak":
        b = [1 + al * A, -2 * cw, 1 - al * A]; a = [1 + al / A, -2 * cw, 1 - al / A]
    elif kind in ("ls", "hs"):
        be = 2 * np.sqrt(A) * al
        if kind == "ls":
            b = [A * ((A + 1) - (A - 1) * cw + be), 2 * A * ((A - 1) - (A + 1) * cw), A * ((A + 1) - (A - 1) * cw - be)]
            a = [(A + 1) + (A - 1) * cw + be, -2 * ((A - 1) + (A + 1) * cw), (A + 1) + (A - 1) * cw - be]
        else:
            b = [A * ((A + 1) + (A - 1) * cw + be), -2 * A * ((A - 1) + (A + 1) * cw), A * ((A + 1) + (A - 1) * cw - be)]
            a = [(A + 1) - (A - 1) * cw + be, 2 * ((A - 1) - (A + 1) * cw), (A + 1) - (A - 1) * cw - be]
    else:
        raise ValueError(kind)
    b = np.stack([np.asarray(v, dtype=np.float64) * one for v in b], axis=-1)
    a = np.stack([np.asarray(v, dtype=np.float64) * one for v in a], axis=-1)
    return b / a[..., :1], a / a[..., :1]


def filt(x, kind: str, fc, q=0.7071, gain_db=0.0):
    b, a = rbj(kind, fc, q, gain_db)
    return sg.lfilter(b, a, x, axis=-1)


def lp(x, fc, order: int = 2):
    sos = sg.butter(order, min(fc, SR * 0.46), btype="low", fs=SR, output="sos")
    return sg.sosfilt(sos, x, axis=-1)


def hp(x, fc, order: int = 2):
    sos = sg.butter(order, fc, btype="high", fs=SR, output="sos")
    return sg.sosfilt(sos, x, axis=-1)


def bp(x, lo, hi, order: int = 2):
    sos = sg.butter(order, [lo, min(hi, SR * 0.46)], btype="band", fs=SR, output="sos")
    return sg.sosfilt(sos, x, axis=-1)


def sweep(x: np.ndarray, fc: np.ndarray, q: float = 0.9, kind: str = "lp", block: int = 96) -> np.ndarray:
    """Biquad whose cutoff follows `fc` (Hz per sample), updated every `block` samples with the filter state carried over."""
    n = x.shape[-1]
    nb = (n + block - 1) // block
    idx = np.minimum(n - 1, np.arange(nb) * block + block // 2)
    b, a = rbj(kind, fc[idx], q)
    y = np.empty_like(x, dtype=np.float64)
    zi = np.zeros(x.shape[:-1] + (2,))
    for i in range(nb):
        s = slice(i * block, min(n, (i + 1) * block))
        y[..., s], zi = sg.lfilter(b[i], a[i], x[..., s], axis=-1, zi=zi)
    return y


def expcurve(n: int, f0: float, f1: float, power: float = 1.0) -> np.ndarray:
    u = (np.arange(n) / max(1, n - 1)) ** power
    return f0 * (f1 / f0) ** u


# ------------------------------------------------------------------ oscillators
def _phase(freq, n: int, ph0: float = 0.0) -> np.ndarray:
    f = np.broadcast_to(np.asarray(freq, dtype=np.float64), (n,))
    ph = np.empty(n)
    ph[0] = 0.0
    np.cumsum(f[:-1], out=ph[1:])
    return ph0 + ph / SR


def _blep(t: np.ndarray, dt: np.ndarray) -> np.ndarray:
    y = np.zeros_like(t)
    m = t < dt
    u = t[m] / dt[m]
    y[m] = 2 * u - u * u - 1
    m = t > 1 - dt
    u = (t[m] - 1) / dt[m]
    y[m] = u * u + 2 * u + 1
    return y


def saw(freq, n: int, ph0: float = 0.0) -> np.ndarray:
    ph = _phase(freq, n, ph0)
    t = ph - np.floor(ph)
    dt = np.broadcast_to(np.asarray(freq, dtype=np.float64) / SR, (n,))
    return 2 * t - 1 - _blep(t, dt)


def pulse(freq, n: int, width=0.5, ph0: float = 0.0) -> np.ndarray:
    ph = _phase(freq, n, ph0)
    t = ph - np.floor(ph)
    dt = np.broadcast_to(np.asarray(freq, dtype=np.float64) / SR, (n,))
    w = np.broadcast_to(np.asarray(width, dtype=np.float64), (n,))
    t2 = (t - w) % 1.0
    return np.where(t < w, 1.0, -1.0) + _blep(t, dt) - _blep(t2, dt)


def tri(freq, n: int, ph0: float = 0.0) -> np.ndarray:
    ph = _phase(freq, n, ph0)
    return 2 * np.abs(2 * (ph - np.floor(ph)) - 1) - 1


def sine(freq, n: int, ph0: float = 0.0) -> np.ndarray:
    return np.sin(TAU * _phase(freq, n, ph0))


def fm(fc, ratio, index, n: int, fb: float = 0.0) -> np.ndarray:
    """Two-operator FM; index may be an array (decaying modulation)."""
    pm = _phase(np.asarray(fc) * ratio, n)
    return np.sin(TAU * _phase(fc, n) + np.asarray(index) * np.sin(TAU * pm))


def unison(freq, n: int, voices: int = 7, detune_cents: float = 14.0, spread: float = 0.8, seed: int = 0, shape: str = "saw") -> np.ndarray:
    """Detuned unison (supersaw): a (2, n) block, voices spread across the stereo field."""
    rng = np.random.default_rng(seed + int(freq * 10) % 9973)
    out = np.zeros((2, n))
    offs = np.linspace(-1, 1, voices) if voices > 1 else np.zeros(1)
    for i, o in enumerate(offs):
        f = freq * 2.0 ** (o * detune_cents / 1200.0)
        v = saw(f, n, rng.uniform()) if shape == "saw" else pulse(f, n, 0.5 + 0.1 * o, rng.uniform())
        g = 1.0 - 0.45 * abs(o)
        out += pan2(v * g, o * spread * (1 if i % 2 else -1) * 0.9)
    return out / np.sqrt(voices)


# ------------------------------------------------------------------ distortion / dynamics / space
def sat(x, drive: float = 2.0, asym: float = 0.0):
    """Soft clipper (tanh), unity at full scale; asym adds even harmonics."""
    y = np.tanh(drive * x + asym)
    return (y - np.tanh(asym)) / (np.tanh(drive + asym) - np.tanh(asym) + 1e-12) if asym else y / np.tanh(drive)


def bitcrush(x, bits: float = 8, hold: int = 1):
    y = np.round(x * (2 ** (bits - 1))) / (2 ** (bits - 1))
    if hold > 1:
        n = y.shape[-1]
        y = np.repeat(y[..., ::hold], hold, axis=-1)[..., :n]
    return y


def pump_curve(n: int, times, depth: float = 0.6, release: float = 0.18, attack: float = 0.004, hold: float = 0.0) -> np.ndarray:
    """Side-chain gain: dips by `depth` at each trigger time (seconds) and recovers with a smooth curve over `release`."""
    g = np.ones(n)
    rn, an = ns(release), max(1, ns(attack))
    shape = 1.0 - depth * (1.0 - np.linspace(0, 1, rn) ** 2)
    shape = np.minimum(shape, 1.0)
    hn = ns(hold)
    for t in times:
        s = int(round(t * SR))
        if s >= n or s + rn + hn + an < 0:
            continue
        seg = np.concatenate([np.linspace(1.0, 1 - depth, an), np.full(hn, 1 - depth), shape])
        a, b = max(0, s), min(n, s + len(seg))
        if b > a:
            g[a:b] = np.minimum(g[a:b], seg[a - s:b - s])
    return g


def glue(x: np.ndarray, thr_db: float = -18.0, ratio: float = 2.0, attack_ms: float = 15.0, release_ms: float = 160.0, makeup_db: float = 0.0) -> np.ndarray:
    """Gentle bus compressor: peak detector at a 1 kHz control rate with instant attack (look-ahead max) and exponential release."""
    hop = SR // 1000
    n = x.shape[-1]
    env = np.abs(x).max(axis=0) if x.ndim == 2 else np.abs(x)
    m = (n + hop - 1) // hop
    pad = np.pad(env, (0, m * hop - n))
    e = pad.reshape(m, hop).max(axis=1)
    la = max(1, int(attack_ms))
    e = maximum_filter1d(e, size=2 * la + 1)
    over = np.maximum(0.0, 20 * np.log10(e + 1e-9) - thr_db)
    red = over * (1 - 1 / ratio)
    rel = np.exp(-1.0 / max(1.0, release_ms))
    out = np.empty(m)
    cur = 0.0
    for i in range(m):
        r = red[i]
        cur = r if r > cur else r + (cur - r) * rel
        out[i] = cur
    out = uniform_filter1d(out, size=la + 1, mode="nearest")
    g = 10 ** ((makeup_db - np.interp(np.arange(n), np.arange(m) * hop + hop / 2, out)) / 20)
    return x * g


def limiter(x: np.ndarray, ceiling_db: float = -1.5, lookahead_ms: float = 5.0) -> np.ndarray:
    """Brick-wall look-ahead limiter: the gain never exceeds ceiling/|x| at any sample (min-filter, then box smoothing)."""
    c = 10 ** (ceiling_db / 20)
    w = max(3, int(lookahead_ms * SR / 1000)) | 1
    env = np.abs(x).max(axis=0) if x.ndim == 2 else np.abs(x)
    g = np.minimum(1.0, c / np.maximum(env, 1e-9))
    g = minimum_filter1d(g, size=2 * w - 1, mode="nearest")
    g = uniform_filter1d(g, size=w, mode="nearest")
    return x * g


def make_ir(rt60: float = 1.8, predelay: float = 0.012, damp_hz: float = 5500.0, hi_rt: float = 0.5, seed: int = 1, early: int = 7, size: float = 1.0):
    """Stereo room impulse response synthesised from noise: three bands with their own decay, a smooth onset, early reflections."""
    n = ns(predelay + rt60 * 1.1)
    t = tt(n)
    out = np.zeros((2, n))
    for ch in range(2):
        r = np.random.default_rng(seed * 101 + ch * 7 + 3)
        w = r.standard_normal(n)
        lo, mid, hi = lp(w, 600), bp(w, 600, damp_hz), hp(w, damp_hz)
        d = lambda rt: 10 ** (-3 * np.maximum(t - predelay, 0) / max(rt, 0.05))
        body = lo * d(rt60 * 1.15) + mid * d(rt60) + hi * 0.6 * d(rt60 * hi_rt)
        body *= (1 - np.exp(-np.maximum(t - predelay, 0) / (0.006 + 0.012 * size)))
        body[t < predelay] = 0
        ref = np.sqrt((body[ns(predelay + 0.02): ns(predelay + 0.12)] ** 2).mean()) + 1e-12
        for k in range(early):  # early reflections within ~50 ms, only a few times louder than the local diffuse level (a texture, not echoes)
            ti = predelay + 0.003 + 0.045 * size * (k + r.uniform(0.2, 1.0)) / early
            j = int(ti * SR)
            if j < n:
                body[j] += (2.5 / (1 + 0.5 * k)) * ref * (1 if r.uniform() > 0.5 else -1)
        out[ch] = body
    out /= np.sqrt((out ** 2).sum(axis=1, keepdims=True)) + 1e-12
    return out


_IR_CACHE: dict = {}


def reverb(x: np.ndarray, rt60: float = 1.8, wet: float = 0.3, predelay: float = 0.012, damp_hz: float = 5500.0, hi_rt: float = 0.5,
           seed: int = 1, size: float = 1.0, send_hp: float = 150.0, wet_only: bool = False) -> np.ndarray:
    """Convolution reverb with a synthesised IR. The send is mono-summed and high-passed so the low end stays dry."""
    key = (round(rt60, 3), round(predelay, 4), round(damp_hz), round(hi_rt, 3), seed, round(size, 3))
    if key not in _IR_CACHE:
        _IR_CACHE[key] = make_ir(rt60, predelay, damp_hz, hi_rt, seed, size=size)
    ir = _IR_CACHE[key]
    m = x.mean(axis=0) if x.ndim == 2 else x
    if send_hp:
        m = hp(m, send_hp, 1)
    w = sg.oaconvolve(np.stack([m, m]), ir, axes=-1)[:, : x.shape[-1]] * wet
    return w if wet_only else stereo(x) + w


def echo(x: np.ndarray, time: float, fb: float = 0.4, taps: int = 6, lp_hz: float = 3800.0, hp_hz: float = 180.0, pingpong: bool = True, wet: float = 1.0) -> np.ndarray:
    """Feedback delay (wet signal only): every repeat is low-passed again, repeats alternate sides when pingpong."""
    m = x.mean(axis=0) if x.ndim == 2 else x
    n = len(m)
    d = max(1, int(round(time * SR)))
    out = np.zeros((2, n))
    cur = hp(m, hp_hz, 1) if hp_hz else m.copy()
    for k in range(1, taps + 1):
        cur = lp(cur, lp_hz, 1)
        if k * d >= n:
            break
        side = (k % 2) if pingpong else 0
        out[side, k * d:] += wet * fb ** k * cur[: n - k * d]
        if not pingpong:
            out[1, k * d:] += wet * fb ** k * cur[: n - k * d]
    return out


def mono_below(x: np.ndarray, fc: float = 140.0) -> np.ndarray:
    """Keep stereo information only above fc (bass stays centred)."""
    low = lp(x, fc, 2)
    m = low.mean(axis=0, keepdims=True)
    return x - low + m


def width(x: np.ndarray, amount: float = 1.0) -> np.ndarray:
    m, s = (x[0] + x[1]) / 2, (x[0] - x[1]) / 2
    return np.stack([m + s * amount, m - s * amount])


# ------------------------------------------------------------------ drum kit (mono, peak about 1)
def kick(kind: str = "punch", seed: int = 1) -> np.ndarray:
    """kinds: punch (dance), 808 (long sub), soft (lo-fi), heart (low thump), hard (distorted), chip (square), click (techno)"""
    if kind == "chip":
        n = ns(0.16)
        t = tt(n)
        f = 40 + 190 * np.exp(-t / 0.028)
        return np.sign(np.sin(TAU * np.cumsum(f) / SR)) * np.exp(-t / 0.07) * 0.9
    f0, f1, tp, tau, click, drive, dur = {
        "punch": (175, 46, 0.028, 0.20, 0.30, 2.2, 0.42), "808": (112, 40, 0.060, 0.60, 0.10, 1.5, 0.95),
        "soft": (105, 50, 0.028, 0.15, 0.08, 1.15, 0.32), "heart": (74, 36, 0.045, 0.16, 0.0, 1.0, 0.40),
        "hard": (235, 48, 0.018, 0.26, 0.55, 5.0, 0.45), "click": (190, 52, 0.020, 0.13, 0.45, 2.6, 0.28),
    }[kind]
    n = ns(dur)
    t = tt(n)
    f = f1 + (f0 - f1) * np.exp(-t / tp)
    body = np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t / tau) * np.minimum(1.0, t / 0.0006)
    r = np.random.default_rng(seed)
    clk = hp(r.standard_normal(n), 2200, 1) * np.exp(-t / 0.0025) * click
    x = sat(body + clk, drive)
    return fade_edges(x, 0.0, 0.01)


def snare(kind: str = "tight", seed: int = 2) -> np.ndarray:
    """kinds: tight, gated (80s), lofi, big, chip (noise), brush (soft swish)"""
    r = np.random.default_rng(seed)
    if kind == "chip":
        n = ns(0.16)
        t = tt(n)
        return (np.sign(r.standard_normal(n)) * 0.7 + 0.3 * np.sign(np.sin(TAU * 190 * t))) * np.exp(-t / 0.045)
    if kind == "brush":
        n = ns(0.28)
        t = tt(n)
        w = bp(r.standard_normal(n), 2500, 9500, 1)
        return w * np.minimum(1, t / 0.012) * np.exp(-t / 0.08)
    f, tb, tn, hpf, mixb = {"tight": (195, 0.06, 0.15, 1700, 0.8), "gated": (170, 0.09, 0.20, 1300, 1.0),
                            "lofi": (178, 0.09, 0.19, 1100, 0.8), "big": (160, 0.13, 0.34, 1400, 1.0)}[kind]
    n = ns(0.55 if kind == "big" else 0.4)
    t = tt(n)
    ph = np.cumsum(f * (1 + 0.5 * np.exp(-t / 0.015))) / SR
    body = (np.sin(TAU * ph) + 0.5 * np.sin(TAU * ph * 1.83)) * np.exp(-t / tb)
    nz = hp(r.standard_normal(n), hpf, 2) * np.exp(-t / tn)
    if kind == "gated":
        nz *= np.clip((0.2 - t) / 0.012, 0.0, 1.0)
    x = mixb * body * 0.8 + nz * 0.75
    x[0] = 0
    return fade_edges(x, 0.0, 0.02)


def clap(kind: str = "tight", seed: int = 3) -> np.ndarray:
    r = np.random.default_rng(seed)
    n = ns(0.3)
    t = tt(n)
    w = bp(r.standard_normal(n), 900, 4200, 2)
    gaps = (0.0, 0.010, 0.021, 0.031) if kind != "soft" else (0.0, 0.014, 0.030)
    e = sum(np.exp(-np.maximum(t - g, 0) / 0.006) * (t >= g) for g in gaps) * 0.55
    e += 0.9 * np.exp(-np.maximum(t - gaps[-1], 0) / (0.07 if kind == "tight" else 0.12)) * (t >= gaps[-1])
    return w * e / (np.abs(w * e).max() + 1e-9)


_HATF = np.array([205.3, 304.4, 369.6, 522.7, 540.0, 800.0])


def hat(open_: bool = False, tone: float = 1.0, seed: int = 4) -> np.ndarray:
    r = np.random.default_rng(seed)
    n = ns(0.5 if open_ else 0.14)
    t = tt(n)
    m = sum(np.sign(np.sin(TAU * f * tone * 2.7 * t + r.uniform(0, 6))) for f in _HATF) / 6
    x = hp(m, 6500, 2) * 0.8 + hp(r.standard_normal(n), 7500, 1) * 0.35
    x *= np.exp(-t / (0.16 if open_ else 0.022)) * np.minimum(1, t / 0.0006)
    return fade_edges(x / (np.abs(x).max() + 1e-9), 0.0, 0.008)


def tom(freq: float = 110, tau: float = 0.22, seed: int = 5) -> np.ndarray:
    n = ns(tau * 4)
    t = tt(n)
    f = freq * (1 + 0.8 * np.exp(-t / 0.03))
    x = np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t / tau) * np.minimum(1, t / 0.0008)
    r = np.random.default_rng(seed)
    x += 0.25 * lp(r.standard_normal(n), 2500) * np.exp(-t / 0.01)
    return fade_edges(x, 0.0, 0.01)


def ride(seed: int = 6, dur: float = 1.1) -> np.ndarray:
    r = np.random.default_rng(seed)
    n = ns(dur)
    t = tt(n)
    parts = np.array([1.0, 1.4, 1.83, 2.37, 2.9, 3.6, 4.4])
    x = sum(np.sin(TAU * 2100 * p * t + r.uniform(0, 6)) * np.exp(-t / (0.3 / (0.6 + 0.4 * p))) for p in parts) / 4
    x += hp(r.standard_normal(n), 6500, 1) * np.exp(-t / 0.2) * 0.4
    x += 0.8 * hp(r.standard_normal(n), 4000, 1) * np.exp(-t / 0.012)
    return fade_edges(x / (np.abs(x).max() + 1e-9), 0.0, 0.05)


def crash(seed: int = 7, dur: float = 2.2) -> np.ndarray:
    r = np.random.default_rng(seed)
    n = ns(dur)
    t = tt(n)
    x = hp(r.standard_normal(n), 3200, 2) * np.exp(-t / 0.55)
    x += 0.5 * hp(sum(np.sign(np.sin(TAU * f * 3.1 * t)) for f in _HATF) / 6, 4500, 2) * np.exp(-t / 0.4)
    x *= np.minimum(1, t / 0.002)
    return fade_edges(x / (np.abs(x).max() + 1e-9), 0.0, 0.2)


def shaker(seed: int = 8, soft: bool = False) -> np.ndarray:
    r = np.random.default_rng(seed)
    n = ns(0.12)
    t = tt(n)
    x = bp(r.standard_normal(n), 5000, 11000, 1) * np.sin(np.pi * np.minimum(1, t / 0.12)) ** 2
    return x / (np.abs(x).max() + 1e-9) * (0.6 if soft else 1.0)


def rim(seed: int = 9) -> np.ndarray:
    r = np.random.default_rng(seed)
    n = ns(0.08)
    t = tt(n)
    x = np.sin(TAU * 1750 * t) * np.exp(-t / 0.006) + 0.7 * np.sin(TAU * 480 * t) * np.exp(-t / 0.012)
    x += 0.5 * hp(r.standard_normal(n), 3000, 1) * np.exp(-t / 0.002)
    return fade_edges(x / (np.abs(x).max() + 1e-9), 0.0, 0.01)


def cowbell() -> np.ndarray:
    n = ns(0.25)
    t = tt(n)
    x = (np.sign(np.sin(TAU * 562 * t)) + np.sign(np.sin(TAU * 845 * t))) * 0.5
    x = bp(x, 500, 3500, 1) * np.exp(-t / 0.07)
    return fade_edges(x / (np.abs(x).max() + 1e-9), 0.0, 0.01)


def wood(freq: float = 900, tau: float = 0.03) -> np.ndarray:
    n = ns(tau * 8)
    t = tt(n)
    x = (np.sin(TAU * freq * t) + 0.4 * np.sin(TAU * freq * 2.4 * t) * np.exp(-t / (tau / 2))) * np.exp(-t / tau)
    return fade_edges(x / (np.abs(x).max() + 1e-9), 0.0, 0.004)


# ------------------------------------------------------------------ pitched voices (all cached: a note is rendered once)
@lru_cache(maxsize=1024)
def v_sub(freq: float, n: int, drive: float = 2.0, tau: float = 0.9) -> np.ndarray:
    t = tt(n)
    x = np.sin(TAU * freq * t)
    x = sat(x * 0.9, drive) * 0.8 + 0.18 * np.sin(TAU * freq * 2 * t) * np.exp(-t / 0.15)
    return x * asr(n, 0.004, 0.04) * np.exp(-t / tau)


@lru_cache(maxsize=1024)
def v_sawbass(freq: float, n: int, cut0: float = 2400.0, cut1: float = 220.0, tau: float = 0.12, res: float = 1.2, drive: float = 1.6) -> np.ndarray:
    x = saw(freq, n) * 0.6 + pulse(freq * 0.5, n, 0.5) * 0.4
    c = cut1 + (cut0 - cut1) * np.exp(-tt(n) / tau)
    y = sweep(x, c, res, "lp", 64)
    return sat(y, drive) * asr(n, 0.003, 0.03)


@lru_cache(maxsize=1024)
def v_upright(freq: float, n: int) -> np.ndarray:
    t = tt(n)
    x = np.sin(TAU * freq * t) + 0.5 * np.sin(TAU * freq * 2 * t) * np.exp(-t / 0.35) + 0.25 * np.sin(TAU * freq * 3 * t) * np.exp(-t / 0.2)
    x += 0.5 * lp(np.random.default_rng(int(freq)).standard_normal(n), 900) * np.exp(-t / 0.008)
    return x * np.exp(-t / 0.55) * asr(n, 0.002, 0.05)


@lru_cache(maxsize=1024)
def v_pluck(freq: float, n: int, bright: float = 4200.0, tau: float = 0.25, detune: float = 7.0, wave: str = "saw") -> np.ndarray:
    """Analog-style pluck: detuned saw/pulse pair through a low-pass whose cutoff falls with the note."""
    a = saw(freq * 2 ** (detune / 1200), n) if wave == "saw" else pulse(freq * 2 ** (detune / 1200), n, 0.3)
    b = saw(freq * 2 ** (-detune / 1200), n, 0.37) if wave == "saw" else pulse(freq * 2 ** (-detune / 1200), n, 0.5, 0.37)
    c = 300 + (bright - 300) * np.exp(-tt(n) / (tau * 0.5))
    y = sweep((a + b) * 0.5, c, 0.8, "lp", 64)
    return y * np.exp(-tt(n) / tau) * asr(n, 0.001, 0.02)


@lru_cache(maxsize=1024)
def v_ks(freq: float, n: int, damp: float = 0.996, seed: int = 0) -> np.ndarray:
    """Karplus-Strong string."""
    period = max(2, int(round(SR / freq)))
    r = np.random.default_rng(seed + period)
    buf = r.uniform(-1, 1, period)
    buf -= buf.mean()
    out = np.empty(n)
    pos = 0
    while pos < n:
        take = min(period, n - pos)
        out[pos:pos + take] = buf[:take]
        buf = damp * 0.5 * (buf + np.roll(buf, -1))
        pos += take
    return out * asr(n, 0.001, 0.03)


@lru_cache(maxsize=1024)
def v_epiano(freq: float, n: int, bright: float = 1.0, tau: float = 0.9) -> np.ndarray:
    """DX-style tine piano: FM with a decaying modulator plus a short 'bark' partial."""
    t = tt(n)
    idx = (1.1 * bright) * np.exp(-t / 0.35) + 0.15 * bright
    body = fm(freq, 1.0, idx, n)
    tine = np.sin(TAU * freq * 14 * t) * np.exp(-t / 0.018) * 0.12 * bright
    x = (body + tine) * np.exp(-t / tau)
    return x * asr(n, 0.002, 0.06)


@lru_cache(maxsize=1024)
def v_bell(freq: float, n: int, tau: float = 1.4, inharm: float = 3.5) -> np.ndarray:
    t = tt(n)
    idx = 2.2 * np.exp(-t / 0.5)
    x = fm(freq, inharm, idx, n) * 0.7 + 0.3 * np.sin(TAU * freq * 2 * t) * np.exp(-t / (tau * 0.5))
    return x * np.exp(-t / tau) * asr(n, 0.001, 0.08)


@lru_cache(maxsize=1024)
def v_marimba(freq: float, n: int) -> np.ndarray:
    t = tt(n)
    x = np.sin(TAU * freq * t) * np.exp(-t / 0.35) + 0.45 * np.sin(TAU * freq * 3.99 * t) * np.exp(-t / 0.07) + 0.15 * np.sin(TAU * freq * 9.9 * t) * np.exp(-t / 0.02)
    return x * asr(n, 0.001, 0.05)


@lru_cache(maxsize=1024)
def v_chip(freq: float, n: int, duty: float = 0.25, vib: float = 0.0, tau: float = 0.35) -> np.ndarray:
    t = tt(n)
    f = freq * (1 + vib * 0.008 * np.sin(TAU * 6 * t) * np.minimum(1, t / 0.15))
    x = pulse(f, n, duty) * np.exp(-t / tau)
    return bitcrush(x, 6) * asr(n, 0.001, 0.015)


@lru_cache(maxsize=1024)
def v_tri(freq: float, n: int, tau: float = 0.5) -> np.ndarray:
    return bitcrush(tri(freq, n), 5) * np.exp(-tt(n) / tau) * asr(n, 0.001, 0.015)


@lru_cache(maxsize=512)
def v_pad(notes: tuple, n: int, voices: int = 5, detune: float = 12.0, cut: float = 2200.0, att: float = 0.5, rel: float = 0.7, shape: str = "saw",
          seed: int = 0, cut_to: float = 0.0) -> np.ndarray:
    """Chord pad: detuned unison on every note, low-passed (optionally opening from cut to cut_to), slow attack."""
    out = np.zeros((2, n))
    for i, m in enumerate(notes):
        out += unison(float(mtof(m)), n, voices, detune, 0.85, seed + i * 13, shape)
    out /= np.sqrt(len(notes))
    if cut_to:
        out = sweep(out, expcurve(n, cut, cut_to), 0.7, "lp", 256)
    else:
        out = lp(out, cut, 2)
    return out * asr(n, att, rel)[None, :] * 0.5


@lru_cache(maxsize=512)
def v_strings(notes: tuple, n: int, att: float = 0.35, rel: float = 0.5, cut: float = 3200.0, vib: float = 0.004, seed: int = 0) -> np.ndarray:
    """String ensemble: slightly detuned saws with a shared slow vibrato, band-limited."""
    t = tt(n)
    out = np.zeros((2, n))
    lfo = np.sin(TAU * 5.1 * t) * np.minimum(1, t / 0.6) * vib
    for i, m in enumerate(notes):
        for k, d in enumerate((-6, 0, 7)):
            f = mtof(m) * 2 ** (d / 1200) * (1 + lfo)
            out += pan2(saw(f, n, 0.31 * (i + 1) + 0.17 * k), (k - 1) * 0.6) * (0.6 if k != 1 else 1.0)
    out = lp(out, cut, 2) / np.sqrt(len(notes) * 2)
    return out * asr(n, att, rel)[None, :] * 0.55


@lru_cache(maxsize=512)
def v_brass(freq: float, n: int, mute: bool = True, vib: float = 0.006, att: float = 0.04) -> np.ndarray:
    t = tt(n)
    f = freq * (1 + vib * np.sin(TAU * 5.4 * t) * np.minimum(1, t / 0.3))
    x = saw(f, n) * 0.8 + pulse(f, n, 0.3, 0.2) * 0.3
    y = bp(x, 500, 2600, 2) * 1.6 if mute else lp(x, 2200, 2)
    return y * (0.5 + 0.5 * np.minimum(1, t / 0.12)) * asr(n, att, 0.07)


def v_formant(freq: float, n: int, vowel: str = "ah") -> np.ndarray:
    f1, f2 = {"ah": (800, 1200), "oo": (350, 800), "ee": (300, 2300), "oh": (450, 900)}[vowel]
    x = saw(freq, n)
    return (bp(x, f1 * 0.85, f1 * 1.15, 1) + 0.6 * bp(x, f2 * 0.88, f2 * 1.12, 1)) * 1.4


# ------------------------------------------------------------------ risers and impacts (shared by music and SFX)
def noise_riser(dur: float, f0: float = 250.0, f1: float = 9000.0, seed: int = 1, tone: tuple | None = None, curve: float = 2.2, q: float = 1.4, width_: float = 1.0) -> np.ndarray:
    """Stereo rising noise (band-pass sweep, swelling) with an optional rising tone (f_start, f_end). Ends at full level."""
    n = ns(dur)
    u = np.arange(n) / max(1, n - 1)
    out = np.zeros((2, n))
    for ch in range(2):
        w = np.random.default_rng(seed * 31 + ch).standard_normal(n)
        out[ch] = sweep(w, expcurve(n, f0, f1, 1.0), q, "bp", 96)
    out *= (0.05 + 0.95 * u ** curve)[None, :]
    if tone:
        f = expcurve(n, tone[0], tone[1], 1.0)
        tn = (saw(f, n) * 0.5 + sine(f, n) * 0.5) * u ** 2.5 * 0.4
        out += pan2(tn, 0.0)
    if width_ < 1:
        out = width(out, width_)
    return fade_edges(out / (np.abs(out).max() + 1e-9), 0.01, 0.003)


def boom(dur: float = 1.6, f0: float = 90.0, f1: float = 32.0, seed: int = 1, noise_amt: float = 0.5) -> np.ndarray:
    """Cinematic impact: pitch-falling sub plus a low-passed noise burst, mono."""
    n = ns(dur)
    t = tt(n)
    f = f1 + (f0 - f1) * np.exp(-t / 0.18)
    x = sat(np.sin(TAU * np.cumsum(f) / SR) * 1.1, 1.8) * np.exp(-t / (dur * 0.33))
    r = np.random.default_rng(seed)
    nz = lp(r.standard_normal(n), 900, 2) * np.exp(-t / 0.22) * noise_amt
    nz += hp(r.standard_normal(n), 2500, 1) * np.exp(-t / 0.02) * 0.3
    return fade_edges((x + nz) / 1.4, 0.0, 0.05)


# ------------------------------------------------------------------ loudness (ITU-R BS.1770-4 / EBU R128), 48 kHz
_K1 = ([1.53512485958697, -2.69169618940638, 1.19839281085285], [1.0, -1.69065929318241, 0.73248077421585])
_K2 = ([1.0, -2.0, 1.0], [1.0, -1.99004745483398, 0.99007225036621])


def _block_power(x: np.ndarray, win: float, step: float) -> np.ndarray:
    x = np.atleast_2d(x)
    z = sg.lfilter(*_K2, sg.lfilter(*_K1, x, axis=-1), axis=-1)
    p = (z ** 2).sum(axis=0) if z.shape[0] <= 2 else (z ** 2).sum(axis=0)
    c = np.concatenate([[0.0], np.cumsum(p)])
    w, s = int(win * SR), int(step * SR)
    if len(p) < w:
        return np.array([p.mean()]) if len(p) else np.array([1e-12])
    starts = np.arange(0, len(p) - w + 1, s)
    return (c[starts + w] - c[starts]) / w


def lufs(x: np.ndarray) -> float:
    """Integrated loudness (LUFS) with the absolute (-70) and relative (-10 LU) gates."""
    bp_ = _block_power(x, 0.4, 0.1)
    l = -0.691 + 10 * np.log10(bp_ + 1e-12)
    keep = l > -70
    if not keep.any():
        return -70.0
    rel = -0.691 + 10 * np.log10(bp_[keep].mean()) - 10
    keep &= l > rel
    return float(-0.691 + 10 * np.log10(bp_[keep].mean() + 1e-12)) if keep.any() else -70.0


def momentary_max(x: np.ndarray) -> float:
    bp_ = _block_power(x, 0.4, 0.05)
    return float(-0.691 + 10 * np.log10(bp_.max() + 1e-12))


def short_term(x: np.ndarray) -> np.ndarray:
    bp_ = _block_power(x, 3.0, 0.5)
    return -0.691 + 10 * np.log10(bp_ + 1e-12)


def true_peak_db(x: np.ndarray) -> float:
    y = sg.resample_poly(np.atleast_2d(x), 4, 1, axis=-1)
    return todb(np.abs(y).max())


def peak_db(x: np.ndarray) -> float:
    return todb(np.abs(x).max())


# ------------------------------------------------------------------ file I/O
def write_wav(path, x: np.ndarray, subtype: str = "PCM_24") -> None:
    """x is (n,) or (2, n)."""
    d = x.T if x.ndim == 2 else x
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(path), np.clip(d, -1.0, 1.0).astype(np.float32) if subtype != "FLOAT" else d.astype(np.float32), SR, subtype=subtype)


def read_audio(path, mono: bool = False) -> np.ndarray:
    """Any file ffmpeg can read, as float32 (2, n) at 48 kHz (or (n,) when mono)."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1" if mono else "2", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    a = np.frombuffer(raw, dtype=np.float32).copy()
    return a if mono else a.reshape(-1, 2).T.copy()


def encode_mp3(x: np.ndarray, path, kbps: int = 192) -> None:
    """Mono float array -> MP3 through ffmpeg's libmp3lame (48 kHz)."""
    p = subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-codec:a", "libmp3lame", "-b:a", f"{kbps}k", str(path)],
                       input=np.asarray(x, dtype=np.float32).tobytes(), capture_output=True)
    if p.returncode:
        raise RuntimeError(p.stderr.decode(errors="replace"))
