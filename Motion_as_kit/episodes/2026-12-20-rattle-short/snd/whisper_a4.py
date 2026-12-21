"""SND-A4 / FCT-F11 check (audio helper): does a LARGER Whisper than the gate's base.en still hear 'and Anthropic' (16.57 s) or 'githubs' / 'get hubs' (19.52 s)?
The voice is final and is never re-taken: this only listens. Cuts of the voice file (audio/voiceover.wav, untouched), of the voice stem as mixed (out/stems/voice.wav: de-essed, EQ'd, limited) and of
the final mix (out/mix.wav), around 'open-source Anthropic' (16.3-17.5 s) and 'GitHub stars' (19.3-20.2 s), and the whole of each file; models small and/or medium (faster-whisper, int8, CPU).

    python snd/whisper_a4.py small [medium]       writes work/audio/whisper_a4_<model>.json and prints the words with their probabilities
"""
import json, re, sys, time
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from measure import decode, SR, EP  # noqa: E402
import soundfile as sf  # noqa: E402

CUTS = {"anthropic 16.3-17.5": (16.3, 17.5), "github 19.3-20.2": (19.3, 20.2)}
SOURCES = {"voiceover.wav (final voice file)": EP / "audio" / "voiceover.wav", "voice stem as mixed": EP / "out" / "stems" / "voice.wav", "final mix out/mix.wav": EP / "out" / "mix.wav"}


def transcribe(wm, x16k):
    segs, _ = wm.transcribe(x16k, language="en", beam_size=5, word_timestamps=True, condition_on_previous_text=False, vad_filter=False, temperature=0.0)
    words = []
    for s in segs:
        for w in s.words or []:
            words.append((w.word.strip(), round(w.start, 2), round(w.end, 2), round(float(w.probability), 2)))
    return words


def resample16k(path, a=None, b=None):
    x = decode(path, 1)[0]
    if a is not None:
        x = x[int(a * SR):int(b * SR)]
    # 48 kHz -> 16 kHz by an exact 3:1 polyphase (zero-phase FIR from scipy)
    from scipy.signal import resample_poly
    return resample_poly(x, 1, 3).astype(np.float32)


def main():
    from faster_whisper import WhisperModel
    out = {}
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    sources = {k: v for k, v in SOURCES.items() if "--mix-only" not in sys.argv or "mix.wav" in str(v)}
    for model in args or ["small"]:
        t0 = time.time()
        wm = WhisperModel(model, device="cpu", compute_type="int8", cpu_threads=3)
        load_s = time.time() - t0
        print(f"== {model}: loaded in {load_s:.0f} s", flush=True)
        res = {"load_s": round(load_s, 1), "cuts": {}, "full": {}}
        for sname, p in sources.items():
            for cname, (a, b) in CUTS.items():
                w = transcribe(wm, resample16k(p, a, b))
                res["cuts"][f"{sname} | {cname}"] = w
                print(f"  {sname:34s} {cname:20s}", " ".join(f"{t}({pr})" for t, _, _, pr in w), flush=True)
            w = None if "--no-full" in sys.argv else transcribe(wm, resample16k(p))
            if w is not None:
                res["full"][sname] = w
                txt = " ".join(t for t, _, _, _ in w)
                print(f"  {sname:34s} FULL: {txt}", flush=True)
        out[model] = res
        (EP / "work" / "audio" / f"whisper_a4_{model}{'_mix' if '--mix-only' in sys.argv else ''}.json").write_text(json.dumps(res, indent=1), encoding="utf-8")
        print(f"   {model} total {time.time() - t0:.0f} s", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
