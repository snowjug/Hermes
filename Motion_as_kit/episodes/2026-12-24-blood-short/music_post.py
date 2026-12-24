#!/usr/bin/env python3
"""Blood Short bed: make_music, then a 120 Hz high-pass so the bed is heard on phone speakers (sound critic A3). Runs make_music
itself first (RUNBOOK P12). Run from Motion_as_kit with EPISODE=2026-12-24-blood-short; writes audio/music_raw.wav."""
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "analysis"))
import ep  # noqa: E402
import make_music  # noqa: E402

sys.argv = ["make_music.py"]
make_music.main()

path = ep.EP / "audio" / ep.CONFIG["music"].get("file", "music_raw.wav")
x, sr = sf.read(path, always_2d=True)
x = sosfilt(butter(2, 120, "highpass", fs=sr, output="sos"), x, axis=0)
peak = np.abs(x).max()
if peak > 0.98:
    x *= 0.98 / peak
sf.write(path, x, sr, subtype="PCM_24")
print(f"music_post: 120 Hz high-pass, peak {20 * np.log10(np.abs(x).max()):.1f} dBFS -> {path.name}")

