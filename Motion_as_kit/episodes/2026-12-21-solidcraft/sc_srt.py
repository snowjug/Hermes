"""publish/captions.en.srt for the SolidCraft video: the caption plan of script.json (lines[].plan = words per on-screen chunk) cut into cues, so the
subtitle file breaks where the burned-in captions do. Chunks are merged into one cue while the text stays within 42 characters and 3.2 s and the
sentence has not ended. Times come from data/lyrics.json (the aligned voice).

    python episodes/2026-12-21-solidcraft/sc_srt.py
"""
import json
from pathlib import Path

EP = Path(__file__).resolve().parent
MAX_CHARS, MAX_S = 42, 3.2
lines = json.loads((EP / "data" / "lyrics.json").read_text(encoding="utf-8"))["lines"]
plans = [ln["plan"] for ln in json.loads((EP / "script.json").read_text(encoding="utf-8"))["lines"]]


def stamp(t: float) -> str:
    ms = int(round(t * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


cues = []
for li, line in enumerate(lines):
    words, plan = line["words"], plans[li]
    assert sum(plan) == len(words), f"line {li}: plan {sum(plan)} words, voice {len(words)}"
    chunks, i = [], 0
    for n in plan:
        chunks.append(words[i:i + n])
        i += n

    def ok(a, b):
        """chunks a..b-1 may share a cue: short enough, and no sentence ends before the last chunk"""
        ws = [w for ch in chunks[a:b] for w in ch]
        inner = any(chunks[k][-1]["w"][-1] in ".?!" for k in range(a, b - 1))
        return b - a == 1 or (not inner and len(" ".join(w["w"] for w in ws)) <= MAX_CHARS and ws[-1]["end"] - ws[0]["start"] <= MAX_S)

    # fewest cues first, then cues that end on punctuation, then the most even lengths (no orphan such as 'Pi case.' next to a full cue)
    best = {0: ((0, 0, 0), [])}
    for b in range(1, len(chunks) + 1):
        cand = []
        for a in range(b):
            if a in best and ok(a, b):
                n = len(" ".join(w["w"] for ch in chunks[a:b] for w in ch))
                bad = 0 if chunks[b - 1][-1]["w"][-1] in ",:;.?!" else 1
                (g, bd, sq), path = best[a]
                cand.append(((g + 1, bd + bad, sq + n * n), path + [(a, b)]))
        best[b] = min(cand, key=lambda c: c[0])
    for a, b in best[len(chunks)][1]:
        cues.append([w for ch in chunks[a:b] for w in ch])

out = []
for i, ws in enumerate(cues):
    start, end = ws[0]["start"], ws[-1]["end"] + 0.25
    if i + 1 < len(cues):
        end = min(end, cues[i + 1][0]["start"] - 0.02)
    out.append(f"{i + 1}\n{stamp(start)} --> {stamp(end)}\n{' '.join(w['w'] for w in ws)}\n")
dst = EP / "publish" / "captions.en.srt"
dst.write_text("\n".join(out), encoding="utf-8")
print(f"{dst}: {len(out)} cues")
