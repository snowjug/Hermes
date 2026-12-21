"""Per-word voice margins of the Magnitude Short's mix (audio helper): for every word window of data/lyrics.json the voice stem's level in 0.8-5 kHz against everything else
(sfx + music stems), and broadband. Nobody can listen: a word with a small margin is a word a cue or the music sits on.
    python snd/words.py [--n 14]
"""
import argparse, json, sys
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from measure import decode, band, SR, EP  # noqa: E402

ap = argparse.ArgumentParser(); ap.add_argument("--n", type=int, default=14); a = ap.parse_args()
st = EP / "out" / "stems"
v = decode(st / "voice.wav", 1)[0].astype(np.float64)
s = decode(st / "sfx.wav", 2).mean(axis=0).astype(np.float64)
m = decode(st / "music.wav", 2).mean(axis=0).astype(np.float64)
n = min(len(v), len(s), len(m)); v, s, m = v[:n], s[:n], m[:n]
o = s + m
lo, hi = 800, 5000
vb, sb, mb = band(v, lo, hi), band(s, lo, hi), band(m, lo, hi)
rms = lambda x: float(np.sqrt(np.mean(x ** 2)) + 1e-12)
db = lambda x: 20 * np.log10(x)
rows = []
for l in json.loads((EP / "data" / "lyrics.json").read_text(encoding="utf-8"))["lines"]:
    for w in l["words"]:
        i0, i1 = int(w["start"] * SR), int(min(w["end"], w["start"] + 0.5) * SR)
        if i1 - i0 < 480: continue
        ev, es, em = rms(vb[i0:i1]), rms(sb[i0:i1]), rms(mb[i0:i1])
        rows.append((db(ev / (rms(sb[i0:i1] + mb[i0:i1])) ), db(ev / es), db(ev / em), db(rms(v[i0:i1]) / rms(o[i0:i1])), w["start"], w["w"]))
rows.sort()
print(f"{len(rows)} words; margin of the voice over sfx+music in 0.8-5 kHz (dB): median {np.median([r[0] for r in rows]):.1f}, p10 {np.percentile([r[0] for r in rows], 10):.1f}, under 8 dB: {sum(r[0] < 8 for r in rows)}, under 5 dB: {sum(r[0] < 5 for r in rows)}")
print("  worst words: margin(sfx+music) | over sfx | over music | broadband | t | word")
for r in rows[:a.n]:
    print(f"  {r[0]:6.1f} | {r[1]:6.1f} | {r[2]:6.1f} | {r[3]:6.1f} | {r[4]:6.2f} | {r[5]}")
