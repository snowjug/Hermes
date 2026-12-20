"""Post-fix for data/lyrics.json after voice_chain.sh: the CTC aligner sometimes parks a very short sentence-initial word ("By", "At", "The", "Why") in the pause before it.
Clamp such a word to its sentence's voiced onset from work/vo/manifest.json; then re-run analysis/audio_vo.py.
    python3 episodes/<ep>/fix_align.py     (model: episodes/2026-12-19-meshtastic/fix_align.py)
"""
import json, re
from pathlib import Path

EP = Path(__file__).resolve().parent
manifest = json.loads((EP / "work/vo/manifest.json").read_text(encoding="utf-8"))
doc = json.loads((EP / "data/lyrics.json").read_text(encoding="utf-8"))
by = {}
for e in manifest:
    by.setdefault(e["line"], []).append(e)
fixed = []
for li, line in enumerate(doc["lines"]):
    ws = line["words"]
    init = [0] + [i + 1 for i, w in enumerate(ws[:-1]) if re.search(r"[.!?][\"']?$", w["w"])]
    ms = by.get(li + 1, [])
    if len(init) != len(ms):
        continue
    for j, i in enumerate(init):
        w, o = ws[i], ms[j]["onset"]
        if w["start"] < o - 0.08:
            nxt = ws[i + 1]["start"] if i + 1 < len(ws) else w["end"]
            fixed.append((li, w["w"], w["start"], round(o - 0.02, 3)))
            w["start"] = round(o - 0.02, 3)
            w["end"] = round(max(w["start"] + 0.06, min(nxt, w["start"] + 0.2)), 3)
            if i == 0:
                line["start"] = w["start"]
doc["source"] = doc.get("source", "") + " + fix_align.py"
(EP / "data/lyrics.json").write_text(json.dumps(doc, indent=1, ensure_ascii=False), encoding="utf-8")
print("fixed:", fixed or "nothing")
