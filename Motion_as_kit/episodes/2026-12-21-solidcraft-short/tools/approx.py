"""Placeholder data/lyrics.json + data/audio.json for the plate's development before the real voice exists (98 bpm grid, ~0.31 s per word).
The real files come from voice_chain.sh (tts_kokoro.py -> align_vo.py -> audio_vo.py) and overwrite these.

    EPISODE=2026-12-21-solidcraft-short ~/hermes-run/venv-media/bin/python episodes/2026-12-21-solidcraft-short/tools/approx.py
"""
import json
from pathlib import Path

EP = Path(__file__).resolve().parents[1]
spec = json.loads((EP / "script.json").read_text(encoding="utf-8"))
BPM, OFF = 98.0, 0.2
beat = 60.0 / BPM


def snap_up(t):
    k = max(0, -(-(t - OFF) // beat))
    return OFF + k * beat


t, lines = OFF, []
for li, l in enumerate(spec["lines"]):
    t = snap_up(t) if li else OFF
    ws = []
    for w in l["text"].split(" "):
        letters = sum(c.isalpha() for c in w) or 2
        d = 0.032 * letters + 0.11
        if any(c.isdigit() for c in w):
            d = 0.5
        ws.append({"w": w, "start": round(t, 3), "end": round(t + d, 3)})
        t += d + 0.012
        if w[-1] in ",:":
            t += 0.1
    lines.append({"text": l["text"], "start": ws[0]["start"], "end": ws[-1]["end"], "words": ws})
    t += 0.3
dur = round(lines[-1]["end"] + 1.4, 3)
n = int(dur * 100)
beats = [round(OFF + i * beat, 3) for i in range(int((dur - OFF) / beat) + 1)]
(EP / "data").mkdir(exist_ok=True)
(EP / "data" / "lyrics.json").write_text(json.dumps({"source": "approx", "lines": lines}, ensure_ascii=False), encoding="utf-8")
(EP / "data" / "audio.json").write_text(json.dumps({"duration": dur, "bpm": BPM, "beats": beats, "downbeats": beats[::4], "sections": [], "fps": 100,
    **{k: [0.0] * n for k in ("rms", "vocal", "low", "mid", "high", "drums", "bass", "other")}, "onsets": {"vocal": [], "kick": [], "snare": [], "hat": []}}), encoding="utf-8")
print(f"approx {dur}s; line starts: " + ", ".join(f"{l['start']:.1f}" for l in lines))
