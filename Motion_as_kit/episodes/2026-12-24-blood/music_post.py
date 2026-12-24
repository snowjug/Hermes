#!/usr/bin/env python3
"""Blood video bed: make_music with the sound critic's arrangement contrast (A9) and end-card tail (A8), then a 150 Hz high-pass so
the bed is heard on phones (A2) and an end-card lift with a short fade. Runs make_music itself first (RUNBOOK P12), so it can be
re-run any number of times. Run from Motion_as_kit with EPISODE=2026-12-24-blood; writes audio/music_raw.wav.
The form and tail here mirror the episode.json music block."""
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "analysis"))
import ep  # noqa: E402

FORM = [
    {"name": "drop", "bars": 3, "intensity": 0.85, "elements": {"lead": False}},
    {"name": "break", "bars": 1, "intensity": 0.45, "stop": True},
    {"name": "drop2", "bars": 8, "intensity": 0.85, "elements": {"lead": False}},
    {"name": "drop", "bars": 10, "intensity": 0.8, "elements": {"lead": False}},
    {"name": "drop2", "bars": 8, "intensity": 0.9, "elements": {"lead": False}},
    {"name": "break", "bars": 2, "intensity": 0.25, "stop": True, "elements": {"lead": False, "kick": False, "snare": False, "hat": False, "bass": False}},
    {"name": "build", "bars": 2, "intensity": [0.4, 0.6], "elements": {"lead": False, "kick": False, "snare": False}},
    {"name": "build", "bars": 2, "intensity": [0.6, 0.95], "riser": 2, "elements": {"lead": False}},
    {"name": "drop2", "bars": 5, "intensity": 1.0, "elements": {"lead": False}},
    {"name": "outro", "bars": "rest", "intensity": [0.8, 0.65]},
]

ep.CONFIG["music"]["form"] = FORM
ep.CONFIG["music"]["tail"] = 1.4
import make_music  # noqa: E402

sys.argv = ["make_music.py"]
make_music.main()

path = ep.EP / "audio" / ep.CONFIG["music"].get("file", "music_raw.wav")
x, sr = sf.read(path, always_2d=True)
x = sosfilt(butter(2, 150, "highpass", fs=sr, output="sos"), x, axis=0)
t = np.arange(len(x)) / sr
T = len(x) / sr
# the bed lifts over the end card (+8 dB from the last word) and fades at the very end
lift = 1 + (10 ** (8 / 20) - 1) * np.clip((t - 82.55) / 0.45, 0, 1)
fade = np.clip((T - t) / 0.56, 0, 1)
x = x * (lift * fade)[:, None]
peak = np.abs(x).max()
if peak > 0.98:
    x *= 0.98 / peak
sf.write(path, x, sr, subtype="PCM_24")
print(f"music_post: 150 Hz high-pass, end lift from 82.55 s, fade to {T:.2f} s, peak {20 * np.log10(np.abs(x).max()):.1f} dBFS -> {path.name}")
