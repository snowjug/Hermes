#!/usr/bin/env python3
"""Bed post-process for the Cinetic video (sound critic S4 and S7): high-pass at 90 Hz, lift the music in every voice gap, and stop it for one beat before THE CATCH.
It first runs analysis/make_music.py (which writes the bed named by episode.json music.file), then processes that fresh file in place, so it can never be applied twice.
    ~/hermes-run/venv-media/bin/python tools/music_post.py
"""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfiltfilt

EP = Path(__file__).resolve().parent.parent
KIT = EP.parent.parent
SR = 48000
LIFT_DB, END_DB, RAMP = 5.0, 8.0, 0.10

bed = EP / 'audio' / json.loads((EP / 'episode.json').read_text())['music']['file']
subprocess.run([sys.executable, str(KIT / 'analysis/make_music.py')], env={**os.environ, 'EPISODE': EP.name}, cwd=KIT, check=True)
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(bed), '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
x = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).astype(np.float64)
x = sosfiltfilt(butter(4, 90, 'highpass', fs=SR, output='sos'), x, axis=0)

lines = json.loads((EP / 'data/lyrics.json').read_text())['lines']
words = [w for line in lines for w in line['words']]
dur = len(x) / SR
t = np.arange(len(x)) / SR
gain_db = np.zeros(len(x))
gaps = [(0.0, words[0]['start'])] + [(a['end'], b['start']) for a, b in zip(words, words[1:])] + [(words[-1]['end'], dur)]
for a, b in gaps:
    if b - a < 0.4 and not (a == 0.0 or b == dur):
        continue
    ramp_in = np.clip((t - (a + 0.03)) / RAMP, 0, 1)
    ramp_out = np.ones_like(t) if b == dur else np.clip(((b - 0.03) - t) / RAMP, 0, 1)
    gain_db = np.maximum(gain_db, (END_DB if b == dur else LIFT_DB) * np.minimum(ramp_in, ramp_out))
g = 10 ** (gain_db / 20)

# one beat of silence before the catch (the impact lands into it)
norm = lambda s: re.sub(r'[^a-z0-9]', '', s.lower())
catch = next(w for line in lines if line['text'].startswith('The catch') for w in line['words'] if norm(w['w']) == 'catch')
m0, m1 = catch['start'] - 0.56, catch['start'] - 0.04
g *= 1 - np.clip(np.minimum((t - m0) / 0.03, (m1 - t) / 0.03), 0, 1)

y = (x * g[:, None]).astype(np.float32)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_f32le', str(bed)], input=y.tobytes(), check=True)
print(f'wrote {bed.name}: {dur:.2f}s, lift {LIFT_DB} dB in voice gaps, stop {m0:.2f}-{m1:.2f}s, peak {20 * np.log10(np.abs(y).max() + 1e-9):.1f} dBFS')
