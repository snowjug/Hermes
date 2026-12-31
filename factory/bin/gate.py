#!/usr/bin/env python3
"""gate.py <tool> [round]   e.g.  gate.py deskdive 1

Reads every review in ~/hermes-run/batch/<tool>/reviews/r<round>-*.md (the first ```json block of each is the machine-readable header:
role, piece, scores{dimension: 1-10}, defects[{id, sev, where, what, fix}], pass) and prints the ship-rule table per piece:
  SHIP only if every dimension of every role is >= 8 and no P1/P2 defect is open.
Defects listed as closed in ~/hermes-run/batch/<tool>/reviews/closed.json ({"<piece>-<role>-<id>": "why"}) do not count.
"""
import json, re, sys
from pathlib import Path

tool = sys.argv[1]
rnd = sys.argv[2] if len(sys.argv) > 2 else None
root = Path.home() / "hermes-run/batch" / tool / "reviews"
closed = {}
if (root / "closed.json").exists():
    closed = json.loads((root / "closed.json").read_text())

rows = {}
for f in sorted(root.glob("r*-*.md")):
    m = re.match(r"r(\d+)-(.+)\.md$", f.name)
    if not m or (rnd and m.group(1) != rnd):
        continue
    txt = f.read_text()
    j = re.search(r"```json\s*(\{.*?\})\s*```", txt, re.S)
    if not j:
        print(f"!! no JSON header in {f.name}")
        continue
    try:
        d = json.loads(j.group(1))
    except Exception as e:
        print(f"!! bad JSON in {f.name}: {e}")
        continue
    piece = re.sub(r"\s*\(.*", "", str(d.get("piece", "?"))).strip()  # a note in brackets is not another piece (M264)
    role = d.get("role", "?")
    rows.setdefault((m.group(1), piece), []).append((role, d, f.name))

for (r, piece), items in sorted(rows.items()):
    print(f"\n=== round {r}  {piece} ===")
    ship = True
    for role, d, fn in items:
        sc = d.get("scores", {})
        low = {k: v for k, v in sc.items() if isinstance(v, (int, float)) and v < 8}
        open_def = [x for x in d.get("defects", []) if x.get("sev") in ("P1", "P2")
                    and not {f"{p}-{role}-{x.get('id')}" for p in (piece, str(d.get("piece")))} & set(closed)]
        ok = not low and not open_def
        ship &= ok
        mean = sum(sc.values()) / len(sc) if sc else 0
        print(f"  {role:16s} mean {mean:4.1f}  min {min(sc.values()) if sc else 0:>2}  P1/P2 open {len(open_def):2d}  {'OK ' if ok else 'FIX'}  ({fn})")
        for k, v in sorted(low.items(), key=lambda kv: kv[1]):
            print(f"      < 8: {k} = {v}")
    print(f"  => {'SHIP-READY (all dimensions >= 8, no open P1/P2)' if ship else 'NOT READY'}")
