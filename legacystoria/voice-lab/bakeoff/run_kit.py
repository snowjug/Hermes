"""The bake-off lines through the production path (kit performance settings, designed voices).

    .venv/bin/python bakeoff/run_kit.py [--plain]     -> bakeoff/out/zonos-kit[-plain]/<line>.wav (first takes)"""
import json
import sys
import time
from pathlib import Path

import soundfile as sf

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(ROOT / "kit"))
import performance as P  # noqa: E402
from tts import synth, trim  # noqa: E402
from voice import settings_of  # noqa: E402

DELIVERY = {"hook": "teasing", "reveal": "suspense", "shock": "hushed", "father": "worried", "ask": "teasing",
            "threat": "menace", "vikram": "calm", "chuckle": "chuckle"}
plain = "--plain" in sys.argv
out = HERE / "out" / ("zonos-kit-plain" if plain else "zonos-kit")
out.mkdir(parents=True, exist_ok=True)
ep = {"series": "betaal"}
for line in json.loads((HERE / "lines.json").read_text(encoding="utf-8")):
    perf = P.resolve(ep, {"id": line["id"], "say": line["text"], "speaker": line["speaker"],
                          "delivery": DELIVERY[line["id"]]}, None)
    settings = settings_of(perf)
    if plain:
        settings["controls"] = {}
    t = time.time()
    x, sr = synth(line["text"], "zonos", seed=perf.seed, **settings)
    sf.write(out / f"{line['id']}.wav", trim(x, sr, floor_db=-42.0), sr)
    print(f"{out.name}/{line['id']} {time.time() - t:.0f}s", flush=True)
