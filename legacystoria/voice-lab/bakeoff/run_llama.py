"""VoxCPM2 and Chatterbox (llama.cpp) on the bake-off lines, cloning the same designed voices as the ZONOS3 takes.

    python3 bakeoff/run_llama.py voxcpm2|chatterbox [--threads 4]"""
import argparse
import json
import os
import subprocess
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
VOICE = HERE.parent.parent / "models" / "voice"
LLAMA = next((VOICE / "llama").glob("llama-b*"))
STYLE = {"hook": "sly and teasing", "reveal": "suspenseful, then excited", "shock": "hushed and dramatic",
         "father": "storytelling, the father worried", "ask": "a teasing question", "threat": "a low menacing whisper",
         "vikram": "calm, deep and certain", "chuckle": "chuckling, pleased"}
ENGINES = {
    "voxcpm2": ("voxcpm2/VoxCPM2-Q8_0.gguf", "voxcpm2/mmproj-VoxCPM2-BF16.gguf"),
    "chatterbox": ("chatterbox/chatterbox-Q8_0.gguf", "chatterbox/mmproj-chatterbox-F16.gguf"),
}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("engine", choices=list(ENGINES))
    ap.add_argument("--threads", type=int, default=4)
    ap.add_argument("--only", default="")
    a = ap.parse_args()
    model, proj = ENGINES[a.engine]
    out = HERE / "out" / a.engine
    out.mkdir(parents=True, exist_ok=True)
    env = {**os.environ, "OMP_WAIT_POLICY": "PASSIVE", "GOMP_SPINCOUNT": "0"}
    for line in json.loads((HERE / "lines.json").read_text(encoding="utf-8")):
        target = out / f"{line['id']}.wav"
        if target.exists() or (a.only and line["id"] not in a.only.split(",")):
            continue
        cmd = ["nice", "-n", "15", str(LLAMA / "llama-tts"), "-m", str(VOICE / model), "-mm", str(VOICE / proj),
               "-t", str(a.threads), "--poll", "0", "--seed", "1", "--tts-speaker-file",
               str(VOICE / "refs" / f"{line['speaker']}.wav"), "-o", str(target)]
        if a.engine == "voxcpm2":
            cmd += ["-n", "80", "-p", f"({STYLE[line['id']]}){line['text']}"]
        else:
            cmd += ["--tts-lang", "hi", "-p", line["text"]]
        t = time.time()
        r = subprocess.run(cmd, capture_output=True, text=True, env=env)
        if r.returncode:
            raise SystemExit(f"{line['id']}: {r.stderr[-1500:]}")
        print(f"{a.engine}/{line['id']} {time.time() - t:.0f}s", flush=True)


if __name__ == "__main__":
    main()
