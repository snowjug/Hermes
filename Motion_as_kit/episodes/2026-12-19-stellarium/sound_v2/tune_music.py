#!/usr/bin/env python3
"""tune_music.py: per-section voice-over-music margins (the gate's 400 ms windows) for the music bed WITHOUT running the whole mixer.
Builds the music stem exactly as mix_v2.py does (raw music x gain x fades x section curve x lyrics-keyed duck) and prints, per section, the gate median and p10,
plus the overall gate numbers. usage: tune_music.py   (edit CURVE / DB / DUCK below or import and call stats(curve, db, duck))"""
import sys
from pathlib import Path
import numpy as np
import soundfile as sf

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import mix_v2 as M

SR = M.SR
n = int(M.DUR * SR)
vo, _ = sf.read(HERE / "out/stems/voice.wav", always_2d=True)
vo = vo.mean(axis=1)[:n]
raw = M.subprocess.run(["ffmpeg", "-v", "error", "-i", str(M.EP / "audio" / M.MUSIC["file"]), "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
mraw = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).T.copy()[:, :n]
mraw = np.pad(mraw, ((0, 0), (0, n - mraw.shape[1])))
gate, _ = M.lyric_gate(n)
byp = M.bypass_env(n)
SECTIONS = [(0, 7.5, "hook"), (7.5, 17.1, "ride"), (17.1, 36.3, "drop1"), (36.3, 43.5, "catalogue"), (43.5, 55.5, "break:cultures"), (55.5, 57.9, "build"), (57.9, 65.1, "drop2"), (65.1, 84.3, "catch"), (84.3, 93.04, "final")]


def build(curve, db, duck, keep=None, fade_out=None):
    keep = M.BYPASS_KEEP if keep is None else keep
    k = 1 - (1 - keep) * byp
    vo_db = 20 * np.log10(np.sqrt((vo[np.abs(vo) > 1e-4] ** 2).mean()) + 1e-9)
    m_db = 20 * np.log10(np.sqrt((mraw ** 2).mean()) + 1e-9)
    gm = 10 ** ((vo_db + db - m_db) / 20)
    fo = int((fade_out or M.MUSIC["fade_out"]) * SR)
    ramp = np.ones(n, np.float32)
    ramp[:int(M.MUSIC["fade_in"] * SR)] = np.linspace(0, 1, int(M.MUSIC["fade_in"] * SR))
    ramp[n - fo:] = np.cos(np.linspace(0, 1, fo) * np.pi / 2) ** 2
    return mraw * (gm * ramp * M.curve_gain(n, curve) * 10 ** (-(duck * gate * k) / 20))[None, :]


def margins(music):
    hop = SR // 10
    nn = n // hop
    pv = (vo[: nn * hop] ** 2).reshape(nn, hop).mean(axis=1)
    pm = (music[:, : nn * hop].astype(np.float64) ** 2).mean(axis=0).reshape(nn, hop).mean(axis=1)
    cv, cm = np.concatenate([[0.0], np.cumsum(pv)]), np.concatenate([[0.0], np.cumsum(pm)])
    v, m = (cv[4:] - cv[:-4]) / 4, (cm[4:] - cm[:-4]) / 4
    t = np.arange(len(v)) * 0.1 + 0.2
    spk = 10 * np.log10(v + 1e-20) > -45
    d = 10 * np.log10(v + 1e-20) - 10 * np.log10(m + 1e-20)
    return t[spk], d[spk]


WORDS = [w for l in M.LY for w in l["words"]]


def word_margins(music):
    mm = music.mean(axis=0)
    r = []
    for w in WORDS:
        a, b = int(w["start"] * SR), int(w["end"] * SR)
        if b - a < 480 or b > n:
            continue
        r.append(10 * np.log10((vo[a:b] ** 2).mean() + 1e-20) - 10 * np.log10((mm[a:b] ** 2).mean() + 1e-20))
    return np.array(r)


def stats(curve, db, duck, keep=None, verbose=True):
    music = build(curve, db, duck, keep)
    t, d = margins(music)
    wm = word_margins(music)
    out = {"median": float(np.median(d)), "p10": float(np.percentile(d, 10)), "wmed": float(np.median(wm)), "wp10": float(np.percentile(wm, 10))}
    if verbose:
        print(f"overall: gate median {out['median']:.1f} (>=10)  p10 {out['p10']:.1f} (>=6) | words median {out['wmed']:.1f} (target 12-14) p10 {out['wp10']:.1f} (target >= 8)")
        for a, b, name in SECTIONS:
            sel = (t >= a) & (t < b)
            if sel.sum() > 3:
                print(f"  {name:15s} {a:5.1f}-{b:5.1f}s n={sel.sum():3d} median {np.median(d[sel]):5.1f}  p10 {np.percentile(d[sel], 10):5.1f}  min {d[sel].min():5.1f}")
        # the music's own level per section (rms dBFS) as mixed
        mm = music.mean(axis=0)
        print("  music rms dBFS per section:", ", ".join(f"{name} {20*np.log10(np.sqrt((mm[int(a*SR):int(min(b,M.DUR)*SR)]**2).mean())+1e-9):.0f}" for a, b, name in SECTIONS))
    return out


if __name__ == "__main__":
    flat = [(0, 0), (93.04, 0)]
    print("FLAT curve, base -8, duck 7, no bypass:")
    stats(flat, -8.0, 7.0, keep=1.0)
    print("\nthe reviewer's curve, base -8, duck 7, bypass keep 0.4 (what mix_v2 had):")
    stats(M.MUSIC["curve"], -8.0, 7.0)
