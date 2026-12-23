"""Independent check of the music level in a finished mix: the music is what is left of mix.wav after taking out the
voice-and-effects mix (mix_nomusic.wav), fitted per second; then the same measures as kit/mix.py (speech_levels),
here against the voice with its effects.

    .venv/bin/python kit/music_level.py work/<ep>"""
import json
import sys

import numpy as np
import soundfile as sf

from mix import speech_levels

work = sys.argv[1]
mix, sr = sf.read(f"{work}/mix.wav")
dry, _ = sf.read(f"{work}/mix_nomusic.wav")
words = [(w["s"], w["e"]) for l in json.load(open(f"{work}/timeline.json"))["lines"] for w in l["words"]]
n = min(len(mix), len(dry))
mix, dry = mix[:n], dry[:n]
music = np.empty_like(mix)
for a in range(0, n, sr):
    x, y = dry[a:a + sr], mix[a:a + sr]
    k = float(np.sum(x * y) / (np.sum(x * x) + 1e-12))
    music[a:a + sr] = y - k * x
levels = speech_levels(dry.T.mean(axis=0), music.T, words)
print(f"under the voice: median {levels['median']} dB, p10 {levels['p10']} dB | speech band 0.8-4 kHz: median "
      f"{levels['speech_median']} dB, p10 {levels['speech_p10']} dB | pauses: loudest {levels['pauses']} dB under "
      f"(speech band {levels['speech_pauses']}), average {levels['pause_level']} dB under")
