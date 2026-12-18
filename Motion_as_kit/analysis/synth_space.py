"""synth_space: space, width and voice-pocket tools for make_music.py.

* plate / hall / room reverbs: impulse responses synthesised from noise (band-wise decay, a diffusion build-up, early reflections, decorrelated
  left/right tails, a faint plate shimmer), convolved with FFT overlap-add. ir_metrics() measures what was built (RT60 per octave band, left/right
  correlation) so the design can be checked without listening.
* width that folds to mono: M/S widening above a corner (mid untouched), a modulated-delay stereo chorus, mono_fold_report() per octave band.
* voice pocket: speech windows from data/lyrics.json (or the voice file), a smooth mask, and a dynamic EQ dip (about 3 kHz, -3 dB by default) on
  the music only while the voice speaks (an exact morph between the flat and the dipped signal, so no extra phase artefacts).
"""
from __future__ import annotations

import subprocess
from pathlib import Path

import numpy as np
from scipy import signal as sg

import synth_lib as L
from synth_lib import SR, TAU

_IR: dict = {}

# kind -> (predelay s, diffusion build-up s, early reflections, band decay multipliers for <300, 300-3k, 3k-8k, >8k Hz, left/right correlation of the early part, shimmer depth)
SPACES = {
    "plate": dict(pre=0.003, build=0.004, early=0, mult=(0.85, 1.0, 0.95, 0.55), corr=0.3, shimmer=0.04),
    "hall": dict(pre=0.028, build=0.045, early=14, mult=(1.15, 1.0, 0.55, 0.28), corr=0.15, shimmer=0.0),
    "room": dict(pre=0.006, build=0.010, early=8, mult=(1.0, 1.0, 0.7, 0.4), corr=0.4, shimmer=0.0),
}


def space_ir(kind: str = "plate", rt60: float = 1.8, predelay: float | None = None, seed: int = 1, bright: float = 1.0, width: float = 1.0) -> np.ndarray:
    """Stereo impulse response, energy-normalised. rt60 is the mid-band decay time (seconds) for 60 dB; bright scales the high-band decay; width 0..1."""
    sp = SPACES[kind]
    key = (kind, round(rt60, 3), None if predelay is None else round(predelay, 4), seed, round(bright, 2), round(width, 2))
    if key in _IR:
        return _IR[key]
    pre = sp["pre"] if predelay is None else predelay
    n = ns_(pre + rt60 * 1.15 + 0.1)
    t = np.arange(n) / SR
    rng = np.random.default_rng(seed * 977 + 13)
    common = rng.standard_normal(n)
    mult = list(sp["mult"])
    mult[2] *= bright
    mult[3] *= bright
    out = np.zeros((2, n))
    edges = [(None, 300), (300, 3000), (3000, 8000), (8000, None)]
    for ch in range(2):
        r = np.random.default_rng(seed * 977 + 31 + ch * 17)
        own = r.standard_normal(n)
        # the early part is partly shared between the channels (centre image), the late tail is independent (width 1) or fully shared (width 0)
        mix = np.clip(sp["corr"] + (1 - sp["corr"]) * np.clip((t - pre) / 0.12, 0, 1), 0, 1) * width
        base = np.sqrt(1 - mix) * common + np.sqrt(mix) * own
        body = np.zeros(n)
        for (lo, hi), m in zip(edges, mult):
            seg = base
            if lo and hi:
                seg = L.bp(base, lo, hi, 2)
            elif lo:
                seg = L.hp(base, lo, 2)
            else:
                seg = L.lp(base, hi, 2)
            body += seg * 10 ** (-3 * np.maximum(t - pre, 0) / max(rt60 * m, 0.05))
        body *= 1 - np.exp(-np.maximum(t - pre, 0) / max(sp["build"], 1e-3))
        body[t < pre] = 0
        if sp["shimmer"]:
            body *= 1 + sp["shimmer"] * np.sin(TAU * (7.0 + 2 * ch) * t + ch)
        ref = np.sqrt((body[ns_(pre + 0.02): ns_(pre + 0.12)] ** 2).mean()) + 1e-12
        for k in range(sp["early"]):  # early reflections within about 90 ms, a few times louder than the diffuse level around them
            ti = pre + 0.004 + 0.085 * (k + r.uniform(0.2, 1.0)) / max(sp["early"], 1)
            j = int(ti * SR)
            if j < n:
                body[j] += (3.0 / (1 + 0.35 * k)) * ref * (1 if r.uniform() > 0.5 else -1)
        out[ch] = body
    out /= np.sqrt((out ** 2).sum(axis=1, keepdims=True)) + 1e-12
    _IR[key] = out
    return out


def ns_(s: float) -> int:
    return max(1, int(round(s * SR)))


def reverb(x: np.ndarray, kind: str = "plate", rt60: float = 1.8, wet: float = 0.3, predelay: float | None = None, seed: int = 1, bright: float = 1.0,
           send_hp: float = 160.0, send_lp: float = 0.0, width: float = 1.0, wet_only: bool = False) -> np.ndarray:
    """Convolution reverb. The send is mono-summed, high-passed (the low end stays dry) and optionally low-passed; the return is stereo."""
    ir = space_ir(kind, rt60, predelay, seed, bright, width)
    m = x.mean(axis=0) if x.ndim == 2 else x
    if send_hp:
        m = L.hp(m, send_hp, 1)
    if send_lp:
        m = L.lp(m, send_lp, 1)
    w = sg.oaconvolve(np.stack([m, m]), ir, axes=-1)[:, : x.shape[-1]] * wet
    return w if wet_only else L.stereo(x) + w


def _rt60_band(ir: np.ndarray, lo: float, hi: float) -> float:
    y = L.bp(ir, lo, hi, 2)
    e = np.cumsum((y ** 2)[::-1])[::-1]
    e = 10 * np.log10(e / e[0] + 1e-30)
    i5, i25 = np.argmax(e < -5), np.argmax(e < -25)
    if i25 <= i5:
        return float("nan")
    return float(3 * (i25 - i5) / SR)  # T20 extrapolated to 60 dB


def ir_metrics(ir: np.ndarray) -> dict:
    """RT60 of the left channel per octave band (125 / 500 / 2000 / 8000 Hz), and the correlation of the two channels (first 80 ms and whole tail)."""
    out = {f"rt60_{c}": round(_rt60_band(ir[0], c / 1.41, c * 1.41), 2) for c in (125, 500, 2000, 8000)}
    k = ns_(0.08)
    out["corr_early"] = round(float(np.corrcoef(ir[0][:k], ir[1][:k])[0, 1]), 2)
    out["corr_late"] = round(float(np.corrcoef(ir[0][k:], ir[1][k:])[0, 1]), 2)
    return out


# ------------------------------------------------------------------ width that folds to mono
def widen_ms(x: np.ndarray, side_db: float = 2.0, corner: float = 300.0) -> np.ndarray:
    """Raise the side signal above `corner` (the mid is untouched, so the mono fold is exactly the same signal); below it the image stays centred."""
    m, s = (x[0] + x[1]) / 2, (x[0] - x[1]) / 2
    s_hi = L.hp(s, corner, 2)
    s = s - s_hi + s_hi * L.dbg(side_db)
    return np.stack([m + s, m - s])


def chorus(x: np.ndarray, depth_ms: float = 6.0, rate: float = 0.35, mix: float = 0.3, seed: int = 0) -> np.ndarray:
    """Stereo chorus: two slowly modulated delays (opposite phase left/right) blended under the dry signal. A modest mix folds to mono without cancelling."""
    xs = L.stereo(x)
    n = xs.shape[-1]
    t = np.arange(n) / SR
    out = np.empty_like(xs)
    for ch in range(2):
        ph = TAU * rate * t + (0 if ch == 0 else np.pi) + seed
        d = (depth_ms * 1e-3 * SR) * (1.0 + 0.6 * np.sin(ph) + 0.15 * np.sin(2.7 * ph)) + 2.0
        idx = np.clip(np.arange(n) - d, 0, n - 1)
        wet = np.interp(idx, np.arange(n), xs[ch])
        out[ch] = (1 - mix) * xs[ch] + mix * wet
    return out


def mono_fold_report(x: np.ndarray) -> dict:
    """Loss in dB when the stereo file is folded to mono, per octave band and overall (0 = identical channels; -3 = unrelated; below -6: cancellation)."""
    res = {}
    for c in (62, 125, 250, 500, 1000, 2000, 4000, 8000):
        l, r = L.bp(x[0], c / 1.41, min(c * 1.41, SR * 0.45), 2), L.bp(x[1], c / 1.41, min(c * 1.41, SR * 0.45), 2)
        st = np.sqrt(((l ** 2).mean() + (r ** 2).mean()) / 2) + 1e-12
        mo = np.sqrt((((l + r) / 2) ** 2).mean()) + 1e-12
        res[c] = round(20 * np.log10(mo / st), 2)
    return res


# ------------------------------------------------------------------ the voice pocket
def speech_windows_from_lyrics(lines: list, gap: float = 0.28) -> list[tuple[float, float]]:
    """[(start, end)] of the speech from data/lyrics.json's lines (word times), words closer than `gap` seconds joined."""
    spans = sorted((w["start"], w["end"]) for l in lines for w in l.get("words", []) if w.get("end", 0) > w.get("start", 0))
    out: list[list[float]] = []
    for a, b in spans:
        if out and a - out[-1][1] <= gap:
            out[-1][1] = max(out[-1][1], b)
        else:
            out.append([a, b])
    return [(a, b) for a, b in out]


def speech_windows_from_audio(path, thresh_db: float = -38.0, gap: float = 0.28) -> list[tuple[float, float]]:
    """Speech windows from a voice file (any ffmpeg format): 10 ms RMS above `thresh_db` re the file's loud level."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True, check=True).stdout
    v = np.frombuffer(raw, dtype=np.float32)
    hop = 160
    k = len(v) // hop
    r = np.sqrt((v[: k * hop].reshape(k, hop) ** 2).mean(1) + 1e-12)
    db = 20 * np.log10(r / (np.percentile(r, 98) + 1e-9))
    on = db > thresh_db
    spans, i = [], 0
    while i < k:
        if on[i]:
            j = i
            while j < k and on[j]:
                j += 1
            spans.append([i * 0.01, j * 0.01])
            i = j
        else:
            i += 1
    out: list[list[float]] = []
    for a, b in spans:
        if out and a - out[-1][1] <= gap:
            out[-1][1] = b
        else:
            out.append([a, b])
    return [(a, b) for a, b in out]


def voice_mask(windows, n: int, pre: float = 0.03, post: float = 0.14, attack: float = 0.012, release: float = 0.22) -> np.ndarray:
    """0..1 per sample: 1 while the voice speaks (windows widened by pre/post), smoothed with a fast attack and a slower release."""
    m = np.zeros(n)
    for a, b in windows:
        i0, i1 = max(0, int((a - pre) * SR)), min(n, int((b + post) * SR))
        if i1 > i0:
            m[i0:i1] = 1.0
    hop = 48
    k = (n + hop - 1) // hop
    c = m[::hop][:k]
    out = np.empty(k)
    cur = 0.0
    ka, kr = 1 - np.exp(-hop / (attack * SR)), 1 - np.exp(-hop / (release * SR))
    for i in range(k):
        cur += ((ka if c[i] > cur else kr)) * (c[i] - cur)
        out[i] = cur
    return np.interp(np.arange(n), np.arange(k) * hop + hop / 2, out)


def voice_dip(x: np.ndarray, mask: np.ndarray, depth_db: float = 3.0, bands=((3000.0, 0.8, 0.85), (1400.0, 0.9, 0.45), (6500.0, 0.8, 0.35))) -> np.ndarray:
    """Dynamic EQ on the music: while the mask is 1 the bands are cut (centre Hz, Q, share of depth_db), when 0 the signal is untouched. The result is
    x + mask * (dipped(x) - x), a linear morph, so there are no switching artefacts and the dip depth follows the mask exactly."""
    y = x
    for fc, q, share in bands:
        y = L.filt(y, "peak", fc, q, -depth_db * share)
    return x + mask * (y - x)
