"""ZONOS3 takes of the bake-off lines.

    python3 bakeoff/run_zonos.py <variant> [--refs refs-kokoro] [--seed 1] [--only id,id]
variant "plain" uses the speaker embedding only, "perf" adds per-line delivery controls."""
import argparse
import json
import os
import subprocess
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
MODELS = HERE.parent.parent / "models" / "voice"
CLI = MODELS / "zonos3.cpp-src" / "servers" / "ggml" / "build" / "zonos3-cli"

CHARACTER = {
    "betaal": {"identity.age": 1.5, "texture.husky": 2},
    "vikram": {"identity.age": 0.5, "pitch.pitch": -1, "texture.authoritative": 3},
}
DELIVERY = {
    "hook": {"emotions.happy": 2, "expressive.expressive": 6, "delivery.conversational": 2},
    "reveal": {"emotions.surprised": 3, "expressive.expressive": 8},
    "shock": {"emotions.fearful": 4, "delivery.whisper": 0.7, "expressive.expressive": 4},
    "father": {"emotions.distressed": 3, "delivery.conversational": 2, "expressive.expressive": 4},
    "ask": {"emotions.happy": 3, "expressive.expressive": 5, "delivery.tempo": -0.3},
    "threat": {"delivery.whisper": 1.2, "delivery.tempo": -0.6, "emotions.angry": 2},
    "vikram": {"emotions.serene": 4, "delivery.tempo": -0.4},
    "chuckle": {"emotions.ecstatic": 3, "delivery.conversational": 3, "expressive.expressive": 6},
}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("variant", choices=["plain", "perf"])
    ap.add_argument("--refs", default="refs-kokoro")
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--only", default="")
    ap.add_argument("--name", default="")
    a = ap.parse_args()
    lines = json.loads((HERE / "lines.json").read_text(encoding="utf-8"))
    out = HERE / "out" / (a.name or f"zonos-{a.variant}-{a.refs.split('-')[-1]}")
    out.mkdir(parents=True, exist_ok=True)
    env = {**os.environ, "OMP_WAIT_POLICY": "PASSIVE", "GOMP_SPINCOUNT": "0", "ZAC_THREADS": "4"}
    for line in lines:
        if a.only and line["id"] not in a.only.split(","):
            continue
        ctrl = {**CHARACTER[line["speaker"]], **DELIVERY[line["id"]]} if a.variant == "perf" else {}
        cmd = ["nice", "-n", "8", str(CLI), str(MODELS / "zonos3" / "backbone-ptq.gguf"), "--tts", line["text"],
               str(out / f"{line['id']}.wav"), "--speaker-embedding", str(HERE / a.refs / f"{line['speaker']}.npy"),
               "--seed", str(a.seed), "--max", "600"]
        for k, v in ctrl.items():
            cmd += ["--control", f"{k}={v}"]
        t0 = time.time()
        r = subprocess.run(cmd, capture_output=True, text=True, env=env)
        if r.returncode:
            raise SystemExit(f"{line['id']}: {r.stderr[-1500:]}")
        print(f"{out.name}/{line['id']} {time.time() - t0:.0f}s", flush=True)


if __name__ == "__main__":
    main()
