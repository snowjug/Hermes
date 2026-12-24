"""Ming-3.0-tts 0.5B (inclusionAI, MIT) on the CPU, for tts_kokoro.py's "ming" engine. Runs in its own Python env
($MING_DIR, default ~/hermes-run/ming: venv/, src/ = github.com/inclusionAI/Ming-3.0-tts, model/ = the HF checkpoint).

Protocol: one JSON request per stdin line, {"text", "voice", "seed", "out"}; one JSON reply per stdout line. The model
is loaded once, at the first request; all logging goes to stderr."""
import json
import os
import sys
import time
import warnings
from pathlib import Path

MING = Path(os.environ.get("MING_DIR", Path.home() / "hermes-run" / "ming"))
REPLY = os.fdopen(os.dup(1), "w", buffering=1)
os.dup2(2, 1)  # anything the libraries print goes to stderr, not into the protocol
warnings.filterwarnings("ignore")


def load():
    import torch

    sys.path.insert(0, str(MING / "src"))
    from ming_tts import MingTTS

    torch.set_num_threads(int(os.environ.get("MING_THREADS", "6")))
    tts = MingTTS(str(MING / "model"), device="cpu", text_normalization=False)
    tts.model = tts.model.float()  # no AVX512-BF16 here: bf16 would be emulated
    if os.environ.get("MING_INT8", "1") == "1":  # about twice as fast; a take whisper mishears is made again
        torch.ao.quantization.quantize_dynamic(tts.model, {torch.nn.Linear}, dtype=torch.qint8, inplace=True)
    return torch, tts


def main() -> None:
    torch = tts = None
    for line in sys.stdin:
        job = json.loads(line)
        try:
            t = time.time()
            if tts is None:
                torch, tts = load()
            torch.manual_seed(int(job.get("seed", 1)))
            wav = tts.synthesize(task="IP", text=job["text"], controls={"ip": job["voice"]}, raw_text=True,
                                 output_path=job["out"])
            REPLY.write(json.dumps({"ok": True, "seconds": round(wav.shape[-1] / tts.sample_rate, 2),
                                    "took": round(time.time() - t, 1)}) + "\n")
        except Exception as exc:  # noqa: BLE001 - reported to the caller, which decides
            REPLY.write(json.dumps({"ok": False, "error": f"{type(exc).__name__}: {exc}"}) + "\n")


if __name__ == "__main__":
    main()
