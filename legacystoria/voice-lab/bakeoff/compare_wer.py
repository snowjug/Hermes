"""Whisper word error rate of bake-off takes, side by side: compare_wer.py <folder> [<folder> ...]"""
import json
import sys
from pathlib import Path

import soundfile as sf

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "kit"))
from common import wer  # noqa: E402
from voice import Ears  # noqa: E402

lines = {l["id"]: l for l in json.loads((HERE / "lines.json").read_text(encoding="utf-8"))}
folders = [HERE / "out" / f for f in sys.argv[1:]]
ids = [i for i in lines if (folders[0] / f"{i}.wav").exists()]
takes = [f / f"{i}.wav" for f in folders for i in ids if (f / f"{i}.wav").exists()]
ears = Ears()
heard = {p: ears([sf.read(p, dtype="float32")])[0] for p in takes}  # one by one: repeated sentences merge in a window
for f in folders:
    ws = []
    for i in ids:
        p = f / f"{i}.wav"
        if p in heard:
            w = wer(lines[i]["text"], heard[p])
            ws.append(w)
            print(f"{f.name:16s} {i:8s} wer {w:.2f} {sf.info(str(p)).duration:5.1f}s  {heard[p]}", flush=True)
    print(f"{f.name:16s} mean wer {sum(ws) / max(1, len(ws)):.2f} over {len(ws)} lines", flush=True)
