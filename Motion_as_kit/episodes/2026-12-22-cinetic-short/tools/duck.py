#!/usr/bin/env python3
"""tools/duck.py: a copy of the music bed with a duck keyed on the spoken words (audio/music_duck.wav + .json).

sfx_mix.py's own duck follows the voice envelope with a 180 ms release, so the bed swells back inside the windows at the end
of every phrase (qa_audio voice>music, 10th percentile). This duck holds through each word group (hold 0.38 s, short
breaths stay ducked) and releases smoothly; sfx_cues.py points the mix at the copy and switches the mix's own duck off.
Sound critic A1/A2: the bed is high-passed and lifted in the phone band, the last two bars repeat over the ring-out and
swell into the loop after the last word.
"""
import json
import subprocess
from pathlib import Path

import numpy as np

EP = Path(__file__).resolve().parent.parent
SR = 48000
DEPTH, ATTACK, HOLD, RELEASE = 8.0, 0.08, 0.38, 0.35
# -6 dB keeps the EQ from clipping; the mix level is set from the RMS drop below, so it cancels out
AF = "volume=-6dB,highpass=f=110,highpass=f=110,equalizer=f=250:t=q:w=1:g=-3,equalizer=f=1800:t=q:w=0.8:g=4"
REPEAT = (23.71, 28.325)  # bars 11-12 (episode.json form)

raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(EP / "audio" / "music_raw.wav"), "-af", AF, "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"],
                     capture_output=True, check=True).stdout
x = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()
dur = json.loads((EP / "data" / "audio.json").read_text(encoding="utf-8"))["duration"]
x = np.pad(x, ((0, max(0, int(round(dur * SR)) - len(x))), (0, 0)))
a, b = (int(v * SR) for v in REPEAT)
x[b:] = np.tile(x[a:b], (2, 1))[:len(x) - b]
words = [w for l in json.loads((EP / "data" / "lyrics.json").read_text(encoding="utf-8"))["lines"] for w in l["words"]]
spans = []
for w in words:
    s0, s1 = w["start"] - 0.02, w["end"] + HOLD
    if spans and s0 - spans[-1][1] < 0.3:
        spans[-1][1] = max(spans[-1][1], s1)
    else:
        spans.append([s0, s1])
t = np.arange(len(x)) / SR
depth = np.zeros(len(x))
for s0, s1 in spans:
    ramp = np.minimum(np.clip((t - (s0 - ATTACK)) / ATTACK, 0, 1), np.clip(((s1 + RELEASE) - t) / RELEASE, 0, 1))
    depth = np.maximum(depth, ramp)
end = words[-1]["end"]
swell = np.interp(t, [0, end + 0.1, end + 0.7, dur - 0.95, dur - 0.06, dur], [0, 0, 8, 6, 2, 0])
y = x * (10 ** ((-DEPTH * depth + swell) / 20))[:, None]
drop = 10 * np.log10(np.mean(x.astype(np.float64) ** 2) / np.mean(y.astype(np.float64) ** 2))
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-", "-c:a", "pcm_s24le", str(EP / "audio" / "music_duck.wav")],
               input=y.astype(np.float32).tobytes(), check=True)
(EP / "audio" / "music_duck.json").write_text(json.dumps({"depth_db": DEPTH, "rms_drop_db": round(float(drop), 2), "spans": [[round(s0, 2), round(s1, 2)] for s0, s1 in spans]}))
print(f"audio/music_duck.wav: {len(spans)} ducked spans, RMS {drop:.2f} dB under the EQ'd bed")
