"""craft_preview.py SHOTS.json: run the Short checker's cut measure on vertical.py frames before rendering (picture only, no audio)."""
from __future__ import annotations

import json
import pathlib
import sys

from PIL import Image

import vertical

sys.path.append(str(pathlib.Path.home() / "hermes-run/bin"))
import short_craft  # noqa: E402


def main(argv=None):
    path = pathlib.Path((argv or sys.argv[1:])[0])
    v = vertical.Vertical(json.loads(path.read_text()), path.parent)
    size = (short_craft.W, short_craft.H)
    n = int(v.duration * short_craft.FPS)
    frames = [v.frame(k / short_craft.FPS).convert("L").resize(size, Image.BOX).tobytes() for k in range(n)]
    result = short_craft.analyse(frames, v.duration, [])
    need = short_craft.CUT_FRACTION * short_craft.W * short_craft.H
    for shot in v.shots[1:]:
        i = max(0, int(round(shot["t0"] * short_craft.FPS)) - short_craft.LAG)
        best = max(short_craft.changed(frames[k], frames[k + short_craft.LAG]) for k in range(i, min(i + short_craft.LAG + 2, n - short_craft.LAG)))
        print(f"cut at {shot['t0']:6.2f}s: {best / (short_craft.W * short_craft.H):5.1%} changed {'ok' if best >= need else 'WEAK'}")
    print(f"cuts counted: {result['cuts']}, longest gap {result['max_gap_s']}s {result['longest_gap']}, hook motion {result['hook_motion']}")


if __name__ == "__main__":
    main()
