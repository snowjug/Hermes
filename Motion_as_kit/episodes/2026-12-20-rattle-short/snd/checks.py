"""Round-2 spot checks of the Rattle Short's stems (audio helper): the air gaps before the hero hits, the loop lead-in, the frame-0 clunk, the typed-panic tick bed, the hook, the voice octaves.
Compares out/stems with the round-1 stems kept in work/before/stems.   python snd/checks.py
"""
import json, sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from measure import decode, SR, EP, band  # noqa: E402

A = EP / "out" / "stems"
B = EP / "work" / "before" / "stems"
ev = json.loads((EP / "data" / "events.json").read_text(encoding="utf-8"))
T = ev["T"]
E = ev["E"]


def load(d):
    return decode(d / "voice.wav", 1)[0], decode(d / "sfx.wav", 2).mean(axis=0), decode(d / "music.wav", 2).mean(axis=0)


va, sa, ma = load(A)
vb, sb, mb = load(B)
n = min(len(va), len(vb))
rms = lambda x: 20 * np.log10(np.sqrt(np.mean(np.asarray(x, np.float64) ** 2)) + 1e-9)
pk = lambda x: 20 * np.log10(np.abs(x).max() + 1e-9)
seg = lambda x, a, b: x[int(a * SR):int(b * SR)]

print("A7 air gaps (music stem RMS dBFS: [t-0.15, t] against the 150 ms before that; sfx stem the same; round 1 in brackets)")
for k in ("crash", "refused", "proof"):
    t = T[k]
    r = lambda x: round(rms(seg(x, t - 0.15, t)) - rms(seg(x, t - 0.30, t - 0.15)), 1)
    print(f"  {k:8s} {t:6.2f}: music {r(ma)} dB ({r(mb)}), sfx {r(sa)} dB ({r(sb)})")

print("A10 / loop lead-in and frame 0 (sfx stem, RMS dBFS)")
for lab, a, b in (("last 1.0 s", E - 1.0, E), ("last 0.3 s", E - 0.3, E), ("first 0.3 s", 0.0, 0.3)):
    print(f"  {lab:12s} sfx {rms(seg(sa, a, b)):6.1f} (round 1 {rms(seg(sb, a, b)):6.1f}), music {rms(seg(ma, a, b)):6.1f} (round 1 {rms(seg(mb, a, b)):6.1f})")
print("  first 4 ms / last 4 ms of the final mix are faded to zero: see master.py (jump at the seam in mix_report.json)")

print("typed panic ticks (sfx stem peak dBFS 7.9-8.9, against the voice peak in the same window)")
print(f"  sfx {pk(seg(sa, 7.9, 8.9)):.1f} dBFS, voice {pk(seg(va, 7.9, 8.9)):.1f} dBFS; sfx RMS 8.2-8.9 s {rms(seg(sa, 8.2, 8.9)):.1f} dBFS (voice {rms(seg(va, 8.2, 8.9)):.1f})")

print("hook 0.2-3.4 s: music RMS (all, 300 Hz-4 kHz) in dBFS and over the voice, round 1 in brackets")
for lab, a, b in (("0.2-1.7", 0.2, 1.7), ("1.8-3.4", 1.8, 3.4)):
    f = lambda m, v: round(rms(band(seg(v, a, b), 300, 4000, 4)) - rms(band(seg(m, a, b), 300, 4000, 4)), 1)
    print(f"  {lab}: music {rms(seg(ma, a, b)):6.1f} dBFS ({rms(seg(mb, a, b)):6.1f}); voice over music in 300-4k {f(ma, va)} dB ({f(mb, vb)})")

print("voice octave levels dB (round 1 file -> as mixed) and active RMS")
oc = lambda x: {c: round(10 * np.log10(np.mean(band(x, c / 1.414, min(c * 1.414, 22000), 4) ** 2) + 1e-20), 1) for c in (125, 250, 500, 1000, 2000, 4000, 8000)}
print("  round 1:", oc(vb[:n]))
print("  now    :", oc(va[:n]))

cues = json.loads((EP / "out" / "sfx_cues.json").read_text(encoding="utf-8"))
print("cue counts:", len(cues), "| rtclunk:", [c["t"] for c in cues if c["name"] == "rtclunk"], "| rtchirp:", [(c["t"], c["db"]) for c in cues if c["name"] == "rtchirp"],
      "| ticks in the panic bed:", len([c for c in cues if c["name"] in ("ticker_tick", "key_mech") and T.get("panicType0", 7.9) - 0.01 <= c["t"] <= T.get("panicType0", 7.9) + 0.95]))
