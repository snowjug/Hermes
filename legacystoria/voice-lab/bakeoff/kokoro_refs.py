"""Temporary ZONOS3 test voices for the bake-off: clips synthesised with Kokoro (synthetic, Apache-2.0), never a person."""
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "kit"))
from tts import kokoro  # noqa: E402

TEXT = ["राजा! आज की पहेली बड़ी मज़ेदार है।", "सुनो, ध्यान से सुनो, क्योंकि जवाब आसान नहीं है।", "एक बार एक नगर में एक राजा रहता था।"]
out = ROOT / "voice-lab" / "bakeoff" / "refs-kokoro"
out.mkdir(parents=True, exist_ok=True)
for name, voice in (("betaal", "hm_psi"), ("vikram", "hm_omega")):
    parts = []
    for t in TEXT:
        x, sr = kokoro(t, voice=voice, speed=0.95)
        parts += [x, np.zeros(int(0.25 * sr), np.float32)]
    sf.write(out / f"{name}.wav", np.concatenate(parts), sr)
    print(name, out / f"{name}.wav")
