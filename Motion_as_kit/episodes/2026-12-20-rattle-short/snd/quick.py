"""A quick look at the stems of the last sfx_mix run (audio helper): no AAC encode, no Whisper, ~10 s. For tuning loops; snd/remix.py + snd/report.py are the real measurement.

    python snd/quick.py
prints: the master gain and the limiter's gain reduction inside the key words (a linear master at -14 LUFS, the same limiter as snd/master.py), the hero hits through a 350 Hz high-pass,
the per-word voice margins (300 Hz - 4 kHz, everything else) and the busiest 100 ms.
"""
import json, sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import master as MS  # noqa: E402
import report as RP  # noqa: E402
from measure import decode, SR, EP  # noqa: E402

st = EP / "out" / "stems"
vo = decode(st / "voice.wav", 1)[0].astype(np.float64)
sf = decode(st / "sfx.wav", 2).astype(np.float64)
mu = decode(st / "music.wav", 2).astype(np.float64)
n = min(len(vo), sf.shape[1], mu.shape[1])
vo, sf, mu = vo[:n], sf[:, :n], mu[:, :n]
ev = json.loads((EP / "data" / "events.json").read_text(encoding="utf-8"))
ly = json.loads((EP / "data" / "lyrics.json").read_text(encoding="utf-8"))["lines"]
x = MS.edge_fades(MS.highpass(np.stack([vo, vo]) + sf + mu))
y, G, gr = MS.solve(x, -14.0, -2.1)
gr_db = (-20 * np.log10(np.maximum(MS.LAST_GI[::48], 1e-9))).astype(np.float32)
np.save(str(EP / "work" / "audio" / "master_gr.npy"), gr_db)
key = {"crashes", "build.", "bounds", "check", "check.", "proof.", "go?", "production.", "bad", "preview.", "three", "days.", "list.", "runs."}
kw = {}
for l in ly:
    for w in l["words"]:
        if w["w"] in key:
            kw[f"{w['w']}@{w['start']}"] = round(float(gr_db[int(w["start"] * 1000):int(w["end"] * 1000) + 1].max()), 1)
print(f"master gain {G:.2f} dB, max GR {gr:.2f} dB at {int(gr_db.argmax()) / 1000:.2f} s, key words max {max(kw.values()):.1f} dB, ms over 1.5 dB: {(gr_db > 1.5).sum()}")
print("   key words:", " ".join(f"{k}:{v}" for k, v in kw.items() if v >= 1.0))
hp = RP.hero_phone(sf.mean(axis=0), vo, ev)
print("hero hits, phone peak vs voice phone peak (dB):", {k: v["phone_peak_vs_voice_phone_peak_db"] for k, v in hp.items() if isinstance(v, dict) and "t" in v},
      "| tears min/med/max", hp["tears_phone_peak_vs_voice_db"])
mm, ss = mu.mean(axis=0), sf.mean(axis=0)
rows = RP.per_word(vo, mm + ss, ly)
ints = np.array([r["int"] for r in rows])
w6 = [(r["w"], r["t"], r["int"]) for r in sorted(rows, key=lambda r: r["int"])[:7]]
print(f"per-word margin 300-4k vs everything: median {np.median(ints):.1f} p10 {np.percentile(ints, 10):.1f} min {ints.min():.1f}; worst {w6}")
rows_s = RP.per_word(vo, ss, ly)
print("   vs sfx only, worst:", [(r["w"], r["t"], r["int"]) for r in sorted(rows_s, key=lambda r: r["int"])[:5]])
cues = json.loads((EP / "out" / "sfx_cues.json").read_text(encoding="utf-8"))
print("busiest 100 ms:", RP.cue_density(cues))
import qa_audio as Q  # noqa: E402
vm = Q.voice_margin(vo[None, :], mu)
print(f"kit voice over music: median {vm[0]:.1f} p10 {vm[1]:.1f}")
