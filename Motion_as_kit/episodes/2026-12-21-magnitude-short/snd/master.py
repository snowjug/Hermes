"""The Magnitude Short's master (audio helper): out/mix_raw.wav (written by analysis/sfx_mix.py: voice + sfx + music + bed, before loudness normalisation)
-> out/mix.wav, LINEAR all the way: a 35 Hz high-pass, a look-ahead peak limiter with a slow release, ONE gain to -14 LUFS, measured AFTER the AAC 256k encode
that the mux does (the limiter ceiling and the gain are solved together, so the peak after the gain sits at PEAK_T and the AAC file at -14.0 LUFS / <= -1.1 dBTP).
Why not sfx_mix's own loudnorm: the raw mix peaks 4 dB above where a linear gain to -14 LUFS needs it, so loudnorm falls back to its dynamic mode (a 3 s gain rider);
a limiter that only touches the few loudest syllables and hits keeps the gain static.

    python snd/master.py [--target -14.0] [--peak -2.0] [--out out/mix.wav]
"""
import argparse, json, math, subprocess, sys
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfiltfilt

sys.path.insert(0, str(Path(__file__).resolve().parent))
import measure as M  # noqa: E402
from measure import SR, EP, decode  # noqa: E402
import qa_audio as Q  # noqa: E402
import soundfile as sf  # noqa: E402


def highpass(x, f=35.0):
    return sosfiltfilt(butter(2, f, "hp", fs=SR, output="sos"), x, axis=-1)


def edge_fades(x, ms=4.0):
    """a 4 ms raised-cosine fade at both ends: the file starts and ends at zero, so the loop seam cannot click (the printer's burst at 0.0 is audible from ~6 ms)"""
    n = int(ms * SR / 1000)
    w = np.sin(np.linspace(0, np.pi / 2, n)) ** 2
    x = x.copy()
    x[:, :n] *= w
    x[:, -n:] *= w[::-1]
    return x


LAST_GI = None


def limiter(x, ceiling_db, look_ms=5, rel_ms=90.0):
    """Look-ahead peak limiter working on 1 ms blocks: the gain is the minimum needed over the next `look_ms`, ramped in over `look_ms`, released with a time constant
    of rel_ms, then the minimum of each block and its neighbours (so a linear interpolation between block gains can never overshoot the ceiling). Returns (y, max_gain_reduction_db).
    The gain curve of the last call is kept in LAST_GI (snd/report.py reads it to measure the gain reduction inside every word)."""
    global LAST_GI
    c = 10 ** (ceiling_db / 20)
    n = x.shape[1]
    B = SR // 1000
    nb = int(math.ceil(n / B))
    env = np.abs(x).max(axis=0)
    env = np.pad(env, (0, nb * B - n))
    bmax = env.reshape(nb, B).max(axis=1)
    need = np.minimum(1.0, c / np.maximum(bmax, 1e-9))
    la = int(look_ms)
    win = np.lib.stride_tricks.sliding_window_view(np.pad(need, (0, la), constant_values=1.0), la + 1)
    att = win.min(axis=1)
    cs = np.concatenate([np.full(la, att[0]), att])
    cum = np.concatenate([[0.0], np.cumsum(cs)])
    gs = (cum[la + 1:la + 1 + nb] - cum[0:nb]) / (la + 1)
    rel = 1.0 - math.exp(-1.0 / rel_ms)
    g = np.empty(nb)
    prev = 1.0
    for k in range(nb):
        v = prev + (1.0 - prev) * rel
        prev = gs[k] if gs[k] < v else v
        g[k] = prev
    gm = np.minimum(g, np.minimum(np.concatenate([[1.0], g[:-1]]), np.concatenate([g[1:], [1.0]])))
    centres = (np.arange(nb) + 0.5) * B
    gi = np.interp(np.arange(n), centres, gm)
    gi = np.minimum(gi, c / np.maximum(np.abs(x).max(axis=0), 1e-9))     # a guard that should never act; counted below
    LAST_GI = gi
    return x * gi[None, :], float(-20 * math.log10(max(gi.min(), 1e-9)))


def aac_measure(wav, out_m4a):
    p = subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-c:a", "aac", "-b:a", "256k", str(out_m4a)], capture_output=True, text=True)
    if p.returncode:
        raise SystemExit("aac encode failed: " + p.stderr[:300])
    y = decode(out_m4a, 2)
    return Q.loudness(y)["lufs"], Q.true_peak_db(y)


def solve(x, target, peak_t, iters=10):
    """the gain (dB) after a limiter whose ceiling is peak_t - gain, so that the integrated loudness of the result is `target`"""
    G = 3.0
    for _ in range(iters):
        y, gr = limiter(x, peak_t - G)
        lu = Q.loudness(y)["lufs"]
        Gn = target - lu
        if abs(Gn - G) < 0.01:
            G = Gn
            break
        G = Gn
    y, gr = limiter(x, peak_t - G)
    return y * 10 ** (G / 20), G, gr


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default=str(EP / "out" / "mix_raw.wav"))
    ap.add_argument("--out", default=str(EP / "out" / "mix.wav"))
    ap.add_argument("--target", type=float, default=-14.0, help="integrated LUFS of the AAC 256k encode")
    ap.add_argument("--peak", type=float, default=-1.6, help="sample peak of the master before the AAC encode (dBFS)")
    ap.add_argument("--tp-max", type=float, default=-1.15, help="true peak ceiling AFTER the AAC encode (dBTP)")
    a = ap.parse_args()
    x = decode(a.src, 2).astype(np.float64)
    x = edge_fades(highpass(x))
    work = EP / "work" / "audio"
    work.mkdir(parents=True, exist_ok=True)
    target, peak_t = a.target, a.peak
    hist = []
    for it in range(6):
        y, G, gr = solve(x, target, peak_t)
        tmp = work / "master_try.wav"
        sf.write(str(tmp), y.T.astype(np.float32), SR, subtype="PCM_24")
        lu_aac, tp_aac = aac_measure(tmp, work / "master_try.m4a")
        lu_pcm, tp_pcm = Q.loudness(y)["lufs"], Q.true_peak_db(y)
        hist.append({"iter": it, "target_in": round(target, 3), "peak_t": round(peak_t, 3), "gain_db": round(G, 3), "max_reduction_db": round(gr, 2), "pcm_lufs": round(lu_pcm, 3),
                     "pcm_tp": round(tp_pcm, 3), "aac_lufs": round(lu_aac, 3), "aac_tp": round(tp_aac, 3)})
        print(hist[-1])
        err = lu_aac - a.target
        over = tp_aac - a.tp_max
        if abs(err) <= 0.08 and over <= 0.0:
            break
        if over > 0:
            peak_t -= over + 0.05
        target -= err
    sf.write(str(a.out), y.T.astype(np.float32), SR, subtype="PCM_24")
    np.save(str(work / "master_gr.npy"), (-20 * np.log10(np.maximum(LAST_GI[::48], 1e-9))).astype(np.float32))      # the limiter's gain reduction (dB) every 1 ms, for snd/report.py
    meta = {"src": a.src, "highpass_hz": 35, "limiter": {"look_ms": 5, "release_ms": 90}, "gain_db": round(G, 3), "max_reduction_db": round(gr, 2), "history": hist}
    (EP / "out" / "master.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")
    print("wrote", a.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
