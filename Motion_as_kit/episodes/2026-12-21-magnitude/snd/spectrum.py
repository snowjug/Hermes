"""Measurements of the Magnitude video's mix (audio helper), the numbers the round-1 sound critic used: octave balance re 1 kHz, L/R correlation, per-section loudness of the bed and of the whole mix,
the limiter's gain reduction timeline, the 1-5 kHz margin of the voice over cues + music per word.   Nobody can listen: every judgement is backed by one of these.

    python snd/spectrum.py [--mix out/mix.wav] [--ref work/audio/mix_v1.wav]        octave table (and the reference's next to it), correlation, sections, the PHONE test
    python snd/spectrum.py --gr                                                     where the master's limiter works (needs work/audio/master_gr.npy)
The PHONE test (the Short critic's): qa_audio's voice-over-music margin after a 250 Hz high-pass of both stems (a phone speaker plays nothing below that), plus the bed's band levels.
"""
import argparse, json, sys
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfilt

sys.path.insert(0, str(Path(__file__).resolve().parent))
from measure import decode, SR, EP  # noqa: E402
import qa_audio as Q  # noqa: E402

OCT = [63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]


def octave_table(x):
    m = x.mean(axis=0) if x.ndim == 2 else x
    out = {}
    for fc in OCT:
        lo, hi = fc / 2 ** 0.5, min(fc * 2 ** 0.5, SR * 0.49)
        y = sosfilt(butter(4, [lo, hi], "bp", fs=SR, output="sos"), m)
        out[fc] = 10 * np.log10(float(np.mean(y.astype(np.float64) ** 2)) + 1e-18)
    ref = out[1000]
    return {k: round(v - ref, 1) for k, v in out.items()}


def corr(x):
    if x.ndim < 2:
        return 1.0
    return float(np.corrcoef(x[0], x[1])[0, 1])


def lufs(x):
    return Q.loudness(x if x.ndim == 2 else np.stack([x, x]))["lufs"]


def sections(x, meta):
    rows = []
    for s in meta["sections"]:
        a, b = int(s["start"] * SR), int(min(s["end"], x.shape[-1] / SR) * SR)
        rows.append((s["name"], s["start"], s["end"], lufs(x[:, a:b]) if b - a > SR else float("nan")))
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mix", default=str(EP / "out" / "mix.wav"))
    ap.add_argument("--ref", default=None)
    ap.add_argument("--gr", action="store_true")
    a = ap.parse_args()
    if a.gr:
        g = np.load(EP / "work" / "audio" / "master_gr.npy")          # dB of gain reduction every 1 ms (the array is decimated by 48: 1 ms steps)
        t = np.arange(len(g)) * 0.001
        idx = np.where(g > 1.5)[0]
        print(f"limiter: max {g.max():.2f} dB, samples over 1.5 dB: {len(idx)} ms")
        last = -9
        for i in idx:
            if t[i] - last > 0.25:
                j = i + int(np.argmax(g[i:i + 250]))
                print(f"  t={t[j]:7.3f} s  reduction {g[j]:.2f} dB")
                last = t[i]
        return 0
    meta = json.loads((EP / "audio" / "music_meta.json").read_text(encoding="utf-8"))
    x = decode(a.mix, 2)
    print(f"{a.mix}: {x.shape[1]/SR:.2f} s  LUFS {lufs(x):.2f}  L/R correlation {corr(x):.3f}")
    ot = octave_table(x)
    line = "  octaves re 1 kHz: " + " ".join(f"{k}:{v:+.1f}" for k, v in ot.items())
    print(line)
    if a.ref:
        y = decode(a.ref, 2)
        print(f"  reference {a.ref}: LUFS {lufs(y):.2f}  correlation {corr(y):.3f}")
        print("  octaves re 1 kHz: " + " ".join(f"{k}:{v:+.1f}" for k, v in octave_table(y).items()))
    st = EP / "out" / "stems"
    if (st / "music.wav").exists():
        mu = decode(st / "music.wav", 2)
        vo = decode(st / "voice.wav", 1)
        from scipy.signal import butter as _b, sosfilt as _sf
        hp = _b(4, 250.0, "hp", fs=SR, output="sos")
        full = Q.voice_margin(vo, mu)
        phone = Q.voice_margin(_sf(hp, vo, axis=-1), _sf(hp, mu, axis=-1))
        print(f"  voice over bed (qa formula): full band median {full[0]:.1f} / p10 {full[1]:.1f} dB | PHONE (high-pass 250 Hz) median {phone[0]:.1f} / p10 {phone[1]:.1f} dB (target: phone median <= 16)")
        mm = mu.mean(axis=0)
        r = lambda x: 20 * np.log10(np.sqrt(np.mean(x.astype(np.float64) ** 2)) + 1e-12)
        bands = {"<100": (None, 100), "100-250": (100, 250), "250-1k": (250, 1000), "1-4k": (1000, 4000), ">4k": (4000, None)}
        from measure import band as _band
        print("  bed band levels dBFS: " + "  ".join(f"{k} {r(_band(mm, *v)):.1f}" for k, v in bands.items()))
        print("  sections: name start-end | bed LUFS | whole mix LUFS")
        for (n1, s0, s1, lm), (_, _, _, lx) in zip(sections(mu, meta), sections(x, meta)):
            print(f"   {n1:6s} {s0:6.2f}-{s1:6.2f} | {lm:7.2f} | {lx:7.2f}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
