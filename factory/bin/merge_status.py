#!/usr/bin/env python3
"""merge_status.py: prints one table of every piece (per-pair batch/<tool>/status.json written by the builders) and merges them into batch/status.json["pairs"].
Builders keep batch/<tool>/status.json = {"video": {...piece...}, "short": {...piece...}, ...}; pieces carry stage, duration_s, final_mp4, gates{}, risks, url, schedule_ist, job_id ...
Run with --write to update batch/status.json (the producer's global file)."""
import json, sys, time
from pathlib import Path

B = Path.home() / "hermes-run/batch"
glob = json.loads((B / "status.json").read_text())
rows = []
for tool in ("deskdive", "argus", "liquidglass", "cloudlab"):
    f = B / tool / "status.json"
    d = json.loads(f.read_text()) if f.exists() else {}
    pair = glob["pairs"].setdefault(tool, {})
    for kind in ("video", "short"):
        piece = d.get(kind)
        if piece:
            pair.setdefault(kind, {}).update(piece)
        p = pair.get(kind, {})
        rows.append((tool, kind, p.get("stage", "?"), p.get("duration_s"), p.get("samples"), str(p.get("final_mp4") or "")[-40:], p.get("url") or "", p.get("schedule_ist") or "", ",".join(f"{k}:{v}" for k, v in (p.get("gates") or {}).items())[:60]))
print(f"{'tool':12s} {'kind':6s} {'stage':32s} {'dur':>6s} {'smp':>3s} final_mp4 / url / schedule / gates")
for r in rows:
    print(f"{r[0]:12s} {r[1]:6s} {str(r[2])[:32]:32s} {str(r[3] or ''):>6s} {str(r[4] or ''):>3s} {r[5]} {r[6]} {r[7]} {r[8]}")
if "--write" in sys.argv:
    glob["updated"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    (B / "status.json").write_text(json.dumps(glob, indent=1))
    print("written batch/status.json")
