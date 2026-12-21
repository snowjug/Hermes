"""Measurement helpers of the Magnitude Short's sound (audio helper): bar tables, band levels, per-word voice margins, silence, clicks, seam.
Everything here is a measurement on files (nobody can listen). Run as a script for the bar table of a wav:
    python snd/measure.py bars work/audio/cand1.wav
"""
import json, math, subprocess, sys
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfilt

KIT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(KIT / "analysis"))
SR = 48000
EP = Path(__file__).resolve().parents[1]


def decode(path, ch=2, sr=SR):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-vn", "-ac", str(ch), "-ar", str(sr), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, ch).T.copy()


def band(x, lo, hi, order=4):
    """band-passed copy (Butterworth sos); lo=None -> low-pass, hi=None -> high-pass"""
    if lo is None:
        sos = butter(order, hi, "lp", fs=SR, output="sos")
    elif hi is None:
        sos = butter(order, lo, "hp", fs=SR, output="sos")
    else:
        sos = butter(order, [lo, hi], "bp", fs=SR, output="sos")
    return sosfilt(sos, x, axis=-1)


def db(x, floor=-120.0):
    return 10 * math.log10(max(float(x), 1e-12)) if x > 0 else floor


def rms_db(x):
    return db(float(np.mean(np.asarray(x, np.float64) ** 2)))


BANDS = {"low": (None, 200), "mid": (200, 1000), "pres": (1000, 4000), "hi": (4000, None)}


def bar_table(x, d0=0.2, bpm=150.0, n=None):
    bar = 240.0 / bpm
    m = x.mean(axis=0) if x.ndim == 2 else x
    n = n or int((len(m) / SR - d0) / bar + 1)
    bb = {k: band(m, *v) for k, v in BANDS.items()}
    rows = []
    for b in range(-1, n):
        t0, t1 = d0 + b * bar, min(d0 + (b + 1) * bar, len(m) / SR)
        if t0 < 0:
            t0 = 0.0
        if t1 <= t0:
            continue
        i0, i1 = int(t0 * SR), int(t1 * SR)
        rows.append((b, t0, t1, rms_db(m[i0:i1]), {k: rms_db(v[i0:i1]) for k, v in bb.items()}))
    return rows


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "bars":
        x = decode(sys.argv[2])
        for b, t0, t1, tot, bd in bar_table(x):
            print(f"bar {b:>2} {t0:6.2f}-{t1:6.2f}  total {tot:6.1f}  " + "  ".join(f"{k} {v:6.1f}" for k, v in bd.items()))


# ---------------------------------------------------------------- the mixer's own music path, replicated (sfx_mix.py) to size db / duck without a full mix
def voice_env(vo):
    """sfx_mix.py's follower of the voice (5 ms steps, attack 10 ms, release 180 ms), normalised by the 99th percentile: sm in 0..1"""
    n = len(vo)
    hop = int(0.005 * SR)
    env = np.sqrt(np.convolve(vo ** 2, np.ones(hop * 4) / (hop * 4), mode="same"))
    env = env / (np.percentile(env, 99) + 1e-9)
    sm = np.zeros_like(env)
    a_att, a_rel = np.exp(-1 / (0.010 * SR)), np.exp(-1 / (0.180 * SR))
    prev = 0.0
    for i in range(0, n, hop):
        e = float(env[i])
        coef = (a_att if e > prev else a_rel) ** hop
        prev = coef * prev + (1 - coef) * e
        sm[i:i + hop] = prev
    return sm


def music_stem(music_wav, voice_mp3, db_, duck, fade_in=0.01, fade_out=0.01, n=None):
    vo = decode(voice_mp3, 1)[0]
    n = n or int(29.792 * SR)
    vo = np.pad(vo[:n], (0, max(0, n - len(vo))))
    m = decode(music_wav, 2)[:, :n]
    m = np.pad(m, ((0, 0), (0, n - m.shape[1])))
    vo_db = 20 * np.log10(np.sqrt((vo[np.abs(vo) > 1e-4] ** 2).mean()) + 1e-9)
    m_db = 20 * np.log10(np.sqrt((m ** 2).mean()) + 1e-9)
    g = 10 ** ((vo_db + db_ - m_db) / 20)
    fi, fo = int(fade_in * SR), int(fade_out * SR)
    ramp = np.ones(n, np.float32)
    ramp[:fi] = np.linspace(0, 1, fi)
    ramp[n - fo:] = np.linspace(1, 0, fo)
    sm = voice_env(vo)
    mduck = 10 ** (-duck * np.clip(sm, 0, 1) / 20)
    return vo, m * (g * ramp * mduck)[None, :], sm


def margin(vo, ms):
    from qa_audio import voice_margin
    return voice_margin(vo[None, :], ms)
