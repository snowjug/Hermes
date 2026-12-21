#!/usr/bin/env python3
"""The Short's bed, after analysis/make_music.py: a 75 Hz high-pass (zero-phase, 8th order in effect) on audio/music_raw.wav.

    EPISODE=2026-12-20-ladybird-short python episodes/2026-12-20-ladybird-short/short_music_post.py

Why: the 'industrial-lab' arrangement puts 37 % of its energy in 40-65 Hz (the kick's 47 / 53 Hz and the hum), which is the same for every key; a phone does
not play it, and it made this bed a clone of the Stellarium Short's by any chroma measure that counts the sub. The 100 Hz+ body of the kick and everything
harmonic stay. The bar-line events, the beat grid and the sections are untouched (music_meta.json / music_events.json come from make_music.py).
Run order: make_music.py -> this -> analysis/audio_vo.py (rebuilds data/audio.json) -> short_mix.py.  Idempotent: a sidecar (audio/music_post.json) remembers the hash of the file it wrote.
"""
import hashlib, json, os, subprocess, sys, wave
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfiltfilt

HERE = Path(__file__).resolve().parent
SR = 48000
HP_HZ = 75.0
SRC = HERE / "audio" / "music_raw.wav"
SIDE = HERE / "audio" / "music_post.json"


def sha1(p):
    return hashlib.sha1(p.read_bytes()).hexdigest()


def main():
    if SIDE.exists() and json.loads(SIDE.read_text())["out_sha1"] == sha1(SRC):
        print("music_raw.wav is already high-passed (sidecar matches): nothing to do")
        return 0
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(SRC), "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).T.astype(np.float64)
    sos = butter(4, HP_HZ, btype="highpass", fs=SR, output="sos")
    y = sosfiltfilt(sos, x, axis=1)
    rms = lambda a: 20 * np.log10(np.sqrt(np.mean(a ** 2)) + 1e-12)
    pk = lambda a: 20 * np.log10(np.abs(a).max() + 1e-12)
    print(f"high-pass {HP_HZ:g} Hz: RMS {rms(x):.2f} -> {rms(y):.2f} dBFS ({rms(y) - rms(x):+.2f} dB), peak {pk(x):.2f} -> {pk(y):.2f} dBFS")
    i32 = np.ascontiguousarray((np.clip(y.T, -1, 1) * 8388607).astype("<i4"))
    pcm = i32.view(np.uint8).reshape(-1, 4)[:, :3].tobytes()
    with wave.open(str(SRC), "wb") as f:
        f.setnchannels(2); f.setsampwidth(3); f.setframerate(SR); f.writeframes(pcm)
    SIDE.write_text(json.dumps({"hp_hz": HP_HZ, "rms_change_db": round(float(rms(y) - rms(x)), 3), "out_sha1": sha1(SRC)}, indent=1), encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
