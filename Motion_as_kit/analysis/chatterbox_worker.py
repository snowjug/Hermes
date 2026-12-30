"""Chatterbox (Resemble AI, MIT) on the CPU with its default voice, for tts_kokoro.py's "chatterbox" engine: the voice of the
October openGym and text-to-cad videos (exaggeration 0.65, cfg 0.4). Runs in its own Python env ($CHATTERBOX_DIR, default
~/hermes-run/chatterbox: venv/ with chatterbox-tts 0.1.6); the weights are ResembleAI/chatterbox in the Hugging Face cache.

Protocol (as ming_worker.py): one JSON request per stdin line, {"text", "exaggeration", "cfg", "temperature", "seed", "out"} and optionally "ref" (a
licensed reference clip whose voice is used instead of the default one);
one JSON reply per stdout line. The model is loaded once, at the first request; all logging goes to stderr."""
import json
import os
import sys
import time
import warnings
from pathlib import Path

REVISION = "5bb1f6ee58e50c3b8d408bc82a6d3740c2db6e18"  # pinned: a new upstream default voice must not replace this one unnoticed
FILES = ("ve.safetensors", "t3_cfg.safetensors", "s3gen.safetensors", "tokenizer.json", "conds.pt")
os.environ.setdefault("OMP_WAIT_POLICY", "PASSIVE")  # before torch: idle threads sleep instead of spinning; on a busy VM this halves the time of the token model
REPLY = os.fdopen(os.dup(1), "w", buffering=1)
os.dup2(2, 1)  # anything the libraries print goes to stderr, not into the protocol
warnings.filterwarnings("ignore")


def load():
    import torch
    from chatterbox.tts import ChatterboxTTS
    from huggingface_hub import hf_hub_download

    torch.set_num_threads(int(os.environ.get("CHATTERBOX_THREADS", "6")))
    paths = [hf_hub_download("ResembleAI/chatterbox", f, revision=REVISION) for f in FILES]
    return torch, ChatterboxTTS.from_local(Path(paths[0]).parent, "cpu")


def main() -> None:
    torch = tts = default = ref = None
    for line in sys.stdin:
        job = json.loads(line)
        try:
            t = time.time()
            if tts is None:
                torch, tts = load()
                default = tts.conds  # the pinned default voice
            import soundfile as sf

            torch.manual_seed(int(job.get("seed", 1)))
            exaggeration = float(job.get("exaggeration", 0.65))
            if job.get("ref") != ref:
                if job.get("ref"):
                    tts.prepare_conditionals(job["ref"], exaggeration=exaggeration)
                else:
                    tts.conds = default
                ref = job.get("ref")
            wav = tts.generate(job["text"], exaggeration=exaggeration, cfg_weight=float(job.get("cfg", 0.4)),
                               temperature=float(job.get("temperature", 0.8))).squeeze(0).cpu().numpy()
            sf.write(job["out"], wav, tts.sr)
            REPLY.write(json.dumps({"ok": True, "seconds": round(len(wav) / tts.sr, 2), "took": round(time.time() - t, 1)}) + "\n")
        except Exception as exc:  # noqa: BLE001 - reported to the caller, which decides
            REPLY.write(json.dumps({"ok": False, "error": f"{type(exc).__name__}: {exc}"}) + "\n")


if __name__ == "__main__":
    main()
