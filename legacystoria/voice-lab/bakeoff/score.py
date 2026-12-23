"""Score bake-off takes that nobody can listen to here.

    .venv-score/bin/python bakeoff/score.py <engine> [<engine> ...]      -> bakeoff/scores.json + a table
Reads bakeoff/out/<engine>/<line>.wav for every line of bakeoff/lines.json.

wer      Whisper large-v3-turbo (Hindi) word error rate: intelligibility. Not prosody.
f0       median pitch (Hz), its SD and 5-95 % range in semitones: how much the pitch moves. Not whether it moves well.
pauses   silences of 0.15 s or more inside a take, and their total: phrasing. Not whether they fall in the right place.
rate     Devanagari syllables per second of speech (pauses left out); its spread across a speaker's lines shows
         pace changing with the delivery.
utmos    UTMOS22-strong predicted naturalness (1-5), distill: DistillMOS. Both are trained mostly on English and
         Japanese: they rate clean, natural-sounding audio, not acting, and a flat reading can score high.
voice    cosine similarity of ZONOS3 speaker embeddings: within one character (higher = one consistent voice),
         and between Betaal and Vikram (lower = two distinct voices)."""
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import parselmouth
import pyloudnorm as pyln
import soundfile as sf
import torch
import torchaudio

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(ROOT / "kit"))
from common import wer  # noqa: E402

SPK = ROOT / "models" / "voice" / "zonos3"
SPK_CLI = ROOT / "models" / "voice" / "zonos3.cpp-src" / "servers" / "ggml" / "build" / "spk-encoder-cli"


def syllables(text: str) -> int:
    n = 0
    for w in re.findall(r"[\u0900-\u097f]+", text):
        chars = list(w)
        for i, c in enumerate(chars):
            if "\u0904" <= c <= "\u0914":
                n += 1
            elif "\u0915" <= c <= "\u0939" or "\u0958" <= c <= "\u095f":
                nxt = chars[i + 1] if i + 1 < len(chars) else ""
                if nxt == "\u093c":
                    nxt = chars[i + 2] if i + 2 < len(chars) else ""
                if nxt != "\u094d":
                    n += 1
        if len(chars) > 1 and ("\u0915" <= chars[-1] <= "\u0939"):
            n -= 1  # Hindi drops the word-final schwa
    return max(1, n)


def pauses(x: np.ndarray, sr: int) -> tuple[float, list[float]]:
    hop = int(sr * 0.01)
    rms = np.array([np.sqrt(np.mean(x[i:i + hop] ** 2) + 1e-12) for i in range(0, len(x) - hop, hop)])
    db = 20 * np.log10(rms / (np.percentile(rms, 95) + 1e-12))
    loud = np.where(db > -35)[0]
    if len(loud) == 0:
        return 0.0, []
    a, b = loud[0], loud[-1] + 1
    quiet, gaps = 0, []
    for v in db[a:b]:
        if v <= -35:
            quiet += 1
        else:
            if quiet >= 15:
                gaps.append(quiet * 0.01)
            quiet = 0
    return (b - a) * 0.01, gaps


def pitch(path: str) -> np.ndarray:
    snd = parselmouth.Sound(path)
    f0 = snd.to_pitch_ac(time_step=0.01, pitch_floor=60, pitch_ceiling=500, voicing_threshold=0.45)
    v = f0.selected_array["frequency"]
    return v[v > 0]


def embed(path: str) -> np.ndarray | None:
    if not SPK_CLI.exists():
        return None
    with tempfile.TemporaryDirectory() as d:
        wav = f"{d}/a.wav"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", path, "-ac", "1", "-ar", "24000", wav], check=True)
        out = f"{d}/e.npy"
        subprocess.run([str(SPK_CLI), str(SPK / "spk-encoder.gguf"), "--audio", wav, out, "--cpu"], check=True,
                       capture_output=True)
        e = np.load(out).astype(np.float64).ravel()
    return e / (np.linalg.norm(e) + 1e-12)


def main() -> None:
    mos = "--no-mos" not in sys.argv
    engines = [a for a in sys.argv[1:] if not a.startswith("--")]
    torch.set_num_threads(3)
    from faster_whisper import WhisperModel

    lines = json.loads((HERE / "lines.json").read_text(encoding="utf-8"))
    utmos = distill = None
    if mos:
        from distillmos import ConvTransformerSQAModel

        utmos = torch.hub.load("tarepan/SpeechMOS:v1.2.0", "utmos22_strong", trust_repo=True)
        distill = ConvTransformerSQAModel().eval()
    whisper = WhisperModel("large-v3-turbo", device="cpu", compute_type="int8", cpu_threads=4)
    out_file = HERE / "scores.json"
    scores = json.loads(out_file.read_text(encoding="utf-8")) if out_file.exists() else {}
    for engine in engines:
        rows, embs = [], {}
        for line in lines:
            path = HERE / "out" / engine / f"{line['id']}.wav"
            if not path.exists():
                continue
            x, sr = sf.read(path, dtype="float32", always_2d=True)
            x = x.mean(axis=1)
            segs, _ = whisper.transcribe(str(path), language="hi", beam_size=5, temperature=0.0,
                                         condition_on_previous_text=False, vad_filter=False)
            heard = " ".join(s.text.strip() for s in segs)
            span, gaps = pauses(x, sr)
            f0 = pitch(str(path))
            st = 12 * np.log2(f0 / np.median(f0)) if len(f0) else np.zeros(1)
            u = d = None
            if mos:
                w16 = torchaudio.functional.resample(torch.from_numpy(x), sr, 16000).unsqueeze(0)
                with torch.inference_mode():
                    u, d = round(float(utmos(w16, 16000)), 2), round(float(distill(w16)), 2)
            speech = max(0.1, span - sum(gaps))
            rows.append({"line": line["id"], "speaker": line["speaker"], "wer": round(wer(line["text"], heard), 3),
                         "heard": heard, "dur": round(len(x) / sr, 2), "rate": round(syllables(line["text"]) / speech, 2),
                         "f0": round(float(np.median(f0)), 1) if len(f0) else 0.0, "f0_sd_st": round(float(np.std(st)), 2),
                         "f0_range_st": round(float(np.percentile(st, 95) - np.percentile(st, 5)), 1),
                         "pauses": len(gaps), "pause_s": round(float(sum(gaps)), 2),
                         "lufs": round(float(pyln.Meter(sr).integrated_loudness(x.astype(np.float64))), 1) if len(x) > sr * 0.5 else None,
                         "utmos": u, "distill": d})
            print(f"  .. {engine}/{line['id']}", flush=True)
            e = embed(str(path))
            if e is not None:
                embs[line["id"]] = (line["speaker"], e)
        if not rows:
            print(engine, "no takes")
            continue
        within, between = [], []
        ids = list(embs)
        for i, a in enumerate(ids):
            for b in ids[i + 1:]:
                sim = float(embs[a][1] @ embs[b][1])
                (within if embs[a][0] == embs[b][0] else between).append(sim)
        betaal = [r for r in rows if r["speaker"] == "betaal"]
        summary = {k: round(float(np.mean([r[k] for r in rows])), 3)
                   for k in ("wer", "f0_sd_st", "f0_range_st", "pause_s", "utmos", "distill") if rows[0][k] is not None}
        summary["rate_spread"] = round(float(np.std([r["rate"] for r in betaal])), 2) if betaal else None
        summary["f0_line_spread_st"] = round(float(np.std(12 * np.log2(np.array([r["f0"] for r in betaal if r["f0"]])))), 2) if betaal else None
        summary["f0_betaal"] = round(float(np.median([r["f0"] for r in betaal])), 1) if betaal else None
        summary["f0_vikram"] = next((r["f0"] for r in rows if r["speaker"] == "vikram"), None)
        summary["voice_within"] = round(float(np.mean(within)), 3) if within else None
        summary["voice_between"] = round(float(np.mean(between)), 3) if between else None
        scores[engine] = {"summary": summary, "lines": rows}
        out_file.write_text(json.dumps(scores, ensure_ascii=False, indent=1), encoding="utf-8")
        print(engine, json.dumps(summary))
        for r in rows:
            print(f"  {r['line']:8s} wer {r['wer']:.2f} f0 {r['f0']:5.0f} sd {r['f0_sd_st']:4.1f} range {r['f0_range_st']:4.1f} "
                  f"rate {r['rate']:4.1f} pauses {r['pauses']} {r['pause_s']:.2f}s utmos {r['utmos']} dur {r['dur']}  {r['heard']}")


if __name__ == "__main__":
    main()
