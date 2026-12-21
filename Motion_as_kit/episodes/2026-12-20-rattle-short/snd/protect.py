"""Per-word dialogue protection (audio helper, round 2): run between analysis/sfx_mix.py and snd/master.py (snd/remix.py does it).

The mixer's duck follows the voice's AMPLITUDE, so a quiet function word ('the' after 'crashes', 'in', 'range.') gets almost no duck and the 300 Hz - 4 kHz margin of the voice over everything else
falls to 1-4 dB in its window. Here the margin is MEASURED in every word's own window (the same per-word machinery as snd/report.py: voice over music + sfx, 300 Hz - 4 kHz, from out/stems) and
wherever it is under FLOOR_DB and the music is the main reason, the music's 300 Hz - 4 kHz band is taken down for that word (raised-cosine ramps, never more than CAP_DB, a few passes): the bass,
the kick's body and the hats stay, the part that fights the word goes. Writes out/stems/music.wav, out/mix_raw.wav (= voice + sfx + music again) and out/protect.json (every dip).

    python snd/protect.py [--floor 7.0] [--cap 8.0]
"""
import argparse, json, sys, wave
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfiltfilt

sys.path.insert(0, str(Path(__file__).resolve().parent))
import report as RP  # noqa: E402
from measure import decode, SR, EP  # noqa: E402


def wav16(path, x):
    pcm = (np.clip(x.T, -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as f:
        f.setnchannels(x.shape[0]); f.setsampwidth(2); f.setframerate(SR); f.writeframes(np.ascontiguousarray(pcm).tobytes())


def edge(n, a, b, r):
    """1 inside [a, b] seconds, raised-cosine ramps of r seconds outside"""
    t = np.arange(n) / SR
    w = np.ones(n)
    w = np.where(t < a, 0.5 - 0.5 * np.cos(np.pi * np.clip((t - (a - r)) / r, 0, 1)), w)
    w = np.where(t > b, 0.5 + 0.5 * np.cos(np.pi * np.clip((t - b) / r, 0, 1)), w)
    return w


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--floor", type=float, default=7.0, help="dB: the voice over everything else in 300 Hz - 4 kHz, in every word's window")
    ap.add_argument("--cap", type=float, default=8.0, help="dB: the deepest dip of the music's mid band for one word")
    ap.add_argument("--passes", type=int, default=3)
    a = ap.parse_args()
    st = EP / "out" / "stems"
    vo = decode(st / "voice.wav", 1)[0].astype(np.float64)
    sf = decode(st / "sfx.wav", 2).astype(np.float64)
    mu = decode(st / "music.wav", 2).astype(np.float64)
    n = min(len(vo), sf.shape[1], mu.shape[1])
    vo, sf, mu = vo[:n], sf[:, :n], mu[:, :n]
    ly = json.loads((EP / "data" / "lyrics.json").read_text(encoding="utf-8"))["lines"]
    sos = butter(2, [300.0, 4000.0], "bp", fs=SR, output="sos")
    mid = sosfiltfilt(sos, mu, axis=-1)
    rest = mu - mid
    ss = sf.mean(axis=0)
    g = np.ones(n)
    dips = {}
    for p in range(a.passes):
        mu2 = rest + mid * g[None, :]
        rows = RP.per_word(vo, mu2.mean(axis=0) + ss, ly)
        rows_m = RP.per_word(vo, mu2.mean(axis=0), ly)
        worst = min(r["int"] for r in rows)
        todo = 0
        for r, rm in zip(rows, rows_m):
            if r["int"] >= a.floor or rm["int"] > r["int"] + 4.0:      # fine already, or the music is not the main reason (the sfx are: their own levels are set in sfx_cues.py)
                continue
            w = next(w for l in ly for w in l["words"] if w["start"] == r["t"] and w["w"] == r["w"])
            d = min(a.cap, a.floor - r["int"] + 0.7)
            c = 1 - (1 - 10 ** (-d / 20)) * edge(n, w["start"] - 0.01, w["end"] + 0.02, 0.015)
            g = np.minimum(g, c)
            dips[f"{r['w']}@{r['t']}"] = round(max(dips.get(f"{r['w']}@{r['t']}", 0.0), d + (0.0 if p == 0 else 0.0)), 1)
            todo += 1
        print(f"pass {p}: weakest word margin {worst:.1f} dB, {todo} words dipped")
        if not todo:
            break
    mu2 = rest + mid * g[None, :]
    rows = RP.per_word(vo, mu2.mean(axis=0) + ss, ly)
    after = sorted(rows, key=lambda r: r["int"])[:6]
    print("after:", [(r["w"], r["t"], r["int"]) for r in after])
    wav16(st / "music.wav", mu2)
    wav16(EP / "out" / "mix_raw.wav", np.stack([vo, vo]) + sf + mu2)
    (EP / "out" / "protect.json").write_text(json.dumps({"floor_db": a.floor, "cap_db": a.cap, "dips_db": dips, "weakest_after": [(r["w"], r["t"], r["int"]) for r in after]}, indent=1), encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
