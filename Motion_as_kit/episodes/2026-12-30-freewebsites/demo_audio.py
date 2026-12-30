"""demo_audio.py: put the real demo sounds into their pauses of the voice track (audio/voiceover.mp3, which the mixer
reads): the husky howl from the CC0 clip (after line v8), a second of the quiet memo (after "can you even hear this?",
line v14) and the memo before and after AudioMass (after line a9).  The same recordings as on 29 Dec.  Run after
voice_chain.sh; audio/voiceover.wav stays clean, so running it again is safe (audio_vo.py rebuilds the mp3 from the wav
anyway)."""
import json
import pathlib
import subprocess
import sys

import numpy as np

EP = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(EP))
import line_ids  # noqa: E402

OLD = pathlib.Path.home() / "hermes-run/daily/runs/r20261229-2150-1"
SR = 48000
POS = line_ids.positions(json.loads((EP / "script.json").read_text()))


def decode(path, start=0.0, length=None):
    cmd = ["ffmpeg", "-v", "error", "-ss", f"{start:.3f}"] + (["-t", f"{length:.3f}"] if length else []) + [
        "-i", str(path), "-vn", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"]
    return np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, dtype=np.float32).copy()


def speech_rms(x):
    """RMS over the loud (speech) parts only"""
    win = SR // 20
    frames = x[: len(x) // win * win].reshape(-1, win)
    rms = np.sqrt((frames ** 2).mean(axis=1))
    loud = rms[rms > 10 ** (-40 / 20)]
    return float(np.sqrt((loud ** 2).mean())) if len(loud) else float(np.sqrt((x ** 2).mean()))


def level(clip, target_rms, ceiling=10 ** (-2 / 20)):
    g = target_rms / max(speech_rms(clip), 1e-6)
    clip = clip * min(g, ceiling / max(float(np.abs(clip).max()), 1e-6))
    f = int(0.03 * SR)
    clip[:f] *= np.linspace(0, 1, f)
    clip[-f:] *= np.linspace(1, 0, f)
    return clip


def placements(lines):
    """[(seconds, source, start in source, length, dB relative to the narration)]"""
    howl = lines[POS["v8"]]["end"] + 0.15
    after_line = lines[POS["a9"]]["end"] + 0.15
    memo = OLD / "work/voice-memo.wav"
    fixed = OLD / "work/downloads/voice-memo-fixed.mp3"
    return [
        (howl, OLD / "assets/husky.mp4", 27.0, 2.75, -1.0),
        (lines[POS["v14"]]["end"] + 0.15, memo, 0.55, 1.2, -15.0),
        (after_line, memo, 0.55, 1.9, -15.0),
        (after_line + 2.25, fixed, 0.55, 2.9, -1.0),
    ]


def main():
    lines = json.loads((EP / "data/lyrics.json").read_text())["lines"]
    voice = decode(EP / "audio/voiceover.wav")
    target = speech_rms(voice)
    for t, src, start, length, rel in placements(lines):
        clip = level(decode(src, start, length), target * 10 ** (rel / 20))
        i = int(t * SR)
        seg = voice[i:i + len(clip)]
        overlap = float(np.abs(seg).max()) if len(seg) else 0.0
        if overlap > 0.05:
            raise SystemExit(f"{src.name} at {t:.2f} s would cover speech (peak {overlap:.2f}): lengthen the pause_after")
        voice[i:i + len(clip)] += clip[: len(seg)]
        print(f"{pathlib.Path(src).name}: {t:.2f}-{t + len(clip) / SR:.2f} s, {rel:+.0f} dB to the narration")
    out = EP / "audio/voiceover.mp3"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-b:a", "192k", str(out)],
                   input=np.clip(voice, -1, 1).astype(np.float32).tobytes(), check=True)
    print("wrote", out)


if __name__ == "__main__":
    main()
