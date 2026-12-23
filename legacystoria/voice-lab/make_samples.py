"""The owner's listening samples in voice-lab/samples/: the same Betaal lines per voice engine (equally loud), and the
first 20 s of 05 before and after (voice, music and captions).

    .venv/bin/python voice-lab/make_samples.py"""
import json
import subprocess
from pathlib import Path

import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from scipy.signal import resample_poly

LAB = Path(__file__).resolve().parent
ROOT = LAB.parent
OUT = LAB / "samples"
SR = 48000
ORDER = [l["id"] for l in json.loads((LAB / "bakeoff" / "lines.json").read_text(encoding="utf-8"))]


def load(path: Path) -> np.ndarray:
    x, sr = sf.read(path, dtype="float32", always_2d=True)
    x = x.mean(axis=1)
    return resample_poly(x, SR, sr).astype(np.float32) if sr != SR else x


def level(x: np.ndarray, target: float = -18.0) -> np.ndarray:
    y = x * 10 ** ((target - pyln.Meter(SR).integrated_loudness(x.astype(np.float64))) / 20)
    return np.clip(y, -0.98, 0.98)


def joined(files: list[Path], gap: float = 0.5) -> np.ndarray:
    parts = []
    for f in files:
        parts += [level(load(f)), np.zeros(int(gap * SR), np.float32)]
    return np.concatenate(parts)


def main() -> None:
    OUT.mkdir(exist_ok=True)
    bake = LAB / "bakeoff" / "out"
    samples = {
        "1-new-zonos3.wav": level(load(ROOT / "work" / "vl-samples" / "vo.wav")),
        "2-runner-up-voxcpm2.wav": joined([bake / "voxcpm2" / f"{i}.wav" for i in ORDER if (bake / "voxcpm2" / f"{i}.wav").exists()]),
        "0-old-kokoro.wav": joined([bake / "kokoro-old" / f"{i}.wav" for i in ORDER]),
    }
    for name, x in samples.items():
        sf.write(OUT / name, x, SR, subtype="PCM_16")
        print(f"{name}: {len(x) / SR:.1f}s")
    ep05 = ROOT / "work" / "05-manoj-pandey"
    for name, video in {"3-short05-new-first20s.mp4": ep05 / "final.mp4", "4-short05-old-first20s.mp4": ep05 / "v2" / "final.mp4"}.items():
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(video), "-t", "20", "-c", "copy", str(OUT / name)], check=True)
        print(name)


if __name__ == "__main__":
    main()
