"""sound_slate.py: the sound of the chalkboard world for the Rattle video (original numpy/scipy synthesis, seeded, nothing sampled).
Writes mono 48 kHz 192 kbps takes into Motion_as_kit/audio/sfx (the shared, git-ignored library): chalk_scratch_1..3, chalk_tap_1..3, eraser_swipe_1..2,
board_slide_1..2, board_crack_1..2 (each take peak-normalised to -1 dBFS before the encode, 4 ms / 12 ms edge fades, like make_sfx.py).
    ~/hermes-run/venv-media/bin/python episodes/2026-12-20-rattle/sound_slate.py [--out DIR]
Placement (sfx_cues.py): chalk_scratch raw, chalk_tap onset, eraser_swipe peak, board_slide raw (its landing knock is 0.98 s after the cue), board_crack onset.
"""
import argparse
import sys
from pathlib import Path

import numpy as np

KIT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(KIT / "analysis"))
import synth_lib as L  # noqa: E402
from synth_lib import SR, ns  # noqa: E402


def smooth_noise(r, n, rate_hz):
    """slowly varying 0..1 noise (a lowpassed random signal)"""
    x = L.lp(r.standard_normal(n), rate_hz, 2)
    x = x / (np.abs(x).max() + 1e-9)
    return 0.5 + 0.5 * x


def env(n, att, rel):
    e = np.ones(n)
    a, b = max(1, int(att * SR)), max(1, int(rel * SR))
    e[:a] = np.linspace(0, 1, a) ** 1.5
    e[-b:] *= np.linspace(1, 0, b) ** 1.3
    return e


def impulses(r, n, rate, tau, seed_amp=1.0, ramp=None):
    """random clicks (stick-slip), each shaped with a short exponential, `rate` per second (optionally ramped)"""
    x = np.zeros(n)
    t = 0.0
    while True:
        rr = rate * (1 + (ramp - 1) * t * SR / n) if ramp else rate
        t += r.exponential(1.0 / max(5.0, rr))
        i = int(t * SR)
        if i >= n:
            break
        x[i] += seed_amp * (0.4 + 0.6 * r.random()) * (1 if r.random() < 0.5 else -1)
    k = np.exp(-np.arange(int(tau * 6 * SR)) / (tau * SR))
    return np.convolve(x, k)[:n]


def finish(x):
    x = L.fade_edges(x, 0.004, 0.012)
    return x / (np.abs(x).max() + 1e-9) * 10 ** (-1 / 20)


def chalk_scratch(k):
    r = np.random.default_rng(100 + k)
    n = ns(0.62 + 0.12 * k)
    base = L.bp(r.standard_normal(n), 2000, 7800, 2)
    grain = 0.45 + 0.55 * smooth_noise(r, n, 46)
    stick = L.hp(impulses(r, n, 150 + 40 * k, 0.0016, 1.0), 1500, 2)
    x = base * grain * 0.8 + stick * 0.9
    wob = 1 + 0.18 * np.sin(2 * np.pi * (2.6 + 0.7 * k) * np.arange(n) / SR + k)
    x = L.filt(x, "peak", 3400, 0.8, 4.0) * env(n, 0.03, 0.10) * wob
    return finish(x)


def chalk_tap(k):
    r = np.random.default_rng(200 + k)
    n = ns(0.12)
    t = np.arange(n) / SR
    burst = L.bp(r.standard_normal(n), 1800 + 300 * k, 9000, 2) * np.exp(-t / 0.012)
    body = np.sin(2 * np.pi * (640 + 90 * k) * t) * np.exp(-t / 0.011) * 0.5
    x = burst + body
    return finish(x)


def eraser_swipe(k):
    r = np.random.default_rng(300 + k)
    n = ns(0.92 + 0.1 * k)
    t = np.linspace(0, 1, n)
    swell = np.sin(np.pi * np.clip(t * 1.05, 0, 1)) ** 2
    felt = L.lp(L.hp(r.standard_normal(n), 260, 2), 2600, 2) * (0.6 + 0.4 * smooth_noise(r, n, 14))
    dustn = L.hp(r.standard_normal(n), 5200, 2) * 0.25 * (0.5 + 0.5 * smooth_noise(r, n, 30))
    x = (felt + dustn) * swell
    return finish(x)


def board_slide(k):
    r = np.random.default_rng(400 + k)
    n = ns(1.65)
    t = np.arange(n) / SR
    # the board rides up in its track: a low swell, a clatter of the rollers, the knock of the landing at 0.98 s, a short rattle tail
    # (a mid-range layer carries every low part, so the sound still exists on a phone speaker)
    sw = np.sin(np.pi * np.clip(t / 1.0, 0, 1)) ** 1.6
    rumble = L.bp(r.standard_normal(n), 90, 420, 2) * sw * 0.7
    clatter = L.bp(impulses(r, n, 46, 0.004, 1.0, ramp=1.8), 500, 3200, 2) * sw * 1.5
    x = rumble + clatter
    tl = 0.98
    i0 = int(tl * SR)
    m = n - i0
    tt_ = np.arange(m) / SR
    thud = np.sin(2 * np.pi * (150 - 70 * (1 - np.exp(-tt_ / 0.05))) * tt_) * np.exp(-tt_ / 0.12) * 0.9
    knock = L.bp(r.standard_normal(m), 300, 1300, 2) * np.exp(-tt_ / 0.045) * 2.2
    click = L.bp(r.standard_normal(m), 700, 5200, 2) * np.exp(-tt_ / 0.012) * 1.6
    x[i0:] += thud + knock + click
    for j, (dt, a) in enumerate([(0.07, 1.0), (0.15, 0.75), (0.24, 0.55), (0.34, 0.38), (0.46, 0.22)]):
        i = i0 + int(dt * SR) + int(r.integers(-80, 80))
        mm = min(int(0.06 * SR), n - i)
        if mm > 0:
            seg = L.bp(r.standard_normal(mm), 450 + 220 * j, 2800, 2) * np.exp(-np.arange(mm) / (0.013 * SR)) * a
            x[i:i + mm] += seg
    x *= env(n, 0.02, 0.25)
    return finish(x)


def board_crack(k):
    r = np.random.default_rng(500 + k)
    n = ns(0.9)
    t = np.arange(n) / SR
    crack = L.bp(r.standard_normal(n), 1200, 8500, 2) * np.exp(-t / 0.022) * 3.2
    knock = L.bp(r.standard_normal(n), 260, 1100, 2) * np.exp(-t / 0.055) * 2.4
    body = np.sin(2 * np.pi * (115 - 50 * (1 - np.exp(-t / 0.09))) * t) * np.exp(-t / 0.16) * 0.8
    body2 = np.sin(2 * np.pi * 232 * t) * np.exp(-t / 0.09) * 0.9
    x = crack + knock + body + body2
    for j, (dt, a) in enumerate([(0.07, 1.6), (0.13, 1.2), (0.21, 0.8), (0.3, 0.5)]):
        i = int(dt * SR) + int(r.integers(-60, 60))
        mm = min(int(0.05 * SR), n - i)
        if mm > 0:
            x[i:i + mm] += L.bp(r.standard_normal(mm), 700 + 260 * j, 3200, 2) * np.exp(-np.arange(mm) / (0.011 * SR)) * a
    return finish(x)


SOUNDS = {"chalk_scratch": (chalk_scratch, 3), "chalk_tap": (chalk_tap, 3), "eraser_swipe": (eraser_swipe, 2), "board_slide": (board_slide, 2), "board_crack": (board_crack, 2)}

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(KIT / "audio" / "sfx"))
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    for name, (fn, takes) in SOUNDS.items():
        for k in range(takes):
            x = fn(k)
            f = out / f"{name}_{k + 1}.mp3"
            L.encode_mp3(x, f, 192)
            print(f"{f.name}: {len(x) / SR:.2f} s, peak {20 * np.log10(np.abs(x).max()):.1f} dBFS")
