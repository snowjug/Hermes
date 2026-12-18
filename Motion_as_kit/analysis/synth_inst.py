"""synth_inst: the second generation of voices for the composed styles (synth_styles.py): sub/reese/pluck basses, an acid line, a glass bell, a
flute, vibes, a lead with delayed vibrato, a warm pad, and velocity-aware drums. Everything cached by its arguments (a note is rendered once),
seeded, mono unless said, and band-limited (no aliasing above 16 kHz: the master low-pass would hide it, but the true peak would not)."""
from __future__ import annotations

from functools import lru_cache

import numpy as np

import synth_lib as L
from synth_lib import SR, TAU, ns, tt, pan2, saw, pulse, sine, asr, expd


@lru_cache(maxsize=1024)
def v_reese(freq: float, n: int, detune: float = 13.0, cut: float = 1100.0, drive: float = 1.6) -> np.ndarray:
    """Two detuned saws (the beating is the reese) over a sine sub, low-passed and saturated. Mono."""
    a, b = saw(freq * 2 ** (detune / 1200), n), saw(freq * 2 ** (-detune / 1200), n, 0.31)
    x = L.lp(a + b, cut, 2) * 0.6 + sine(freq, n) * 0.7
    return L.sat(x * 0.9, drive) * asr(n, 0.006, 0.04)


@lru_cache(maxsize=1024)
def v_pluckbass(freq: float, n: int, tau: float = 0.22, cut0: float = 2200.0, cut1: float = 160.0) -> np.ndarray:
    """Plucked synth bass: a saw through a fast-closing filter plus a sub sine; the note decays by itself."""
    t = tt(n)
    x = L.sweep(saw(freq, n), cut1 + (cut0 - cut1) * np.exp(-t / 0.07), 1.3, "lp", 64) * 0.8 + 0.8 * sine(freq, n)
    return L.sat(x, 1.4) * np.exp(-t / tau) * asr(n, 0.002, 0.03)


@lru_cache(maxsize=512)
def v_lead(freq: float, n: int, vib: float = 0.005, delay: float = 0.14, cut: float = 4200.0, detune: float = 9.0, shape: str = "saw") -> np.ndarray:
    """A mono-synth lead: two detuned oscillators panned slightly apart, vibrato that fades in after `delay`, a low-pass, a short attack."""
    t = tt(n)
    f = freq * (1 + vib * np.sin(TAU * 5.3 * t) * np.clip((t - delay) / 0.2, 0, 1))
    mk = (lambda ff, ph: saw(ff, n, ph)) if shape == "saw" else (lambda ff, ph: pulse(ff, n, 0.35, ph))
    a, b = mk(f * 2 ** (detune / 1200), 0.1), mk(f * 2 ** (-detune / 1200), 0.57)
    x = np.stack([a * 0.62 + b * 0.38, a * 0.38 + b * 0.62])
    x = L.lp(x, cut, 2)
    return x * asr(n, 0.008, 0.12)[None, :] * 0.6


@lru_cache(maxsize=512)
def v_glass_bell(freq: float, n: int, tau: float = 2.4) -> np.ndarray:
    """A bowl-like bell: partials 1, 2.0, 3.01, 4.2, 5.4 with their own decays, a little beating between two copies."""
    t = tt(n)
    x = np.zeros(n)
    for p, a, d in ((1.0, 1.0, 1.0), (2.0, 0.5, 0.7), (3.01, 0.28, 0.5), (4.2, 0.16, 0.34), (5.4, 0.09, 0.22)):
        for dt in (0.0, 0.7):
            x += a * np.sin(TAU * (freq * p + dt * p) * t) * np.exp(-t / (tau * d))
    return x * np.minimum(1, t / 0.002) * asr(n, 0.001, 0.1) * 0.5


@lru_cache(maxsize=512)
def v_flute(freq: float, n: int, breath: float = 0.12) -> np.ndarray:
    """A breathy flute: sine and a soft second harmonic, vibrato after a moment, band-passed breath noise."""
    t = tt(n)
    f = freq * (1 + 0.006 * np.sin(TAU * 5.0 * t) * np.clip((t - 0.12) / 0.25, 0, 1))
    ph = np.cumsum(f) / SR
    x = np.sin(TAU * ph) + 0.22 * np.sin(TAU * 2 * ph) + 0.05 * np.sin(TAU * 3 * ph)
    r = np.random.default_rng(int(freq) % 997)
    x += breath * L.bp(r.standard_normal(n), 1800, 5200, 1) * np.clip(t / 0.05, 0, 1)
    return x * asr(n, 0.04, 0.09) * 0.6


@lru_cache(maxsize=512)
def v_vibes(freq: float, n: int, tau: float = 1.1) -> np.ndarray:
    """Vibraphone-like: a bar tone with a fourth-harmonic ring, slow tremolo."""
    t = tt(n)
    x = np.sin(TAU * freq * t) * np.exp(-t / tau) + 0.28 * np.sin(TAU * freq * 4.0 * t) * np.exp(-t / (tau * 0.25)) + 0.1 * np.sin(TAU * freq * 10.0 * t) * np.exp(-t / 0.05)
    return x * (0.82 + 0.18 * np.sin(TAU * 5.2 * t)) * asr(n, 0.002, 0.06)


@lru_cache(maxsize=256)
def v_warm_pad(notes: tuple, n: int, cut: float = 1800.0, att: float = 0.7, rel: float = 0.9, seed: int = 0, movement: float = 0.0) -> np.ndarray:
    """Warm analog-style pad: detuned saws, a low-pass whose cutoff drifts slowly (movement: fraction), slow attack/release, soft saturation. Stereo."""
    out = np.zeros((2, n))
    for i, m in enumerate(notes):
        out += L.unison(float(L.mtof(m)), n, 5, 11.0, 0.85, seed + 7 * i)
    out /= np.sqrt(len(notes))
    if movement:
        t = tt(n)
        fc = cut * (1 + movement * np.sin(TAU * 0.11 * t + seed) * 0.5 + movement * 0.3 * np.sin(TAU * 0.037 * t))
        out = L.sweep(out, fc, 0.8, "lp", 256)
    else:
        out = L.lp(out, cut, 2)
    return L.sat(out * 0.5, 1.2) * asr(n, att, rel)[None, :]


@lru_cache(maxsize=64)
def kick_v(kind: str, vel_q: int) -> np.ndarray:
    """Kick whose click and drive follow the velocity (vel_q is velocity in 1/8 steps, 1..8)."""
    k = L.kick(kind)
    v = vel_q / 8.0
    return k * (0.55 + 0.45 * v) if v < 1 else k


@lru_cache(maxsize=64)
def hat_v(open_: bool, vel_q: int, tone: float = 1.0) -> np.ndarray:
    """Hi-hat that is darker and shorter when played softly."""
    h = L.hat(open_, tone)
    v = vel_q / 8.0
    return L.lp(h, 4000 + 8000 * v, 1) * (0.5 + 0.5 * v)


def stereo_pluck(freq: float, n: int, bright: float = 4200.0, tau: float = 0.22, pan: float = 0.0) -> np.ndarray:
    return pan2(L.v_pluck(freq, n, bright, tau), pan)


@lru_cache(maxsize=256)
def v_ping(freq: float, n: int, tau: float = 0.55, chirp: float = 0.035) -> np.ndarray:
    """A sonar / radar ping: a pure tone that starts a few percent sharp and settles within 25 ms, a faint second partial, a long exponential tail."""
    t = tt(n)
    ph = np.cumsum(freq * (1 + chirp * np.exp(-t / 0.012))) / SR
    x = np.sin(TAU * ph) + 0.12 * np.sin(TAU * 2.0 * ph) * np.exp(-t / (tau * 0.4))
    return x * np.exp(-t / tau) * np.minimum(1.0, t / 0.0015) * asr(n, 0.0, 0.05)


@lru_cache(maxsize=256)
def v_stab(notes: tuple, n: int, cut0: float = 3800.0, cut1: float = 500.0, tau: float = 0.09) -> np.ndarray:
    """A dub-techno chord stab: detuned pulse voices through a low-pass that closes fast. Stereo."""
    t = tt(n)
    out = np.zeros((2, n))
    for i, m in enumerate(notes):
        out += L.unison(float(L.mtof(m)), n, 3, 14.0, 0.7, i * 5, "pulse")
    out = L.sweep(out / np.sqrt(len(notes)), cut1 + (cut0 - cut1) * np.exp(-t / tau), 1.1, "lp", 64)
    return out * np.exp(-t / (tau * 3.0)) * asr(n, 0.001, 0.02)[None, :]


@lru_cache(maxsize=512)
def v_guitar(freq: float, n: int, bright: float = 0.6, seed: int = 0) -> np.ndarray:
    """A plucked steel/nylon string: Karplus-Strong, a soft body resonance around 200 Hz and a short pick noise. Mono."""
    x = L.v_ks(freq, n, 0.9935 + 0.0035 * bright, seed)
    r = np.random.default_rng(seed + int(freq))
    t = tt(n)
    x = x + 0.25 * L.bp(r.standard_normal(n), 1500, 6000, 1) * np.exp(-t / 0.004)
    x = L.filt(x, "peak", 210.0, 1.2, 4.0)
    return L.lp(x, 2600 + 5200 * bright, 1)


@lru_cache(maxsize=256)
def v_glock(freq: float, n: int, tau: float = 0.7) -> np.ndarray:
    """A glockenspiel: a bar with inharmonic partials at 1, 2.76 and 5.4, a bright strike, quick decay."""
    t = tt(n)
    x = np.sin(TAU * freq * t) * np.exp(-t / tau) + 0.5 * np.sin(TAU * freq * 2.76 * t) * np.exp(-t / (tau * 0.35)) + 0.25 * np.sin(TAU * freq * 5.4 * t) * np.exp(-t / (tau * 0.15))
    return x * np.minimum(1.0, t / 0.0008) * asr(n, 0.0, 0.05)


@lru_cache(maxsize=256)
def v_square_lead(freq: float, n: int, duty: float = 0.25, vib: float = 1.0, tau: float = 0.5, bits: float = 6) -> np.ndarray:
    """An 8-bit lead: a pulse wave with a delayed vibrato and a decaying level, quantised (the arcade sound). Mono."""
    t = tt(n)
    f = freq * (1 + vib * 0.006 * np.sin(TAU * 6.2 * t) * np.clip((t - 0.1) / 0.15, 0, 1))
    return L.bitcrush(L.pulse(f, n, duty), bits) * (0.55 + 0.45 * np.exp(-t / tau)) * asr(n, 0.001, 0.015)
