"""An original music bed for an episode, synthesised from scratch with numpy (seeded; no samples, no downloads, so no
licence or Content ID question). Bright, ~108 bpm, G major, I-V-vi-IV: a soft pad, a pluck arpeggio, a bass line and light
drums that come in after two bars. Writes episodes/<EPISODE>/audio/music_raw.wav (48 kHz stereo, ~40 s); episode.json's
"music" block sets its level under the voice and how far it ducks (analysis/sfx_mix.py).

    EPISODE=<id> python analysis/make_music.py [--seconds 40] [--bpm 108]
"""
import argparse, sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import butter, lfilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ep import EP  # noqa: E402

SR = 48000


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def lp(x, fc, order=2):
    b, a = butter(order, min(fc, SR / 2.2), fs=SR, btype="low")
    return lfilter(b, a, x)


def env(n, attack, release):
    e = np.ones(n)
    a, r = max(1, int(attack * SR)), max(1, int(release * SR))
    e[:a] = np.linspace(0, 1, min(a, n))[: min(a, n)]
    if r < n:
        e[-r:] *= np.linspace(1, 0, r)
    return e


def saw(freq, n, harmonics=9, cents=0.0, phase=0.0):
    t = np.arange(n) / SR
    f = freq * 2 ** (cents / 1200)
    out = np.zeros(n)
    for h in range(1, harmonics + 1):
        if f * h > SR / 2.5:
            break
        out += np.sin(2 * np.pi * f * h * t + phase * h) / h
    return out


def pad(notes, n, rng):
    out = np.zeros(n)
    for m in notes:
        for d in (-8, 0, 7):
            out += saw(hz(m), n, 8, d + rng.uniform(-2, 2), rng.uniform(0, 6))
    return lp(out, 2600) / (len(notes) * 3) * env(n, 0.55, 0.7)


def pluck(freq, n, rng, damping=0.994):
    """Karplus-Strong string with a brighter first period, a touch of detune from the seed."""
    period = max(2, int(SR / freq))
    buf = rng.uniform(-1, 1, period)
    out = np.empty(n)
    pos = 0
    while pos < n:
        take = min(period, n - pos)
        out[pos:pos + take] = buf[:take]
        buf = damping * 0.5 * (buf + np.roll(buf, -1))
        pos += take
    return out * env(n, 0.002, 0.06)


def bass_note(freq, n):
    t = np.arange(n) / SR
    x = np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(2 * np.pi * freq * 2 * t) * np.exp(-t * 9) + 0.12 * lp(saw(freq, n, 12), 500)
    return x * np.exp(-t * 4.2) * env(n, 0.004, 0.05)


def kick(n):
    t = np.arange(n) / SR
    f = 46 + 90 * np.exp(-t * 32)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9) + 0.25 * np.exp(-t * 400) * np.sin(2 * np.pi * 1800 * t)


def clap(n, rng):
    t = np.arange(n) / SR
    x = rng.uniform(-1, 1, n)
    x = lp(x, 7000) - lp(x, 1100)
    bursts = sum(np.exp(-np.maximum(t - d, 0) * 70) * (t >= d) for d in (0.0, 0.011, 0.022))
    return x * (0.5 * bursts + 0.5 * np.exp(-t * 20))


def hat(n, rng, open_=False):
    t = np.arange(n) / SR
    x = rng.uniform(-1, 1, n)
    x = x - lp(x, 6500)
    return x * np.exp(-t * (16 if open_ else 70))


def place(buf, sound, start, gain, pan=0.0):
    a = (pan + 1) * np.pi / 4
    end = min(buf.shape[1], start + len(sound))
    if start < end:
        seg = sound[: end - start] * gain
        buf[0, start:end] += seg * np.cos(a)
        buf[1, start:end] += seg * np.sin(a)


def reverb(x, amount, rng, seconds=2.0):
    ir_n = int(seconds * SR)
    t = np.arange(ir_n) / SR
    ir = lp(rng.uniform(-1, 1, ir_n) * np.exp(-t * 3.4 / seconds), 5200)
    ir /= np.sqrt((ir ** 2).sum()) + 1e-9
    block = 1 << 16
    nfft = 1 << int(np.ceil(np.log2(block + ir_n)))
    irf = np.fft.rfft(ir, nfft)
    wet = np.zeros(len(x) + ir_n)
    for i in range(0, len(x), block):
        seg = x[i:i + block]
        y = np.fft.irfft(np.fft.rfft(seg, nfft) * irf, nfft)[: len(seg) + ir_n]
        wet[i:i + len(y)] += y
    return amount * wet[: len(x)]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--seconds", type=float, default=40.0)
    ap.add_argument("--bpm", type=float, default=108.0)
    args = ap.parse_args()
    rng = np.random.default_rng(20261218)
    beat = 60.0 / args.bpm
    bar_n = int(4 * beat * SR)
    total = int(args.seconds * SR)
    bars = int(np.ceil(total / bar_n))
    # G, D, Em, C: pad voicings, arpeggio notes, bass roots (midi)
    pads = [[55, 59, 62], [57, 62, 66], [55, 59, 64], [55, 60, 64]]
    arps = [[67, 71, 74, 79], [69, 74, 78, 81], [67, 71, 76, 79], [67, 72, 76, 79]]
    roots = [43, 50, 40, 48]
    pattern = [0, -1, 2, 1, 3, -1, 2, -1, 0, 1, -1, 2, 3, 2, 1, -1]  # 16th steps, -1 = rest
    pads_buf, keys_buf, drums_buf = (np.zeros((2, total + bar_n)) for _ in range(3))
    kick_s, clap_s = kick(int(0.4 * SR)), clap(int(0.22 * SR), rng)
    for b in range(bars):
        c = b % 4
        s0 = b * bar_n
        full = b >= 2
        place(pads_buf, pad(pads[c], bar_n + int(0.5 * SR), rng), s0, 0.3)
        if b >= 1:
            for i, k in enumerate(pattern):
                if k < 0:
                    continue
                accent = 1.0 if i % 4 == 0 else 0.72
                place(keys_buf, pluck(hz(arps[c][k]), int(0.5 * SR), rng), s0 + int(i * beat / 4 * SR), 0.9 * accent, pan=-0.45 if i % 2 else 0.45)
        if b >= 1:
            for st, k in ((0, 3), (2.5, 2)):
                tb = np.arange(int(0.6 * SR)) / SR
                f0 = hz(arps[c][k] + 12)
                bell = (np.sin(2 * np.pi * f0 * tb) + 0.4 * np.sin(2 * np.pi * f0 * 2.76 * tb) * np.exp(-tb * 12)) * np.exp(-tb * 7) * env(len(tb), 0.002, 0.05)
                place(keys_buf, bell, s0 + int(st * beat * SR), 0.2, pan=0.55 if st else -0.55)
        if full:
            r = roots[c]
            for i, st in enumerate((0, 0.75, 1.5, 2.5, 3, 3.5)):
                m = r + (12 if i in (2, 5) else 0)
                place(drums_buf, bass_note(hz(m), int(0.3 * SR)), s0 + int(st * beat * SR), 0.26)
            for st in (0, 2):
                place(drums_buf, kick_s, s0 + int(st * beat * SR), 0.36)
            if b % 2 == 1:
                place(drums_buf, kick_s, s0 + int(3.5 * beat * SR), 0.24)
            for st in (1, 3):
                place(drums_buf, clap_s, s0 + int(st * beat * SR), 0.5, pan=0.1)
            for i in range(8):
                place(drums_buf, hat(int(0.12 * SR), rng, open_=(i % 2 == 1 and i == 7)), s0 + int(i * beat / 2 * SR), 0.34 if i % 2 else 0.22, pan=0.3)
    send = pads_buf[:, :total] * 0.8 + keys_buf[:, :total]
    wet = np.stack([reverb(send[0], 0.22, rng), reverb(send[1], 0.22, np.random.default_rng(7))])
    mix = pads_buf[:, :total] + keys_buf[:, :total] + drums_buf[:, :total] + wet
    b, a = butter(2, 35, fs=SR, btype="high")
    mix = lfilter(b, a, mix, axis=1)
    mix = mix / (np.abs(mix).max() + 1e-9) * 0.9
    out = EP / "audio" / "music_raw.wav"
    sf.write(str(out), mix.T.astype(np.float32), SR)
    rms = 20 * np.log10(np.sqrt((mix ** 2).mean()) + 1e-9)
    print(f"wrote {out} ({total / SR:.1f}s, {args.bpm:g} bpm, {bars} bars, RMS {rms:.1f} dBFS)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
