"""A small original sound-effect library, synthesised with numpy (no samples, no downloads), for episodes whose own
library (audio/sfx/, a gitignored part of the Motion as Code starter kit) is not available.

Writes audio/sfx/<name>_<n>.mp3 (mono, 48 kHz): the names and the "alternate takes" convention that analysis/sfx_mix.py
expects. Every sound is seeded, so a re-run gives the same files.

    python analysis/make_sfx.py [--only whoosh_soft,stamp]
"""
import argparse, subprocess, sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import butter, lfilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "audio" / "sfx"
SR = 48000


def tt(sec: float) -> np.ndarray:
    return np.arange(int(sec * SR), dtype=np.float64) / SR


def lp(x, fc, order=2):
    b, a = butter(order, min(fc, SR / 2.2), fs=SR, btype="low")
    return lfilter(b, a, x)


def hp(x, fc, order=2):
    b, a = butter(order, fc, fs=SR, btype="high")
    return lfilter(b, a, x)


def bp(x, lo, hi, order=2):
    b, a = butter(order, [lo, min(hi, SR / 2.2)], fs=SR, btype="band")
    return lfilter(b, a, x)


def noise(rng, n):
    return rng.uniform(-1, 1, n)


def adsr(n, attack, tau):
    """Fast attack, exponential decay."""
    t = np.arange(n) / SR
    e = np.exp(-t / tau)
    a = max(1, int(attack * SR))
    e[:a] *= np.linspace(0, 1, a)
    return e


def sweep_noise(rng, sec, f0, f1, q=2.5, peak=0.5, width=0.28):
    """Band-limited noise whose centre glides from f0 to f1 (state-variable filter), under a swell that peaks at `peak`."""
    n = int(sec * SR)
    x = noise(rng, n)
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
    swell = np.exp(-((t - peak) / width) ** 2)
    out = out * swell
    return out / (np.abs(out).max() + 1e-9)


def whoosh_soft(rng, k):
    return sweep_noise(rng, 0.75, 350 + 60 * k, 2400 - 300 * k, q=1.6, peak=0.5, width=0.26) * 0.9


def whoosh_fast(rng, k):
    return sweep_noise(rng, 0.42, 700 + 80 * k, 6200 - 500 * k, q=2.2, peak=0.52, width=0.2)


def ui_blip(rng, k):
    t = tt(0.16)
    f = (1318.5, 1568.0)[k % 2] * (1 + 0.04 * (1 - np.exp(-t / 0.02)))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + 0.28 * np.sin(2 * ph) + 0.08 * np.sin(3 * ph)
    return x * adsr(len(t), 0.002, 0.04)


def ui_tick(rng, k):
    t = tt(0.06)
    click = hp(noise(rng, len(t)), 2500) * np.exp(-t / 0.002)
    ping = np.sin(2 * np.pi * (2300 + 300 * k) * t) * np.exp(-t / 0.012)
    return 0.7 * click + 0.6 * ping


def mouse_click(rng, k):
    n = int(0.14 * SR)
    t = np.arange(n) / SR
    down = bp(noise(rng, n), 1800, 6000) * np.exp(-t / 0.003) + 0.9 * np.sin(2 * np.pi * (380 - 30 * k) * t) * np.exp(-t / 0.014)
    up = np.zeros(n)
    s = int(0.075 * SR)
    m = n - s
    tu = np.arange(m) / SR
    up[s:] = 0.45 * (bp(noise(rng, m), 2500, 7000) * np.exp(-tu / 0.0025) + 0.6 * np.sin(2 * np.pi * 520 * tu) * np.exp(-tu / 0.01))
    return down + up


def key_click(rng, k):
    n = int(0.09 * SR)
    t = np.arange(n) / SR
    top = bp(noise(rng, n), 1500 + 200 * k, 6500) * np.exp(-t / 0.004)
    thock = np.sin(2 * np.pi * (190 + 25 * k) * t) * np.exp(-t / 0.018)
    return 0.8 * top + 0.9 * thock


def impact_small(rng, k):
    t = tt(0.5)
    f = 55 + 130 * np.exp(-t / 0.05)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (0.11 + 0.02 * k))
    snap = lp(noise(rng, len(t)), 3500) * np.exp(-t / 0.012)
    return body + 0.5 * snap


def stamp(rng, k):
    t = tt(0.8)
    f = 38 + 95 * np.exp(-t / 0.07)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.2)
    slap = lp(noise(rng, len(t)), 2800) * np.exp(-t / 0.02)
    ring = sum(a * np.sin(2 * np.pi * fr * (1 + 0.03 * k) * t) * np.exp(-t / d) for fr, a, d in ((523, 0.12, 0.14), (1327, 0.07, 0.1), (2210, 0.04, 0.07)))
    click = hp(noise(rng, len(t)), 3000) * np.exp(-t / 0.0015)
    return body + 0.65 * slap + ring + 0.4 * click


def confirm_chime(rng, k):
    t = tt(1.2)
    notes = ((1318.5, 0.0), (1760.0, 0.09)) if k % 2 == 0 else ((1568.0, 0.0), (2093.0, 0.09))
    out = np.zeros(len(t))
    for f0, t0 in notes:
        s = int(t0 * SR)
        tn = t[: len(t) - s]
        bell = sum(a * np.sin(2 * np.pi * f0 * p * tn) * np.exp(-tn / d) for p, a, d in ((1.0, 1.0, 0.45), (2.0, 0.35, 0.3), (2.76, 0.18, 0.2), (5.4, 0.08, 0.09)))
        bell *= np.minimum(1, tn / 0.002)
        out[s:] += bell
    return out


def scan_sweep(rng, k):
    sec = 1.7
    n = int(sec * SR)
    a = sweep_noise(rng, sec, 250, 4200, q=4.0, peak=0.62, width=0.45)
    t = np.arange(n) / SR
    f = 300 * (4200 / 300) ** (t / sec)
    whistle = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.18
    env = np.minimum(1, t / 0.08) * np.minimum(1, (sec - t) / 0.35)
    return (a * 0.8 + whistle) * env


SOUNDS = {
    "whoosh_soft": (whoosh_soft, 2), "whoosh_fast": (whoosh_fast, 2), "ui_blip": (ui_blip, 2), "ui_tick": (ui_tick, 2),
    "mouse_click": (mouse_click, 2), "key_click": (key_click, 3), "impact_small": (impact_small, 2), "stamp": (stamp, 2),
    "confirm_chime": (confirm_chime, 2), "scan_sweep": (scan_sweep, 2),
}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="")
    args = ap.parse_args()
    only = {s for s in args.only.split(",") if s}
    OUT.mkdir(parents=True, exist_ok=True)
    for name, (fn, takes) in SOUNDS.items():
        if only and name not in only:
            continue
        for k in range(takes):
            rng = np.random.default_rng(1000 * (list(SOUNDS).index(name) + 1) + k)
            x = np.asarray(fn(rng, k), dtype=np.float64)
            x = x - x.mean()
            x = x / (np.abs(x).max() + 1e-9) * 0.89
            f = int(0.004 * SR)  # a 4 ms fade at the end: no click where the file stops
            x[-f:] *= np.linspace(1, 0, f)
            wav = OUT / f"{name}_{k + 1}.wav"
            sf.write(str(wav), x.astype(np.float32), SR)
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-codec:a", "libmp3lame", "-b:a", "192k", str(OUT / f"{name}_{k + 1}.mp3")], check=True)
            wav.unlink()
            print(f"{name}_{k + 1}.mp3  {len(x) / SR:.2f}s", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
