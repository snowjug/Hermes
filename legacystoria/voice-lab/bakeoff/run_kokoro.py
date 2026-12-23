"""The old voice on the bake-off lines, with betaal-01's settings (Kokoro: Betaal hm_psi pitch 0.93 room 0.3,
Vikram hm_omega pitch 0.94 speed 0.98)."""
import json
import sys
from pathlib import Path

import soundfile as sf

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(ROOT / "kit"))
sys.path.insert(0, str(ROOT / "kit" / "stories"))
import story_voice  # noqa: E402
import tts  # noqa: E402

SETTINGS = {"betaal": {"voice": "hm_psi", "pitch": 0.93, "room": 0.3}, "vikram": {"voice": "hm_omega", "pitch": 0.94, "speed": 0.98}}

out = HERE / "out" / "kokoro-old"
out.mkdir(parents=True, exist_ok=True)
for line in json.loads((HERE / "lines.json").read_text(encoding="utf-8")):
    x, sr = story_voice.kokoro(line["text"], **SETTINGS[line["speaker"]])
    sf.write(out / f"{line['id']}.wav", tts.trim(x, sr), sr)
    print(line["id"], flush=True)
