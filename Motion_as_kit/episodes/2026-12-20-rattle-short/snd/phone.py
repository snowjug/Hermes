"""The hero hits through a phone speaker (a 350 Hz high-pass), from a folder of stems: used to compare the round-1 stems (work/before/stems) with the current ones (out/stems).

    python snd/phone.py [--stems out/stems] [--events data/events.json]
"""
import argparse, json, sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from measure import SR, EP, decode  # noqa: E402
import report as RP  # noqa: E402

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--stems", default=str(EP / "out" / "stems"))
    ap.add_argument("--events", default=str(EP / "data" / "events.json"))
    a = ap.parse_args()
    st = Path(a.stems)
    vo = decode(st / "voice.wav", 1)[0]
    sm = decode(st / "sfx.wav", 2).mean(axis=0)
    n = min(len(vo), len(sm))
    ev = json.loads(Path(a.events).read_text(encoding="utf-8"))
    print(json.dumps(RP.hero_phone(sm[:n], vo[:n], ev), indent=1))
