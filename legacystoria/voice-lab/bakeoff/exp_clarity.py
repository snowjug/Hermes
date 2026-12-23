"""Which settings make ZONOS3 say Hindi clearly? Problem lines in several variants, heard by Whisper together.

    .venv/bin/python bakeoff/exp_clarity.py"""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import soundfile as sf

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(ROOT / "kit"))
import performance as P  # noqa: E402
from common import wer, words  # noqa: E402
from tts import REFS, ZONOS_BACKBONE, ZONOS_CLI, trim  # noqa: E402
from voice import Ears, cap_silences  # noqa: E402

DELIVERY = {"hook": "teasing", "reveal": "suspense", "shock": "hushed", "chuckle": "chuckle"}
VARIANTS = {
    "seed2": {"seed": 2},
    "seed3": {"seed": 3},
    "hin": {"controls": {"accents_l1.hin": 1.0}},
    "cfg15": {"args": ["--cfg-scale", "1.5"]},
    "greedy": {"args": ["--greedy"]},
}
out = HERE / "out" / "exp-clarity"
out.mkdir(parents=True, exist_ok=True)
lines = {l["id"]: l for l in json.loads((HERE / "lines.json").read_text(encoding="utf-8"))}
env = {**os.environ, "OMP_WAIT_POLICY": "PASSIVE", "GOMP_SPINCOUNT": "0", "ZAC_THREADS": "4"}
takes = []
for lid, delivery in DELIVERY.items():
    line = lines[lid]
    perf = P.resolve({"series": "betaal"}, {"id": lid, "say": line["text"], "speaker": line["speaker"], "delivery": delivery}, None)
    for name, v in VARIANTS.items():
        path = out / f"{lid}-{name}.wav"
        if not path.exists():
            controls = {**perf.controls, **v.get("controls", {})}
            with tempfile.TemporaryDirectory() as d:
                cmd = ["nice", "-n", "8", str(ZONOS_CLI), str(ZONOS_BACKBONE), "--tts", line["text"], f"{d}/a.wav",
                       "--speaker-embedding", str(REFS / f"{perf.voice.ref}.npy"), "--seed", str(v.get("seed", 1)),
                       "--max", "900", *v.get("args", [])]
                for k, x in controls.items():
                    cmd += ["--control", f"{k}={x}"]
                subprocess.run(cmd, check=True, capture_output=True, env=env)
                x, sr = sf.read(f"{d}/a.wav", dtype="float32")
            sf.write(path, cap_silences(trim(x, sr, floor_db=-42.0), sr), sr)
            print(path.name, flush=True)
        takes.append((lid, name, path))

ears = Ears()
heard = [ears([sf.read(p, dtype="float32")])[0] for _, _, p in takes]  # one by one: repeats merge in a window
totals = {}
for (lid, name, path), h in zip(takes, heard):
    n = len(words(lines[lid]["text"]))
    w = wer(lines[lid]["text"], h)
    totals.setdefault(name, []).append(w)
    print(f"{lid:8s} {name:7s} wer {w:.2f} {sf.info(str(path)).duration:4.1f}s  {h}", flush=True)
for name, ws in totals.items():
    print(f"{name:7s} mean wer {sum(ws) / len(ws):.2f}")
