"""Lift the music under the end card: after the last word the bed stayed at its under-voice level, so the Short seemed to fade out.

Run after analysis/make_music.py (--seconds 28.62, so the closing bar line lands past the end) and before analysis/sfx_mix.py:
venv-media/bin/python episodes/2026-12-24-immich-short/music_lift.py
It edits audio/music_raw.wav once (audio/music_lift.json remembers the result, so a second run changes nothing).
"""
import hashlib
import json
from pathlib import Path

import numpy as np
import soundfile as sf

AUDIO = Path(__file__).parent / "audio"
# seconds -> gain dB (linear in dB between points): the last word ends at 26.91
POINTS = [(26.92, 0.0), (27.12, 7.0), (28.62, 7.0)]


def main():
    wav, meta = AUDIO / "music_raw.wav", AUDIO / "music_lift.json"
    sha = lambda: hashlib.sha1(wav.read_bytes()).hexdigest()
    if meta.exists() and json.loads(meta.read_text())["out_sha1"] == sha():
        print("music_lift: already applied")
        return
    x, sr = sf.read(wav, dtype="float32", always_2d=True)
    t = np.arange(len(x)) / sr
    db = np.interp(t, [p[0] for p in POINTS], [p[1] for p in POINTS])
    y = x * (10 ** (db / 20))[:, None]
    peak = float(np.abs(y).max())
    if peak > 0.98:
        y *= 0.98 / peak
    sf.write(wav, y, sr, subtype="PCM_24")
    meta.write_text(json.dumps({"points": POINTS, "out_sha1": sha()}))
    print("music_lift: applied", POINTS)


main()
