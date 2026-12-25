"""The mix's music bed: audio/music_raw.wav (make_music.py) with a dB envelope, written to audio/music_bed.wav.

Run again after make_music.py:  python episodes/2026-12-25-wled/make_bed.py
The drop-out holds the breath before "And at zero" (a gap between two lines), the swell lifts the end card after the last word.
"""
import subprocess
from pathlib import Path

import numpy as np

AUDIO = Path(__file__).resolve().parent / "audio"
SR = 48000
ENVELOPE = [(58.85, 0.0), (58.98, -12.0), (59.85, -12.0), (59.97, 0.0), (91.8, 0.0), (92.4, 4.5), (200.0, 4.5)]  # (s, dB)

raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(AUDIO / "music_raw.wav"), "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
m = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2)
env = np.interp(np.arange(len(m)) / SR, [t for t, _ in ENVELOPE], [d for _, d in ENVELOPE])
out = (m * 10 ** (env / 20)[:, None]).astype(np.float32)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-", "-c:a", "pcm_f32le", str(AUDIO / "music_bed.wav")], input=out.tobytes(), check=True)
print(f"music_bed.wav: {len(out) / SR:.2f} s, peak {20 * np.log10(np.abs(out).max() + 1e-9):.1f} dBFS")
