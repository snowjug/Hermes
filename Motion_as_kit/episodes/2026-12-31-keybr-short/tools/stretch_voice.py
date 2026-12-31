"""stretch_voice.py <backup-dir>: slow two rushed lines of the voice (round-2 sound critic S1 and S2) without a new TTS take.

Reads voiceover.raw.wav and lyrics.json from <backup-dir> (copies of the chain's output), stretches the segments below with
rubberband (the same filter tts_kokoro.py uses for a line's "speed"), cutting at the quietest point near each edge, writes
audio/voiceover.wav (then analysis/audio_vo.py masters it and writes data/audio.json) and remaps data/lyrics.json.
A new voice_chain run replaces both: run this again after it.
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

EP = Path(__file__).resolve().parent.parent
BK = Path(sys.argv[1])
SEGS = [(2.86, 4.16, 0.85), (14.09, 16.12, 0.86)]        # (from, to, tempo) on the chain's timeline: lines 2 and 7

x, sr = sf.read(BK / "voiceover.raw.wav", dtype="float32")


def quiet_near(t, radius=0.1, win=0.01):
    """the start of the quietest `win` seconds within t +- radius"""
    n = int(win * sr)
    lo, hi = int((t - radius) * sr), int((t + radius) * sr)
    return min(range(lo, hi, n // 2), key=lambda i: float(np.sqrt(np.mean(x[i:i + n] ** 2)))) / sr + win / 2


def stretch(a, tempo):
    p = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(sr), "-ac", "1", "-i", "-", "-af",
                        f"rubberband=tempo={tempo}:pitchq=quality", "-f", "f32le", "-"], input=a.tobytes(), capture_output=True, check=True)
    y = np.frombuffer(p.stdout, np.float32)
    want = round(len(a) / tempo)
    return np.pad(y[:want], (0, max(0, want - len(y))))


out, marks, pos, length = [], [], 0, 0
for s, e, tempo in SEGS:
    s, e = quiet_near(s), quiet_near(e)
    i0, i1 = round(s * sr), round(e * sr)
    out.append(x[pos:i0])
    length += i0 - pos
    seg = stretch(x[i0:i1], tempo)
    marks.append((s, e, length / sr, len(seg) / sr))
    out.append(seg)
    length += len(seg)
    pos = i1
    print(f"segment {s:.3f}-{e:.3f} -> {len(seg) / sr:.3f} s at tempo {tempo}")
out.append(x[pos:])
y = np.concatenate(out)
sf.write(EP / "audio" / "voiceover.wav", y, sr, subtype="PCM_16")
for stale in ("voiceover.raw.wav", "voiceover.master.json"):
    (EP / "audio" / stale).unlink(missing_ok=True)


def remap(t):
    shift = 0.0
    for s, e, ns, nl in marks:
        if t < s:
            break
        if t <= e:
            return round(ns + (t - s) * nl / (e - s), 3)
        shift = ns + nl - e
    return round(t + shift, 3)


L = json.loads((BK / "lyrics.json").read_text(encoding="utf-8"))
for line in L["lines"]:
    for item in [line] + line["words"]:
        item["start"], item["end"] = remap(item["start"]), remap(item["end"])
L["source"] += " + tools/stretch_voice.py (lines 2 and 7 slowed)"
(EP / "data" / "lyrics.json").write_text(json.dumps(L, indent=1), encoding="utf-8")
print(f"audio/voiceover.wav {len(y) / sr:.2f} s (was {len(x) / sr:.2f} s); data/lyrics.json remapped")
