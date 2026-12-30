"""make_memo.py: the quiet "voice memo" for the AudioMass demo (our own words, a Kokoro voice unlike the narrator):
two short sentences about 22 dB under full level with a long silent gap between them. Run under the voice lock:
flock ~/.voice.lock ~/hermes-run/venv-media/bin/python make_memo.py"""
import pathlib

import numpy as np
import soundfile as sf

import common  # noqa: F401  (paths)
from common import KIT, RUN

import sys
sys.path.insert(0, str(KIT / "analysis"))
from tts_kokoro import load_kokoro  # noqa: E402

LINES = ("Hi, it's Maya. Just a quick reminder, the museum trip is on Friday.",
         "Bring your lunch and a warm coat. See you at the front gate!")

k = load_kokoro(threads=2)
takes = []
for line in LINES:
    samples, sr = k.create(line, voice="af_heart", speed=1.0, lang="en-us")
    takes.append(samples.astype(np.float32))
quiet = 10 ** (-22 / 20) / max(float(np.abs(t).max()) for t in takes)
gap = np.zeros(int(sr * 4.5), dtype=np.float32)
lead = np.zeros(int(sr * 0.6), dtype=np.float32)
memo = np.concatenate([lead, takes[0] * quiet, gap, takes[1] * quiet, lead])
out = RUN / "work/voice-memo.wav"
sf.write(out, memo, sr, subtype="PCM_16")
print(out.name, round(len(memo) / sr, 2), "s", sr, "Hz, peak", round(float(20 * np.log10(np.abs(memo).max())), 1), "dBFS")
