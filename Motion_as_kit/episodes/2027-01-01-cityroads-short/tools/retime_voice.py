"""retime_voice.py: re-time the Short's voice from the cached takes, without a new TTS run (no model, no voice lock).

    ~/hermes-run/venv-media/bin/python tools/retime_voice.py      # then: EPISODE=... python analysis/audio_vo.py

The voice chain's unmastered voice and word timings are copied once to <run>/voice_src/. Each line is cut at the silence
around it, read TEMPO[i] times faster (rubberband, pitch kept: rushed lines slower, slow lines a little faster) and joined with
GAP[i] seconds of silence before it; the word timings move with it. Writes audio/voiceover.wav and data/lyrics.json and removes
the old master, so audio_vo.py masters the new take.
"""
import json
import pathlib
import shutil
import subprocess

import numpy as np
import soundfile as sf

EP = pathlib.Path(__file__).resolve().parent.parent
SRC = pathlib.Path.home() / "hermes-run/daily/runs/r20270101-0000-1/voice_src"
#         L0    L1    L2    L3    L4    L5    L6    L7    L8
TEMPO = [1.10, 0.86, 1.00, 0.96, 1.06, 0.96, 1.08, 1.10, 1.00]     # L2 and L8 as read: their payoffs must not rush
GAP = [0.08, 0.09, 0.09, 0.09, 0.09, 0.09, 0.09, 0.09, 0.50]     # silence before each line (the last one: before the result)
TOTAL = 25.4                                                     # a Short is 25 s or more; the rest goes to the end card
THR = 10 ** (-45 / 20)

SRC.mkdir(parents=True, exist_ok=True)
if not (SRC / "voiceover.raw.wav").exists():
    shutil.copyfile(EP / "audio" / "voiceover.raw.wav", SRC / "voiceover.raw.wav")
    shutil.copyfile(EP / "data" / "lyrics.json", SRC / "lyrics.json")
x, sr = sf.read(SRC / "voiceover.raw.wav", dtype="float32")
lyr = json.loads((SRC / "lyrics.json").read_text(encoding="utf-8"))
lines = lyr["lines"]


def loud(t):
    a = x[int(t * sr):int((t + 0.01) * sr)]
    return len(a) and float(np.sqrt(np.mean(a ** 2))) > THR


def bounds(i):
    """the line's sound: from just before its first word to the end of its last audible burst (a final "t" is a second burst
    after its closure, so take the LAST loud 10 ms before the next line, not the first quiet one)"""
    w0, w1 = lines[i]["words"][0]["start"], lines[i]["words"][-1]["end"]
    nxt = lines[i + 1]["words"][0]["start"] if i + 1 < len(lines) else len(x) / sr
    prev = lines[i - 1]["words"][-1]["end"] if i else 0.0
    start = max(prev + 0.02, w0 - 0.05)
    end, t = w1, w1
    while t + 0.01 <= nxt - 0.04:
        if loud(t):
            end = t + 0.01
        t += 0.01
    return start, min(end + 0.06, nxt - 0.02)


def stretch(a, tempo):
    if abs(tempo - 1.0) < 1e-3:
        return a
    p = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(sr), "-ac", "1", "-i", "-", "-af",
                        f"rubberband=tempo={tempo}:pitchq=quality", "-f", "f32le", "-"], input=a.tobytes(), capture_output=True, check=True)
    y = np.frombuffer(p.stdout, np.float32).copy()
    want = round(len(a) / tempo)
    return np.pad(y[:want], (0, max(0, want - len(y))))


def fade(a, ms_in=5, ms_out=15):
    i, o = int(sr * ms_in / 1000), int(sr * ms_out / 1000)
    a[:i] *= np.linspace(0, 1, i, dtype=np.float32)
    a[-o:] *= np.cos(np.linspace(0, np.pi / 2, o, dtype=np.float32))
    return a


out, length, marks = [], 0, []
for i in range(len(lines)):
    s, e = bounds(i)
    seg = fade(stretch(x[int(s * sr):int(e * sr)].copy(), TEMPO[i]))
    gap = np.zeros(int(GAP[i] * sr), np.float32)
    out += [gap, seg]
    marks.append((s, TEMPO[i], (length + len(gap)) / sr))
    length += len(gap) + len(seg)
tail = max(0.3, TOTAL - length / sr)
out.append(np.zeros(int(tail * sr), np.float32))
y = np.concatenate(out)

for i, line in enumerate(lines):
    s, tempo, new = marks[i]
    for item in [line] + line["words"]:
        item["start"] = round(new + (item["start"] - s) / tempo, 3)
        item["end"] = round(new + (item["end"] - s) / tempo, 3)
lyr["source"] = str(lyr.get("source", "")) + " + tools/retime_voice.py"

sf.write(EP / "audio" / "voiceover.wav", y, sr, subtype="PCM_16")
for stale in ("voiceover.raw.wav", "voiceover.master.json"):
    (EP / "audio" / stale).unlink(missing_ok=True)
(EP / "data" / "lyrics.json").write_text(json.dumps(lyr, indent=1), encoding="utf-8")

words = sum(len(l["words"]) for l in lines)
print(f"audio/voiceover.wav {len(y) / sr:.2f} s (was {len(x) / sr:.2f} s), {words} words, {words / (len(y) / sr):.2f} words a second")
for i, l in enumerate(lines):
    d = l["words"][-1]["end"] - l["words"][0]["start"]
    print(f"  L{i} {l['words'][0]['start']:6.2f}-{l['words'][-1]['end']:6.2f}  {len(l['words']) / d:.1f} w/s")
