"""Naturalness predictors and pitch for bake-off takes of the same lines: mos.py <folder> [<folder> ...]
UTMOS22-strong and DistillMOS (1-5, trained mostly on English and Japanese), median F0 and its spread (semitones)."""
import json
import sys
from pathlib import Path

import numpy as np
import parselmouth
import soundfile as sf
import torch
import torchaudio
from distillmos import ConvTransformerSQAModel

HERE = Path(__file__).resolve().parent
torch.set_num_threads(3)
folders = [HERE / "out" / f for f in sys.argv[1:]]
ids = [l["id"] for l in json.loads((HERE / "lines.json").read_text(encoding="utf-8"))
       if all((f / f"{l['id']}.wav").exists() for f in folders)]
utmos = torch.hub.load("tarepan/SpeechMOS:v1.2.0", "utmos22_strong", trust_repo=True)
distill = ConvTransformerSQAModel().eval()
res = {}
for f in folders:
    rows = []
    for i in ids:
        x, sr = sf.read(f / f"{i}.wav", dtype="float32", always_2d=True)
        w = torchaudio.functional.resample(torch.from_numpy(x.mean(axis=1)), sr, 16000).unsqueeze(0)
        with torch.inference_mode():
            u, d = float(utmos(w, 16000)), float(distill(w))
        f0 = parselmouth.Sound(str(f / f"{i}.wav")).to_pitch_ac(time_step=0.01, pitch_floor=60, pitch_ceiling=500,
                                                               voicing_threshold=0.45).selected_array["frequency"]
        f0 = f0[f0 > 0]
        rows.append((u, d, float(np.median(f0)), float(np.std(12 * np.log2(f0 / np.median(f0))))))
    u, d, f0, sd = (np.array([r[k] for r in rows]) for k in range(4))
    res[f.name] = {"lines": ids, "utmos": round(float(u.mean()), 2), "distillmos": round(float(d.mean()), 2),
                   "f0_sd_st": round(float(sd.mean()), 2),
                   "f0_line_spread_st": round(float(np.std(12 * np.log2(f0))), 2)}
    print(f.name, json.dumps(res[f.name]), flush=True)
(HERE / "mos.json").write_text(json.dumps(res, indent=1), encoding="utf-8")
