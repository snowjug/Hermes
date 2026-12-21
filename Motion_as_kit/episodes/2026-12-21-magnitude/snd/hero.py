"""Hero hits of the Magnitude video's mix (audio helper): the body of the four rubber-stamp hits. Run after snd/protect.py (snd/remix.py does it).

LESSONS: a hero hit needs a body a phone can play (110-650 Hz), it must bypass the duck and the per-word protection (they would carve it out of the word it lands on), and it is measured against
voice + music in the 400 ms after the hit (target: the cue's 150-600 Hz band within 6 dB of theirs). Round 1 measured the stamps at -27 / -21 / -17 dB there (only the slap was heard).
Here: out/hero_cues.json (written by sfx_cues.py: time and pan of every stamp contact) -> a knock of the library (book_knock, take 1, a little lower) plus the library's soft thump, band-passed
110-650 Hz, scaled per hit so that the stamps' body in 150-600 Hz reaches TARGET_DB under the voice + music of that window (never above CEIL_DB), and added to out/stems/sfx.wav and out/mix_raw.wav.

    python snd/hero.py [--target -4.0]
"""
import argparse, json, sys, wave
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from measure import decode, band, SR, EP, KIT  # noqa: E402

sys.path.insert(0, str(KIT / "analysis"))
import sfx_mix as M  # noqa: E402  (its takes(), resample(), onset(); importing it runs the cue sheet, so EPISODE must be set: remix.py does)

CEIL_DB = -9.0                                            # dBFS of a hit's body peak in the stems (the master adds about +4.6 dB on top: the voice peaks sit at -6.5)
WIN = 0.4


def wav16(path, x):
    pcm = (np.clip(x.T, -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as f:
        f.setnchannels(x.shape[0]); f.setsampwidth(2); f.setframerate(SR); f.writeframes(np.ascontiguousarray(pcm).tobytes())


rms = lambda x: float(np.sqrt(np.mean(np.asarray(x, np.float64) ** 2)) + 1e-12)
db = lambda x: 20 * np.log10(x + 1e-12)


def make_body():
    kn = M.resample(M.takes("book_knock")[0], 0.9)
    th = M.takes("thump")[0]
    n = int(0.45 * SR)
    x = np.zeros(n)
    x[: min(n, len(kn))] += kn[:n]
    x[: min(n, len(th))] += 0.8 * th[:n]
    x = band(x, 110, 650, order=4)
    f = int(0.03 * SR)
    x[-f:] *= np.linspace(1, 0, f)
    return x


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--target", type=float, default=-4.0, help="dB: the cues' 150-600 Hz band re voice + music in the 400 ms after the hit")
    a = ap.parse_args()
    st = EP / "out" / "stems"
    vo = decode(st / "voice.wav", 1)[0].astype(np.float64)
    sf = decode(st / "sfx.wav", 2).astype(np.float64)
    mu = decode(st / "music.wav", 2).astype(np.float64)
    n = min(len(vo), sf.shape[1], mu.shape[1])
    vo, sf, mu = vo[:n], sf[:, :n], mu[:, :n]
    hits = json.loads((EP / "out" / "hero_cues.json").read_text(encoding="utf-8"))
    body = make_body()
    onset = M.onset(body)
    vb, mb, sb = band(vo, 150, 600), band(mu.mean(axis=0), 150, 600), band(sf.mean(axis=0), 150, 600)
    bb = band(body, 150, 600)
    log = []
    for h in hits:
        i0 = int(h["t"] * SR)
        i1 = i0 + int(WIN * SR)
        other = rms(vb[i0:i1] + mb[i0:i1])
        cur = rms(sb[i0:i1])
        want = other * 10 ** (a.target / 20)
        extra = np.sqrt(max(0.0, want ** 2 - cur ** 2))
        g = extra / rms(bb[onset:onset + (i1 - i0)])
        g = min(g, 10 ** (CEIL_DB / 20) / (np.abs(body).max() + 1e-9))
        ang = (h["pan"] + 1) * np.pi / 4
        seg = body[onset:] * g
        m = min(len(seg), n - i0)
        sf[0, i0:i0 + m] += seg[:m] * np.cos(ang) * 1.4142
        sf[1, i0:i0 + m] += seg[:m] * np.sin(ang) * 1.4142
        after = rms(band(sf.mean(axis=0)[i0:i1], 150, 600))
        log.append({"t": h["t"], "body_gain": round(float(g), 4), "band_before_db": round(db(cur) - db(other), 1), "band_after_db": round(db(after) - db(other), 1)})
        print(f"  stamp at {h['t']:6.2f} s: 150-600 Hz band re voice+music {db(cur) - db(other):6.1f} dB -> {db(after) - db(other):6.1f} dB (target {a.target:.1f})")
    wav16(st / "sfx.wav", sf)
    wav16(EP / "out" / "mix_raw.wav", np.stack([vo, vo]) + sf + mu)
    (EP / "out" / "hero.json").write_text(json.dumps(log, indent=1), encoding="utf-8")
    print(f"{len(hits)} hero hits; out/mix_raw.wav rebuilt")
    return 0


if __name__ == "__main__":
    sys.exit(main())
