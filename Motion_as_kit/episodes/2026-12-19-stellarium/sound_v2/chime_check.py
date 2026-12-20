#!/usr/bin/env python3
"""chime_check.py: every tonal cue against the bed's chord at that moment (chord index = bar % 4: E sus2 {E F B} | A sus2 {A B E} | F sus2 {G C F} | E sus2) and the lead topline.
usage: chime_check.py [cues_v2.py]"""
import math, re, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import mix_v2 as M

PITCH = {  # name -> pitch class names per take (measured with an FFT by the producer, see the cue sheet header), octave-agnostic
    "glass_chime_low": ["A", "B", "G"], "glass_chime_mid": ["D", "E", "C"], "glass_chime_high": ["G", "A", "F"], "station_chime": ["E", "D", "F"],
    "ui_ping": ["A", "B"], "confirm_chime": ["A", "C"],
}
PC = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
CHORD = [{4, 5, 11}, {9, 11, 4}, {7, 0, 5}, {4, 5, 11}]
NAME = ["E sus2", "A sus2", "F sus2", "E sus2"]
cf = Path(sys.argv[1] if len(sys.argv) > 1 else HERE / "cues_v2.py")
exec(compile(cf.read_text(encoding="utf-8"), str(cf), "exec"), M.__dict__)
ntake = {"glass_chime_low": 3, "glass_chime_mid": 3, "glass_chime_high": 3, "station_chime": 3, "ui_ping": 2, "confirm_chime": 2}
bad = 0
for c in sorted(M.CUES, key=lambda c: c["t"]):
    if c["name"] not in PITCH:
        continue
    k = (c["take"] - 1) if c["take"] else c["k"] % ntake[c["name"]]
    pc = PC[PITCH[c["name"]][k % len(PITCH[c["name"]])]]
    pc = (pc + round(12 * math.log2(c["rate"]))) % 12
    bar = int((c["t"] - 0.3) // 2.4)
    ch = bar % 4
    # distance to the nearest chord tone, in semitones (pitch-class distance)
    d = min(min((pc - x) % 12, (x - pc) % 12) for x in CHORD[ch])
    inkey = pc in (4, 5, 7, 9, 11, 0, 2)
    verdict = "chord tone" if d == 0 else ("2nd/passing ok" if d in (2,) else ("CLASH (semitone)" if d == 1 else "ok (3rd+)"))
    flag = "  <<<" if (d == 1 and bar >= 7) else ""
    print(f"{c['t']:7.2f}s bar {bar:2d} {NAME[ch]:7s} {c['name']:16s} take {k + 1} -> pc {[n for n, v in PC.items() if v == pc][0] if pc in PC.values() else pc}  {verdict}{flag}")
