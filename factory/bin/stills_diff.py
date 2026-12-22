#!/usr/bin/env python3
"""stills_diff.py A.png B.png [--min PCT] [--delta N] [--region x0,y0,x1,y1]: how much of the picture changed between two stills (MISTAKES M29, RUNBOOK section 7).

For every "the light moves / a glow sweeps / a key flashes" gesture of a plate: render two stills across the gesture (`bin/stills.sh <episode> <t1>,<t2>`, full PNGs in logs/stills_keep/<episode>/) and
run this on them BEFORE the first full render. A gesture that changes less than --min percent (default 2) of the pixels is invisible on a phone: the SolidCraft hook's "key sweep" (a light direction
change over a rough material) changed 0 % and cost three re-renders to find out.

A pixel counts as changed when its grey level moved by more than --delta (default 10 of 255, the same as bin/short_craft.py). --region limits the measure to a box of the picture (pixels, x0,y0,x1,y1:
where the gesture happens); the share is then of that box. Prints one JSON line {"changed_pct", "delta", "min_pct", "region", "ok"}; exit 0 when changed_pct >= --min, 1 when below, 2 when an image
cannot be read or the two differ in size."""
import argparse
import json
import sys

try:
    import numpy as np
    from PIL import Image
except ImportError:  # pragma: no cover - the system python and venv-media both have them
    sys.exit("stills_diff.py needs numpy and Pillow")


def grey(path, region=None):
    im = Image.open(path).convert("L")
    if region:
        im = im.crop(region)
    return np.asarray(im, dtype=np.int16)


def changed_pct(a, b, delta=10):
    if a.shape != b.shape:
        raise ValueError(f"the stills differ in size ({a.shape[::-1]} against {b.shape[::-1]})")
    return 100.0 * float((np.abs(a - b) > delta).mean())


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("a")
    ap.add_argument("b")
    ap.add_argument("--min", type=float, default=2.0, dest="min_pct", help="the share of changed pixels (percent) the gesture must reach (default 2)")
    ap.add_argument("--delta", type=int, default=10, help="grey-level change that counts as a changed pixel (default 10)")
    ap.add_argument("--region", help="x0,y0,x1,y1 in pixels: measure only this box")
    args = ap.parse_args(argv)
    try:
        region = tuple(int(v) for v in args.region.split(",")) if args.region else None
        if region is not None and len(region) != 4:
            raise ValueError("--region wants x0,y0,x1,y1")
        pct = changed_pct(grey(args.a, region), grey(args.b, region), args.delta)
    except (OSError, ValueError) as exc:
        print(json.dumps({"error": str(exc)}))
        return 2
    ok = pct >= args.min_pct
    print(json.dumps({"changed_pct": round(pct, 2), "delta": args.delta, "min_pct": args.min_pct, "region": list(region) if region else None, "ok": ok}))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
