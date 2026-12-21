"""The Rattle Short's voice chain (audio helper, round 2): applied to the voice stem INSIDE the mix (sfx_cues.py wraps sfx_mix's decode() of audio/voiceover.mp3), before the
sum, the duck follower and the stems. audio/voiceover* is never edited (the word timings are in the render's source hash).

  de-ess   (SND-A11)  a split-band de-esser on 6.5-9 kHz: the band's own 4 ms envelope above -40 dBFS takes the band down, up to 3 dB at its peaks (-28 dBFS and up)
  EQ       (SND-A11)  -1.5 dB bell at 250 Hz (Q 0.9: the body a phone cannot play and the music's neighbour), +1.5 dB bell at 3.2 kHz (Q 0.8: presence)
  rides    (SND-A5)   the soft sentence-final words get their level back: +2.5 dB 'preview.' / 'days.', +2 dB 'list.' / 'runs.', 5 ms raised-cosine ramps
  limit    (SND-A2)   a fast peak limiter on the voice (-9.5 dBFS, 2 ms look-ahead, 30 ms release): the master limiter's bites on 'bounds' / 'crashes' / 'build.' were the voice's own peaks

    process(vo, rides)  vo: mono float32 at 48 kHz; rides: [(t0, t1, dB)] -> processed float32 (same length)
"""
import numpy as np
from scipy.signal import butter, sosfiltfilt

import synth_lib as L  # the kit's biquads (snd/measure.py, imported by the cue sheet's other helpers, puts analysis/ on the path)

SR = 48000
CFG = {
    "deess": {"lo": 6500.0, "hi": 9000.0, "thr_db": -40.0, "ref_db": -28.0, "max_db": 3.0, "att_ms": 1.0, "rel_ms": 18.0},
    "eq": [("peak", 250.0, 0.9, -1.5), ("peak", 3200.0, 0.8, 1.5)],
    "ramp_s": 0.005,
    "limit": (-9.5, 2.0, 30.0),        # (ceiling dBFS, look-ahead ms, release ms) of the voice's own peak limiter; None = off
}


def _follow(x_db, att_ms, rel_ms, hop):
    """peak-following of a gain-reduction curve (dB, >= 0) at `hop` samples per step: fast attack, slower release"""
    a = np.exp(-hop / (att_ms * 1e-3 * SR))
    r = np.exp(-hop / (rel_ms * 1e-3 * SR))
    y = np.empty_like(x_db)
    p = 0.0
    for i, v in enumerate(x_db):
        c = a if v > p else r
        p = c * p + (1 - c) * v
        y[i] = p
    return y


def deess(x, c=None):
    c = c or CFG["deess"]
    sos = butter(4, [c["lo"], c["hi"]], "bp", fs=SR, output="sos")
    sib = sosfiltfilt(sos, x.astype(np.float64))
    w = int(0.004 * SR)
    env = np.sqrt(np.convolve(sib ** 2, np.ones(w) / w, mode="same"))
    gr = np.clip((20 * np.log10(env + 1e-9) - c["thr_db"]) / (c["ref_db"] - c["thr_db"]), 0.0, 1.0) * c["max_db"]
    hop = 48                                                   # 1 ms steps; the curve is interpolated back to samples
    g = _follow(gr[::hop], c["att_ms"], c["rel_ms"], hop)
    gi = np.interp(np.arange(len(x)), np.arange(len(g)) * hop, g)
    return x - sib * (1.0 - 10 ** (-gi / 20)), gi


def ride_curve(n, rides, ramp=None):
    ramp = CFG["ramp_s"] if ramp is None else ramp
    g = np.ones(n)
    for t0, t1, db in rides:
        a, b = int(round(t0 * SR)), int(round(t1 * SR))
        r = max(2, int(round(ramp * SR)))
        up = 10 ** (db / 20)
        c = np.ones(n)
        i0 = max(0, a - r)
        c[i0:a] = 1 + (up - 1) * (0.5 - 0.5 * np.cos(np.linspace(0, np.pi, a - i0)))
        c[a:b] = up
        j1 = min(n, b + r)
        c[b:j1] = 1 + (up - 1) * (0.5 + 0.5 * np.cos(np.linspace(0, np.pi, j1 - b)))
        g = np.maximum(g, c) if db > 0 else np.minimum(g, c)
    return g


def peak_limit(x, ceil_db, look_ms, rel_ms):
    """A fast look-ahead peak limiter on the voice alone (1 ms blocks: the gain is the minimum needed over the next look_ms, ramped in over look_ms, released with a time constant of rel_ms): the
    voice's own plosive and vowel peaks (-2.5 dBFS, 18 dB over its RMS) sit 4-5 dB above where the loudness target leaves the master's ceiling, so the master limiter was taking 3-4.7 dB off the whole
    mix on every 'b' and 'k' (the key words 'bounds', 'crashes', 'build.'): here the peak is shaved for a few ms and the word body keeps its level. Returns (y, gain curve)."""
    c = 10 ** (ceil_db / 20)
    B = SR // 1000
    n = len(x)
    nb = int(np.ceil(n / B))
    env = np.pad(np.abs(x), (0, nb * B - n)).reshape(nb, B).max(axis=1)
    need = np.minimum(1.0, c / np.maximum(env, 1e-9))
    la = max(1, int(look_ms))
    win = np.lib.stride_tricks.sliding_window_view(np.pad(need, (0, la), constant_values=1.0), la + 1)
    att = win.min(axis=1)
    cs = np.concatenate([np.full(la, att[0]), att])
    cum = np.concatenate([[0.0], np.cumsum(cs)])
    gs = (cum[la + 1:la + 1 + nb] - cum[0:nb]) / (la + 1)
    rel = 1.0 - np.exp(-1.0 / rel_ms)
    g = np.empty(nb)
    prev = 1.0
    for k in range(nb):
        v = prev + (1.0 - prev) * rel
        prev = gs[k] if gs[k] < v else v
        g[k] = prev
    gm = np.minimum(g, np.minimum(np.concatenate([[1.0], g[:-1]]), np.concatenate([g[1:], [1.0]])))
    gi = np.interp(np.arange(n), (np.arange(nb) + 0.5) * B, gm)
    gi = np.minimum(gi, c / np.maximum(np.abs(x), 1e-9))     # a guard that should never act
    return x * gi, gi


def process(vo, rides=(), cfg=None):
    x = np.asarray(vo, np.float64)
    x, _ = deess(x)
    for kind, f, q, g in CFG["eq"]:
        x = L.filt(x, kind, f, q, g)
    x = x * ride_curve(len(x), rides)
    if CFG["limit"]:
        x, _ = peak_limit(x, *CFG["limit"])
    return x.astype(np.float32)
