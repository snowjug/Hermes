"""Story narration: the kit's voice.py with two extra settings for the old Kokoro voice ("engine": "kokoro"), so one
episode can have several characters. The ZONOS3 voice (default) picks characters in kit/performance.py instead.

    .venv/bin/python kit/stories/story_voice.py <ep> [--redo line,line]

"pitch" (0.8 to 1.2) makes a voice lower or higher at the same pace; "room" (0 to 1) adds a short echo, used for
Betaal. Set them in the episode's "voice" or per line ("voice": {...})."""
import sys
from fractions import Fraction
from pathlib import Path

import numpy as np
from scipy.signal import resample_poly

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import tts  # noqa: E402
from tts import room_echo  # noqa: E402

_base = tts.kokoro


def kokoro(text: str, voice="hf_beta", speed: float = 1.0, pronounce: dict | None = None, pitch: float = 1.0,
           room: float = 0.0, **kw):
    audio, sr = _base(text, voice=voice, speed=speed / pitch, pronounce=pronounce, **kw)
    if abs(pitch - 1.0) > 1e-3:  # stretch by 1/pitch: lower or higher pitch, the pace stays at `speed`
        f = Fraction(1.0 / pitch).limit_denominator(200)
        audio = resample_poly(audio, f.numerator, f.denominator).astype(np.float32)
    if room:
        audio = room_echo(audio, sr, room)
    return audio, sr


def install() -> None:
    tts.ENGINES["kokoro"] = kokoro


if __name__ == "__main__":
    install()
    import voice as kit_voice  # noqa: E402

    kit_voice.main()
