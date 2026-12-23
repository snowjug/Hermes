"""The series voices. "zonos" (default, 23 Dec): ZONOS3-Mini (Apache-2.0, CPU via zonos3.cpp), designed voices per
character with delivery controls; kit/performance.py is the performance script, kit/voice.py checks every take.
"kokoro" (old, fallback): Kokoro-82M (Apache-2.0, models/kokoro), one flat voice.

LS_THREADS sets the CPU threads (default 4; on a busy machine more threads only spin and wait).
espeak's Hindi phonemes (Kokoro only) drop or add vowels in some words: check new names with `kit/listen.py --phonemes`
and add IPA fixes to HINDI_FIXES (or to the episode's "pronounce" map), then re-record with `voice.py <ep> --redo`."""
import os
import subprocess
import tempfile
from functools import lru_cache

import numpy as np
import soundfile as sf
from scipy.signal import butter, fftconvolve, sosfilt

from common import MODELS

THREADS = int(os.environ.get("LS_THREADS", "4"))


@lru_cache(maxsize=None)
def _kokoro():
    from kokoro_onnx import Kokoro
    import onnxruntime as ort

    so = ort.SessionOptions()
    so.intra_op_num_threads = THREADS
    sess = ort.InferenceSession(str(MODELS / "kokoro" / "kokoro-v1.0.onnx"), so, providers=["CPUExecutionProvider"])
    return Kokoro.from_session(sess, str(MODELS / "kokoro" / "voices-v1.0.bin"))


HINDI_FIXES = {  # espeak errors (schwa deletion, ख़) confirmed by ear-proxy (Whisper); Kokoro learned espeak's quirks, e.g. 'r.' for ड़
    "बुख़ार": "bʊkʰˈaːɾ",
    "वीरगति": "ʋˈiːɾɡətɪ",  # espeak: veer-ag-ti
    "लिपटकर": "lˈɪpəʈkəɾ",
    "लहराकर": "lˌəhɾˈaːkəɾ",
    "मरणोपरांत": "mˌʌɾʌɳˈoːpəɾˌaːnt",
    "सिंह": "sˈɪŋɡʰ",  # espeak's Sanskrit "sĩh" reads as "see" in names
    "जय हिंद": "ɟˈɛː hˈɪnd",  # espeak's "ɟʌj hĩd" was heard as "jaaye hind"; a phrase, so "विजय" is left alone
}


def hindi_phonemes(k, text: str, extra: dict | None = None) -> str:
    """espeak-ng phonemes, with per-word IPA replacements where espeak's choice comes out wrong."""
    tok = k.tokenizer
    ph = tok.phonemize(text, lang="hi")
    for word, ipa in {**HINDI_FIXES, **(extra or {})}.items():
        if word in text:
            heard = tok.phonemize(word, lang="hi")
            for variant in (heard, heard.replace("ˈ", "").replace("ˌ", "")):
                if variant in ph:
                    ph = ph.replace(variant, ipa)
                    break
    return ph


def kokoro(text: str, voice: str = "hf_beta", speed: float = 1.0, pronounce: dict | None = None, raw: bool = False,
           **_) -> tuple[np.ndarray, int]:
    k = _kokoro()
    if isinstance(voice, dict):  # a blend of style vectors
        style = sum(k.get_voice_style(name) * w for name, w in voice.items()) / sum(voice.values())
    else:
        style = voice
    if raw:
        audio, sr = k.create(text, voice=style, speed=speed, lang="hi")
    else:
        audio, sr = k.create(hindi_phonemes(k, text, pronounce), voice=style, speed=speed, lang="hi", is_phonemes=True)
    return np.asarray(audio, np.float32), sr


VOICE_DIR = MODELS / "voice"
ZONOS_CLI = VOICE_DIR / "zonos3.cpp-src" / "servers" / "ggml" / "build" / "zonos3-cli"
ZONOS_BACKBONE = VOICE_DIR / "zonos3" / "backbone-ptq.gguf"
REFS = VOICE_DIR / "refs"
CFG_SCALE = 1.5  # speaker guidance: clearly the most intelligible Hindi in the 23 Dec tests (greedy was worst)


def max_frames(text: str) -> int:
    """A generous cap (15 frames a second) so that a take that runs away ("हम्मूूूू...") is cut, not rendered."""
    return int(15 * (len(text) / 7 + 4))


def zonos(text: str, speaker: str = "veer", controls: dict | None = None, seed: int = 1, spans: list | None = None,
          room: float = 0.0, ref: str | None = None, **_) -> tuple[np.ndarray, int]:
    """ZONOS3-Mini (Zyphra, Apache-2.0) through zonos3.cpp: a designed voice (speaker embedding), with emotion,
    pace and whisper controls. `ref` names the embedding (default: the speaker)."""
    emb = REFS / f"{ref or speaker}.npy"
    for p in (ZONOS_CLI, ZONOS_BACKBONE, emb):
        if not p.exists():
            raise SystemExit(f"missing {p}: run kit/voice_setup.py (or use the old voice: \"engine\": \"kokoro\")")
    with tempfile.TemporaryDirectory() as d:
        out = f"{d}/take.wav"
        cmd = [str(ZONOS_CLI), str(ZONOS_BACKBONE), "--tts", text, out, "--speaker-embedding", str(emb),
               "--seed", str(seed), "--max", str(max_frames(text)), "--cfg-scale", str(CFG_SCALE)]
        for k, v in (controls or {}).items():
            cmd += ["--control", f"{k}={v}"]
        for a, b, c in spans or []:
            cmd += ["--control-span", f"{a}:{b}:" + ",".join(f"{k}={v}" for k, v in c.items())]
        env = {**os.environ, "OMP_WAIT_POLICY": "PASSIVE", "GOMP_SPINCOUNT": "0", "ZAC_THREADS": str(THREADS)}
        r = subprocess.run(cmd, capture_output=True, text=True, env=env, timeout=1800)
        if r.returncode:
            raise RuntimeError(f"zonos3 failed on {text!r}: {r.stderr[-800:]}")
        audio, sr = sf.read(out, dtype="float32")
    if room:
        audio = room_echo(audio, sr, room)
    return audio, sr


def room_echo(x: np.ndarray, sr: int, amount: float) -> np.ndarray:
    """A dark, short decaying room plus one slap echo, mixed under the dry voice."""
    t = np.arange(int(0.7 * sr)) / sr
    ir = np.random.default_rng(5).uniform(-1, 1, len(t)) * np.exp(-t / 0.16)
    ir[: int(0.015 * sr)] = 0
    ir = sosfilt(butter(2, [250 / (sr / 2), 3500 / (sr / 2)], "bandpass", output="sos"), ir)
    ir /= np.sqrt(np.sum(ir ** 2)) + 1e-12
    wet = fftconvolve(x, ir)[: len(x) + int(0.25 * sr)]
    dry = np.pad(x, (0, len(wet) - len(x)))
    d = int(0.11 * sr)
    slap = np.concatenate([np.zeros(d), dry[:-d]])
    y = dry + amount * (0.35 * wet * np.max(np.abs(dry)) / (np.max(np.abs(wet)) + 1e-9) + 0.25 * slap)
    return (y * np.max(np.abs(x)) / (np.max(np.abs(y)) + 1e-9)).astype(np.float32)


ENGINES = {"zonos": zonos, "kokoro": kokoro}


def synth(text: str, engine: str, **settings) -> tuple[np.ndarray, int]:
    return ENGINES[engine](text, **settings)


def trim(x: np.ndarray, sr: int, floor_db: float = -45.0, pad: float = 0.03) -> np.ndarray:
    """Cut leading and trailing silence, keep `pad` seconds around the speech."""
    hop = int(sr * 0.01)
    rms = np.array([np.sqrt(np.mean(x[i:i + hop] ** 2) + 1e-12) for i in range(0, len(x), hop)])
    loud = np.where(20 * np.log10(rms / (np.max(rms) + 1e-12)) > floor_db)[0]
    if len(loud) == 0:
        return x
    a = max(0, loud[0] * hop - int(pad * sr))
    b = min(len(x), (loud[-1] + 1) * hop + int(pad * sr))
    out = x[a:b].copy()
    n = int(sr * 0.008)
    out[:n] *= np.linspace(0, 1, n)
    out[-n:] *= np.linspace(1, 0, n)
    return out
