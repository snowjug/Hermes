"""Design the series' character voices with VoxCPM2 (Apache-2.0, run by llama.cpp): every voice is invented from a
description, never cloned from a person. A few seeds per character; `--pick` copies the chosen take to the reference
clip that the production engine clones.

    .venv/bin/python kit/voice_design.py [--only betaal,vikram] [--seeds 3,11]
    .venv/bin/python kit/voice_design.py --pick betaal=11

Candidates: models/voice/refs/candidates/<name>-<seed>.wav; chosen: models/voice/refs/<name>.wav."""
import argparse
import os
import shutil
import subprocess
import tempfile
import time

from common import MODELS

VOICE = MODELS / "voice"
REFS = VOICE / "refs"
LLAMA = next((VOICE / "llama").glob("llama-b*"), VOICE / "llama")
SPK_CLI = VOICE / "zonos3.cpp-src" / "servers" / "ggml" / "build" / "spk-encoder-cli"

# name: (description read by VoxCPM2 as voice design, sentence that shows the character's manner)
CAST = {
    "betaal": ("An elderly male spirit, low husky breathy voice, sly, teasing and playful, a mischievous storyteller",
               "हम्म... राजा! सुनो, आज की कहानी बड़ी मज़ेदार है। हा हा, ध्यान से सुनना!"),
    "vikram": ("A middle-aged king, very deep calm baritone, slow, dignified and sure of himself",
               "सुनो बेताल, न्याय वही है, जो सच पर टिका हो। मेरा फ़ैसला साफ़ है।"),
    "veer": ("A mature male documentary narrator, warm deep chest voice, serious and proud, clear diction",
             "ऊँची बर्फ़ीली चोटियों पर, एक जवान अकेला आगे बढ़ा। उसने पीछे मुड़कर नहीं देखा।"),
    "kahani": ("A lively woman storyteller in her thirties, warm, bright and very expressive",
               "अरे सुनो! एक दिन बादशाह ने दरबार में एक अजीब सवाल पूछा। सब चुप!"),
    "chatur": ("A clever young man, light quick voice, cheerful, witty and confident",
               "अरे हुज़ूर, ये तो बहुत आसान है! बस एक मिनट दीजिए, अभी बताता हूँ।"),
    "raja": ("A big hearty emperor, deep booming regal voice, commanding and amused",
             "क्या कहा? ऐसा कैसे हो सकता है! मुझे अभी इसका जवाब चाहिए!"),
}


def design(name: str, seed: int, threads: int) -> None:
    desc, text = CAST[name]
    out = REFS / "candidates" / f"{name}-{seed}.wav"
    if out.exists():
        return
    out.parent.mkdir(parents=True, exist_ok=True)
    cmd = ["nice", "-n", "10", str(LLAMA / "llama-tts"), "-m", str(VOICE / "voxcpm2" / "VoxCPM2-Q8_0.gguf"),
           "-mm", str(VOICE / "voxcpm2" / "mmproj-VoxCPM2-BF16.gguf"), "-t", str(threads), "--poll", "0",
           "--seed", str(seed), "-n", "60", "-p", f"({desc}){text}", "-o", str(out)]
    t0 = time.time()
    env = {**os.environ, "OMP_WAIT_POLICY": "PASSIVE", "GOMP_SPINCOUNT": "0"}
    r = subprocess.run(cmd, capture_output=True, text=True, env=env)
    if r.returncode or not out.exists():
        raise SystemExit(f"{name} seed {seed} failed:\n{r.stderr[-2000:]}")
    print(f"{out.name} in {time.time() - t0:.0f}s", flush=True)


def pick(name: str, seed: int) -> None:
    """The chosen take becomes the character's reference clip and its ZONOS3 speaker embedding."""
    wav, emb = REFS / f"{name}.wav", REFS / f"{name}.npy"
    shutil.copy2(REFS / "candidates" / f"{name}-{seed}.wav", wav)
    embed(wav, emb)
    print(f"{name} = seed {seed} -> {emb.name}")


def embed(wav, out) -> None:
    with tempfile.TemporaryDirectory() as d:
        mono = f"{d}/ref.wav"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-ac", "1", "-ar", "24000", mono], check=True)
        subprocess.run([str(SPK_CLI), str(VOICE / "zonos3" / "spk-encoder.gguf"), "--audio", mono, str(out), "--cpu"],
                       check=True, capture_output=True, env={**os.environ, "SPK_THREADS": "4"})


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default=",".join(CAST))
    ap.add_argument("--seeds", default="3,11,29")
    ap.add_argument("--threads", type=int, default=6)
    ap.add_argument("--pick", default="", help="name=seed[,name=seed]: make these takes the reference voices")
    a = ap.parse_args()
    if a.pick:
        for item in a.pick.split(","):
            name, seed = item.split("=")
            pick(name, int(seed))
        return
    for seed in (int(s) for s in a.seeds.split(",")):  # one take of every voice first, then more seeds
        for name in a.only.split(","):
            design(name, seed, a.threads)


if __name__ == "__main__":
    main()
