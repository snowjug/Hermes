"""The voiceover, made locally with Kokoro-82M (hexgrad, Apache-2.0) through kokoro-onnx on the CPU.

Same contract as tts_chatterbox.py: reads script.json (`lines[].say[]`) and the `voice` block of episode.json, makes
one take per sentence, trims each take's silence and checks it with faster-whisper (a take whose words don't match the
sentence is made again at a slightly different speed), caches takes in work/vo_kokoro by text and settings, and joins
them with a lead-in, sentence and line pauses and a tail into audio/voiceover.wav and audio/voiceover.mp3.

episode.json "voice": {"engine": "kokoro", "voice": "am_michael", "speed": 1.08, "lead": 0.2, "sentence_gap": 0.26,
"line_gap": 0.3, "tail": 2.0, "tempo": 1.0}. "voice" may also be {"am_michael": 0.7, "am_fenrir": 0.3} to blend two voices.
Models: analysis/models/kokoro-v1.0.onnx and voices-v1.0.bin (or the folder in $KOKORO_DIR), from
github.com/thewh1teagle/kokoro-onnx (release model-files-v1.0).

"engine": "chatterbox" reads with Chatterbox's default voice (Resemble AI, MIT), the house voice of new Tool Man episodes
since 25 Dec (owner; the October openGym and text-to-cad videos): "exaggeration" 0.65, "cfg" 0.4, "temperature" 0.8 are
the defaults, one voice only. It runs in its own env through chatterbox_worker.py, slow on the CPU: about 30 times real
time on a busy VM, so about an hour for a video and its Short; start the voice step early.

"engine": "ming" reads with Ming-3.0-tts 0.5B instead (inclusionAI, MIT; rated well above Kokoro by blind listeners):
"voice" is US_Emma, UK_George or UK_Charlotte, "speed" stretches the read, a take whisper mishears is made again with
another seed. It runs in its own env through ming_worker.py and is slower: about 10 to 15 minutes for a video and Short.

More "voice" keys, all optional (analysis/VOICE.md has the details):
  "blend": {"af_heart": 0.6, "am_adam": 0.4}   a blend of voice style vectors (weights are normalised); wins over "voice"
  "lang": "en-gb"                               phonemiser language; default en-gb for the b* voices, en-us otherwise
  "snap": {"mode": "beat", "min_gap": 0.25, "max_gap": 1.0, "fallback": "none"}
                                                every line's first word lands on the music grid ("music": {"bpm": 100,
                                                "downbeat_offset": 0.25}); mode beat | halfbar | bar; fallback "finer" tries
                                                smaller grid steps before a gap longer than max_gap is accepted
  "threads": 4                                  onnxruntime and whisper threads (default 4, or $KOKORO_THREADS)
script.json lines may carry "speed" (this line's read speed) and "pause_after" (seconds of silence before the next line);
script.json "fix": {"heard": "script"} adds whisper mishearings to the match check.

    <py3.12 venv with kokoro-onnx faster-whisper soundfile numpy>/python analysis/tts_kokoro.py [--only 3,7] [--tries 3] [--no-check] [--list [--measure]]
"""
import argparse, difflib, hashlib, json, math, os, re, subprocess, sys, time
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import medfilt, resample_poly

sys.path.insert(0, str(Path(__file__).resolve().parent))

ROOT = Path(__file__).resolve().parent.parent
MODELS = Path(os.environ.get("KOKORO_DIR", ROOT / "analysis" / "models"))
SCORES = ROOT / "analysis" / "voices_scores.json"  # measured by voices_catalog.py; --list reads it
WPS = 2.9  # expected words per second at speed 1.0, for the length check
SR = 24000  # Kokoro's sample rate
MING_VOICES = ("US_Emma", "UK_George", "UK_Charlotte")
SLICE_EXIT = 75  # EX_TEMPFAIL: a slice of takes is made and cached; run again to go on (see VOICE_SLICE_S in main)


def episode():
    """(folder, episode.json) of the episode being made. Loaded on demand: importing this file for its helpers picks no episode."""
    from ep import EP, CONFIG
    return EP, CONFIG


# ---------------------------------------------------------------- text


def words(s: str) -> list[str]:
    s = s.lower().replace("’", "'")
    return [w for w in re.sub(r"[^a-z0-9' ]", " ", s).split() if w]


# whisper's usual spellings of the names and numbers in these scripts, folded to what the script says
FIX = (("p.o.v.", "pov"), ("p o v", "pov"), ("41%", "forty one percent"), ("41 percent", "forty one percent"), ("237", "two hundred thirty seven"),
       ("7,500", "seven thousand five hundred"), ("7500", "seven thousand five hundred"), ("sod", "zod"), ("zad", "zod"), ("zodd", "zod"),
       ("git hub", "github"), ("a.i.", "ai"), ("3.4", "three point four"), ("5%", "five percent"), ("1.71", "one point seven one"),
       ("clawed", "claude"), ("clod", "claude"), ("cloud", "claude"), ("codecs", "codex"), ("groq", "grok"), ("grock", "grok"),
       ("olama", "ollama"), ("alama", "ollama"))

_ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
_TENS = "zero ten twenty thirty forty fifty sixty seventy eighty ninety".split()
_ORD = {"one": "first", "two": "second", "three": "third", "five": "fifth", "eight": "eighth", "nine": "ninth", "twelve": "twelfth"}
_NUM = re.compile(r"(?<![\w.])(\$)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(st|nd|rd|th)?(%)?")


def int_words(n: int) -> str:
    """1299 -> 'one thousand two hundred ninety nine'."""
    if n < 20:
        return _ONES[n]
    if n < 100:
        return _TENS[n // 10] + (" " + _ONES[n % 10] if n % 10 else "")
    if n < 1000:
        return _ONES[n // 100] + " hundred" + (" " + int_words(n % 100) if n % 100 else "")
    for size, name in ((10**12, "trillion"), (10**9, "billion"), (10**6, "million"), (10**3, "thousand")):
        if n >= size:
            return int_words(n // size) + " " + name + (" " + int_words(n % size) if n % size else "")
    return str(n)


def _say_number(m: re.Match) -> str:
    dollar, whole, frac, ordinal, pct = m.groups()
    out = int_words(int(whole.replace(",", "")))
    if frac:
        out += " point " + " ".join(_ONES[int(d)] for d in frac)
    if ordinal:
        head, _, last = out.rpartition(" ")
        out = (head + " " if head else "") + _ORD.get(last, last[:-1] + "ieth" if last.endswith("y") else last + "th")
    return f" {out}{' percent' if pct else ''}{' dollars' if dollar else ''} "


def spell_numbers(s: str) -> str:
    """'41%' -> 'forty one percent', '7,500' -> 'seven thousand five hundred', '3.4' -> 'three point four'."""
    return _NUM.sub(_say_number, s)


def _respell(s: str, a: str, b: str) -> str:
    """Spelling a -> b. One that starts or ends with a digit matches a whole number only: '7,500' is not inside '75,000' (M182), '5%' not inside '45%'.
    One of 1-2 letters matches a whole word only ('gb' in '32gb' too): "r" -> "arr" rewrote every r (M308)."""
    if len(a) < 3 and a.isalpha():
        return re.sub(f"(?<![a-z]){re.escape(a)}(?![a-z])", lambda _: b, s)
    if not (a[:1].isdigit() or a[-1:].isdigit()):
        return s.replace(a, b)
    before = r"(?<![\d.,])" if a[:1].isdigit() else ""
    after = r"(?!\d|[.,]\d)" if a[-1:].isdigit() else ""
    return re.sub(before + re.escape(a) + after, lambda _: b, s)


def norm_text(s: str, extra: tuple = ()) -> str:
    """The spoken form of s in lower case, without punctuation: whisper's spellings folded to the script's (`extra`, then FIX)
    and digits spelled out, so '41%' and 'forty-one percent' compare equal."""
    s = s.lower().replace("’", "'")
    for a, b in (*extra, *FIX):
        s = _respell(s, a, b)
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9' ]", " ", spell_numbers(s))).strip()


def letters(s: str, extra: tuple = ()) -> str:
    return re.sub(r"[^a-z0-9]", "", norm_text(s, extra))


def similarity(a: str, b: str, extra: tuple = ()) -> float:
    """Letters-only similarity (0..1) of two texts."""
    return difflib.SequenceMatcher(a=letters(a, extra), b=letters(b, extra), autojunk=False).ratio()


def dropped_words(text: str, heard: str, extra: tuple = ()) -> list[str]:
    """Script words that whisper did not hear at all: a lost 'it' still scores 0.95 on a long sentence (M192). A misheard spelling is not a drop;
    'and' is ignored (numbers are said with or without it)."""
    a, b = ([w for w in norm_text(t, extra).split() if w != "and"] for t in (text, heard))
    out = []
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(a=a, b=b, autojunk=False).get_opcodes():
        if tag != "equal" and len("".join(a[i1:i2])) - len("".join(b[j1:j2])) >= 2:
            out.append(" ".join(a[i1:i2]))
    return out


MEANING = frozenset("he she it they him her them his their not no never".split())
PACE_MAX_WPS = 4.5  # a line read faster than this is hard to follow (M319)
SHORT_PACE_WPS = 3.2  # storylab TS2: a Short runs at 3.2-3.5 words a second (M331)


def swapped_words(text: str, heard: str, extra: tuple = ()) -> list[str]:
    """Pronouns and negations that whisper heard as something else: "crop it out" for "crop him out" still matches 0.93 (M301)."""
    def plain(s):  # contractions apart, so "it's" / "it is" and "isn't" / "is not" compare equal
        s = norm_text(s, extra).replace("can't", "can not").replace("won't", "will not").replace("cannot", "can not")
        return re.sub(r"'(s|re|ll|ve|d|m)\b", r" \1", re.sub(r"n't\b", " not", s)).split()
    a, b = plain(text), plain(heard)
    return [w for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(a=a, b=b, autojunk=False).get_opcodes() if tag == "replace"
            for w in a[i1:i2] if w in MEANING and w not in b[j1:j2]]


def added_words(text: str, heard: str, extra: tuple = ()) -> list[str]:
    """Words whisper heard that the script does not say: Chatterbox put a separate 'Ooh' before a line and the take still matched 0.96 (M224).
    Only pure insertions count (a misheard word replaces one, it is not added); 'and' and articles are ignored."""
    skip = ("and", "a", "an", "the")
    a, b = ([w for w in norm_text(t, extra).split() if w not in skip] for t in (text, heard))
    return [" ".join(b[j1:j2]) for tag, _, _, j1, j2 in difflib.SequenceMatcher(a=a, b=b, autojunk=False).get_opcodes()
            if tag == "insert" and len("".join(b[j1:j2])) >= 2]


def trim(a: np.ndarray, sr: int) -> np.ndarray:
    hop = sr // 100
    n = len(a) // hop
    db = 20 * np.log10(np.sqrt((a[: n * hop].reshape(n, hop) ** 2).mean(1)) + 1e-9)
    on = np.where(db > max(db.max() - 40, -60))[0]
    if not len(on):
        return a
    # a dataset voice reference brings faint room tone after the last word (heard as a long pause): end shortly after the last clearly
    # voiced frame, with room for a soft final consonant
    last = np.where(db > max(db.max() - 30, -50))[0]
    end = (last[-1] + 1) * hop + int(0.12 * sr) if len(last) else len(a)
    i0 = max(0, on[0] * hop - int(0.03 * sr))
    i1 = min(len(a), (on[-1] + 1) * hop + int(0.08 * sr), end)
    out = a[i0:i1].copy()
    f = int(0.012 * sr)
    out[:f] *= np.linspace(0, 1, f)
    out[-f:] *= np.linspace(1, 0, f)
    return out


# ---------------------------------------------------------------- measuring speech


def db10(y: np.ndarray, sr: int) -> np.ndarray:
    """Level (dB) of every 10 ms frame, as align_vo.py computes it."""
    hop = sr // 100
    n = len(y) // hop
    return 20 * np.log10(np.sqrt((y[: n * hop].reshape(n, hop) ** 2).mean(1) + 1e-12) + 1e-9)


def ref_level(y: np.ndarray, sr: int) -> float:
    """align_vo.py's loudness reference: the 99th percentile of the 10 ms frame levels."""
    d = db10(y, sr)
    return float(np.percentile(d, 99)) if len(d) else -60.0


def speech_span(y: np.ndarray, sr: int, ref_db: float, rel: float = 34.0, win: float = 0.003):
    """(onset, offset) in seconds: the first and last moment the 3 ms power is within `rel` dB of ref_db, the threshold align_vo.py
    uses to call a 10 ms frame voiced, so the onset is the first word's start as the plates will see it. None if nothing is that loud."""
    w = max(2, int(round(win * sr)))
    if len(y) < w:
        return None
    c = np.concatenate([[0.0], np.cumsum(y.astype(np.float64) ** 2)])
    hit = np.flatnonzero((c[w:] - c[:-w]) / w > 10 ** ((ref_db - rel) / 10))
    return (hit[0] / sr, (hit[-1] + w) / sr) if len(hit) else None


def f0_track(y: np.ndarray, sr: int, fmin: float = 65.0, fmax: float = 420.0, thresh: float = 0.15, hop_s: float = 0.010) -> np.ndarray:
    """YIN pitch track (de Cheveigne and Kawahara, 2002): f0 in Hz for every 10 ms hop, NaN where unvoiced or silent."""
    fs, W = 16000, 512
    x = resample_poly(y, fs, sr).astype(np.float64) if sr != fs else y.astype(np.float64)
    tmin, tmax, hop = int(fs / fmax), int(fs / fmin), int(hop_s * fs)
    n = (len(x) - (W + tmax + 1)) // hop + 1
    if n < 1:
        return np.zeros(0)
    fr = x[np.arange(n)[:, None] * hop + np.arange(W + tmax + 1)[None, :]]
    nfft = 2048
    corr = np.fft.irfft(np.conj(np.fft.rfft(fr[:, :W], nfft)) * np.fft.rfft(fr, nfft), nfft)[:, : tmax + 1]
    cs = np.concatenate([np.zeros((n, 1)), np.cumsum(fr ** 2, axis=1)], axis=1)
    tau = np.arange(tmax + 1)
    e_a = cs[:, W]
    d = e_a[:, None] + (cs[:, W + tau] - cs[:, tau]) - 2 * corr  # difference function
    d[:, 0] = 0.0
    cm = np.ones_like(d)  # cumulative mean normalised difference
    cm[:, 1:] = d[:, 1:] * tau[1:] / np.maximum(np.cumsum(d[:, 1:], axis=1), 1e-12)
    rms = np.sqrt(e_a / W)
    gate = rms.max() * 10 ** (-35 / 20)
    f0 = np.full(n, np.nan)
    for i in range(n):
        if rms[i] < gate:
            continue
        c = cm[i]
        below = np.flatnonzero(c[tmin:tmax] < thresh)
        if not len(below):
            continue
        t = tmin + int(below[0])
        while t + 1 < tmax and c[t + 1] < c[t]:
            t += 1
        den = c[t - 1] - 2 * c[t] + c[t + 1]
        f0[i] = fs / (t + (0.5 * (c[t - 1] - c[t + 1]) / den if den > 1e-9 else 0.0))
    return f0


def f0_stats(f0: np.ndarray) -> dict:
    """Median pitch (Hz), spread (std in semitones) and 10th/90th percentile of a pitch track; one-frame glitches and octave jumps dropped."""
    v = f0[~np.isnan(f0)]
    if len(v) < 10:
        return {"f0_med": None, "f0_sd": None, "f0_p10": None, "f0_p90": None, "voiced": int(len(v))}
    st = 12 * np.log2(v / np.median(v))
    v = v[np.abs(st - medfilt(st, 9)) < 4]
    st = 12 * np.log2(v / np.median(v))
    return {"f0_med": round(float(np.median(v)), 1), "f0_sd": round(float(np.std(st)), 2), "f0_p10": round(float(np.percentile(v, 10)), 1),
            "f0_p90": round(float(np.percentile(v, 90)), 1), "voiced": int(len(v))}


# ---------------------------------------------------------------- the voices

ACCENT = {"a": "American English", "b": "British English", "e": "Spanish", "f": "French", "h": "Hindi", "i": "Italian", "j": "Japanese",
          "p": "Portuguese (BR)", "z": "Mandarin"}
# hexgrad's own estimate of each voice's training data (VOICES.md of Kokoro-82M): quality and amount, a prior and not a measurement
GRADE = {"af_heart": "A", "af_alloy": "C", "af_aoede": "C+", "af_bella": "A-", "af_jessica": "D", "af_kore": "C+", "af_nicole": "B-", "af_nova": "C",
         "af_river": "D", "af_sarah": "C+", "af_sky": "C-", "am_adam": "F+", "am_echo": "D", "am_eric": "D", "am_fenrir": "C+", "am_liam": "D",
         "am_michael": "C+", "am_onyx": "D", "am_puck": "C+", "am_santa": "D-", "bf_alice": "D", "bf_emma": "B-", "bf_isabella": "C",
         "bf_lily": "D", "bm_daniel": "D", "bm_fable": "C", "bm_george": "C", "bm_lewis": "D+", "ff_siwis": "B-", "hf_alpha": "C", "hf_beta": "C",
         "hm_omega": "C", "hm_psi": "C", "if_sara": "C", "im_nicola": "C", "jf_alpha": "C+", "jf_gongitsune": "C", "jf_nezumi": "C-",
         "jf_tebukuro": "C", "jm_kumo": "C-", "zf_xiaobei": "D", "zf_xiaoni": "D", "zf_xiaoxiao": "D", "zf_xiaoyi": "D", "zm_yunjian": "D",
         "zm_yunxi": "D", "zm_yunxia": "D", "zm_yunyang": "D"}
TEST = ("Meet the free C L I that cut our build time by forty-one percent.",
        "Install it in two minutes, then ship before lunch and never wait again.")


def voice_info(name: str) -> dict:
    """{'accent': 'American English', 'sex': 'F', 'english': True, 'grade': 'A'} for af_heart (first letter: accent, second: sex)."""
    return {"accent": ACCENT.get(name[:1], "?"), "sex": {"f": "F", "m": "M"}.get(name[1:2], "?"), "english": name[:1] in "ab", "grade": GRADE.get(name, "-")}


def lang_for(name: str) -> str:
    return "en-gb" if name.startswith("b") else "en-us"


def load_kokoro(threads=None):
    """Kokoro on the CPU with a bounded number of threads (default 4, or $KOKORO_THREADS: the machine is usually shared)."""
    import onnxruntime as ort
    from kokoro_onnx import Kokoro

    n = int(threads or os.environ.get("KOKORO_THREADS", min(4, os.cpu_count() or 4)))
    model, voices = str(MODELS / "kokoro-v1.0.onnx"), str(MODELS / "voices-v1.0.bin")
    if not hasattr(Kokoro, "from_session"):
        return Kokoro(model, voices)
    so = ort.SessionOptions()
    so.intra_op_num_threads, so.inter_op_num_threads = n, 1
    return Kokoro.from_session(ort.InferenceSession(model, sess_options=so, providers=["CPUExecutionProvider"]), voices)


def load_whisper(threads=None):
    from faster_whisper import WhisperModel

    return WhisperModel("base.en", device="cpu", compute_type="int8", cpu_threads=int(threads or os.environ.get("KOKORO_THREADS", min(4, os.cpu_count() or 4))))


def blend_style(kokoro, spec: dict) -> np.ndarray:
    """The weighted mean of voices' style vectors: {'af_heart': 0.6, 'am_adam': 0.4}."""
    unknown = [n for n in spec if n not in set(kokoro.get_voices())]
    if unknown:
        raise SystemExit(f"unknown voice {unknown}: run tts_kokoro.py --list")
    total = float(sum(spec.values()))
    return sum(kokoro.get_voice_style(n) * (w / total) for n, w in spec.items()).astype(np.float32)


def resolve_voice(kokoro, cfg: dict):
    """(voice for kokoro.create: a name or a style array, cache key, label, language) from the episode's `voice` block.
    `blend` wins; a dict in `voice` is a blend too (the older spelling)."""
    voice = cfg.get("voice", "am_michael")
    spec = cfg.get("blend") if isinstance(cfg.get("blend"), dict) and cfg.get("blend") else (voice if isinstance(voice, dict) else None)
    if spec:
        total = float(sum(spec.values()))
        main_voice = max(spec, key=spec.get)
        return (blend_style(kokoro, spec), json.dumps(spec, sort_keys=True), " + ".join(f"{n} {w / total:.2f}" for n, w in spec.items()),
                cfg.get("lang") or lang_for(main_voice))
    if voice not in set(kokoro.get_voices()):
        raise SystemExit(f"unknown voice {voice!r}: run tts_kokoro.py --list")
    return voice, json.dumps(voice, sort_keys=True), voice, cfg.get("lang") or lang_for(voice)


def hear(wm, a: np.ndarray, sr: int) -> str:
    """What whisper hears in a take. A 16 kHz array goes in directly: faster-whisper's file decoder breaks on newer PyAV."""
    a16 = resample_poly(a, 16000, sr).astype(np.float32)
    segs, _ = wm.transcribe(a16, language="en", beam_size=1, condition_on_previous_text=False)
    return " ".join(s.text for s in segs).strip()


def stretch(a: np.ndarray, sr: int, tempo: float) -> np.ndarray:
    """A take read `tempo` times faster, same pitch."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(sr), "-ac", "1", "-i", "-", "-af", f"rubberband=tempo={tempo}:pitchq=quality",
                          "-f", "f32le", "-"], input=a.astype(np.float32).tobytes(), capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()


class Ming:
    """The Ming engine in its own env (ming_worker.py), started at the first take."""
    name, env_dir, home, worker, env_threads = "Ming", "MING_DIR", "ming", "ming_worker.py", "MING_THREADS"

    def __init__(self, voice, threads=None):
        if voice not in MING_VOICES:
            raise SystemExit(f"unknown Ming voice {voice!r}: one of {', '.join(MING_VOICES)}")
        self.voice, self.threads, self.proc = voice, threads, None
        self.key, self.label = f"ming:{voice}", f"Ming {voice}"

    def close(self) -> None:
        """End the worker, so that its model leaves memory before the voice lock is given up."""
        if self.proc is None:
            return
        self.proc.stdin.close()
        try:
            self.proc.wait(timeout=120)
        except subprocess.TimeoutExpired:
            self.proc.kill()
            self.proc.wait()
        self.proc = None

    def seed(self, li: int, si: int, k: int) -> int:
        return k + 1

    def key_for(self, delivery: dict) -> str:
        """The cache key of a take; Ming has no per-line delivery."""
        return self.key

    def request(self) -> dict:
        return {"voice": self.voice}

    def say(self, text: str, seed: int, tmp: Path, delivery: dict | None = None) -> np.ndarray:
        """One take of `text` at SR."""
        if self.proc is None:
            home = Path(os.environ.get(self.env_dir, Path.home() / "hermes-run" / self.home))
            threads = self.threads or os.environ.get(self.env_threads) or min(6, max(1, (os.cpu_count() or 8) - 1))  # no more threads than the voice's cores
            env = dict(os.environ, **{self.env_threads: str(threads)})
            self.proc = subprocess.Popen([str(home / "venv" / "bin" / "python"), str(Path(__file__).with_name(self.worker))],
                                         stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, env=env)
        self.proc.stdin.write(json.dumps({"text": text, **self.request(), **(delivery or {}), "seed": seed, "out": str(tmp)}) + "\n")
        self.proc.stdin.flush()
        reply = self.proc.stdout.readline()
        r = json.loads(reply) if reply else {"ok": False, "error": f"{self.worker} stopped"}
        if not r["ok"]:
            raise SystemExit(f'{self.name} failed ({r["error"]}); "voice": {{"engine": "kokoro", ...}} reads with Kokoro instead')
        a, sr = sf.read(str(tmp), dtype="float32")
        tmp.unlink()
        return resample_poly(a.reshape(-1), SR, sr).astype(np.float32)


class Chatterbox(Ming):
    """Chatterbox with its default voice (chatterbox_worker.py): the house voice, the one of the October openGym and text-to-cad videos."""
    name, env_dir, home, worker, env_threads = "Chatterbox", "CHATTERBOX_DIR", "chatterbox", "chatterbox_worker.py", "CHATTERBOX_THREADS"

    def __init__(self, cfg: dict, threads=None, ep: Path = Path(".")):
        self.params = {k: float(cfg.get(k, d)) for k, d in DELIVERY}
        self.threads, self.proc = threads, None
        self.ref = None
        if cfg.get("ref"):  # a licensed dataset clip (never a clip of a real person to imitate them): the voice of this episode
            ref = Path(str(cfg["ref"])).expanduser()
            self.ref = ref if ref.is_absolute() else Path(ep) / ref
            if not self.ref.is_file():
                raise SystemExit(f"voice.ref: no such clip: {self.ref}")
        self.ref_key = f":ref={hashlib.sha1(self.ref.read_bytes()).hexdigest()[:10]}" if self.ref else ""
        self.key = self.key_for({})
        self.label = ("Chatterbox " + (f"voice of {self.ref.name}" if self.ref else "default voice")
                      + " (exaggeration {exaggeration:g}, cfg {cfg:g})".format(**self.params))

    def seed(self, li: int, si: int, k: int) -> int:
        return 1000 * (li + 1) + 10 * si + k  # a seed per sentence, as the October videos

    def key_for(self, delivery: dict) -> str:
        p = {**self.params, **delivery}
        return "chatterbox:" + ":".join(f"{p[k]:g}" for k, _ in DELIVERY) + self.ref_key

    def request(self) -> dict:
        return {**self.params, **({"ref": str(self.ref)} if self.ref else {})}


DELIVERY = (("exaggeration", 0.65), ("cfg", 0.4), ("temperature", 0.8))


def line_delivery(line: dict) -> dict:
    """A script line's own "delivery" {exaggeration, cfg, temperature}: hook and reveals livelier, steps calm (FEEDBACK-30DEC C)."""
    d = line.get("delivery") or {}
    unknown = sorted(set(d) - {k for k, _ in DELIVERY})
    if unknown:
        raise SystemExit(f"script.json delivery: unknown {', '.join(unknown)}")
    return {k: float(v) for k, v in d.items()}


def audition(kokoro, wm, voice, lang: str, speed: float, text=TEST) -> dict:
    """Read the test text with a voice and measure the read: whisper match (wm given), median pitch and spread in semitones, pace in words
    per second, length, peak and speech level. One take per sentence, as the pipeline makes them; nothing is written to disk."""
    takes, peak = [], 0.0
    for s in text:
        raw, sr = kokoro.create(s, voice=voice, speed=speed, lang=lang)
        raw = np.asarray(raw, np.float32)
        peak = max(peak, float(np.abs(raw).max()))
        takes.append(trim(raw, sr))
    joined = np.concatenate([takes[0], *[np.concatenate([np.zeros(int(0.3 * sr), np.float32), t]) for t in takes[1:]]])
    dur = sum(len(t) for t in takes) / sr
    d = db10(joined, sr)
    speech = d[d > ref_level(joined, sr) - 34]
    out = {"dur": round(dur, 2), "wps": round(len(words(" ".join(text))) / dur, 2), "peak_db": round(20 * math.log10(peak + 1e-9), 1),
           "rms_db": round(float(10 * np.log10(np.mean(10 ** (speech / 10)))) if len(speech) else -99.0, 1), **f0_stats(f0_track(joined, sr)),
           "match": None, "heard": ""}
    if wm is not None:
        out["heard"] = hear(wm, joined, sr)
        out["match"] = round(similarity(" ".join(text), out["heard"]), 4)
    return out


def load_scores() -> dict:
    try:
        return json.loads(SCORES.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def save_scores(scores: dict) -> None:
    tmp = SCORES.with_name(SCORES.name + ".part")
    tmp.write_text(json.dumps(scores, indent=1, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, SCORES)


def list_voices(args) -> int:
    """Every voice with its accent group, sex, hexgrad's grade and the pitch/pace measured on the test text (voices_catalog.py fills the
    cache; a voice missing from it is measured here once, without whisper)."""
    kokoro = load_kokoro()
    names = sorted(kokoro.get_voices())
    scores = load_scores()
    entries = scores.setdefault("voices", {})
    todo = [n for n in names if args.measure or "1.0" not in (entries.get(n) or {}).get("runs", {})]
    if todo:
        print(f"measuring {len(todo)} voices on the test text, cached in {SCORES.name} afterwards ...", file=sys.stderr, flush=True)
        for n in todo:
            entries.setdefault(n, {"kind": "voice"}).setdefault("runs", {})["1.0"] = audition(kokoro, None, n, lang_for(n), 1.0)
            save_scores(scores)
    print(f"{'voice':<14}{'accent':<18}{'sex':<4}{'grade':<6}{'f0 Hz':>6}{'f0 sd st':>9}{'words/s':>8}")
    for n in names:
        i, r = voice_info(n), entries[n]["runs"]["1.0"]
        f0 = "-" if r.get("f0_med") is None else f"{r['f0_med']:.0f}"
        sd = "-" if r.get("f0_sd") is None else f"{r['f0_sd']:.1f}"
        print(f"{n:<14}{i['accent']:<18}{i['sex']:<4}{i['grade']:<6}{f0:>6}{sd:>9}{r['wps']:>8.2f}" + ("" if i["english"] else "   (not English: accented read)"))
    print("\nf0 = median pitch, f0 sd = spread in semitones (liveliness), words/s at speed 1.0; grade = hexgrad's VOICES.md prior.")
    print('Use: "voice": {"voice": "am_michael", "speed": 1.08}  or  "voice": {"blend": {"af_heart": 0.6, "am_adam": 0.4}}')
    return 0


# ---------------------------------------------------------------- the music grid and where the lines go


class Grid:
    """The music's beat grid: beat 0 at `offset`, a beat every `period` seconds, four beats to a bar, or the beats written to
    audio/music_meta.json. Modes: "beat" (every beat), "halfbar" (beats 1 and 3 of a bar), "bar" (the downbeats)."""

    STEP = {"beat": 1, "halfbar": 2, "bar": 4}

    def __init__(self, period: float, offset: float, beats=None):
        self.period, self.offset = float(period), float(offset)
        self.beats = [float(b) for b in beats] if beats else None

    @classmethod
    def from_episode(cls, config: dict, ep_dir: Path, lead: float):
        m = config.get("music") or {}
        if m.get("bpm"):
            return cls(60.0 / float(m["bpm"]), float(m.get("downbeat_offset", lead)))
        meta = ep_dir / "audio" / "music_meta.json"
        if meta.exists():
            j = json.loads(meta.read_text(encoding="utf-8"))
            b = j.get("beats") or []
            if len(b) > 1:
                return cls(float(np.median(np.diff(b))), b[0], beats=b)
            if j.get("bpm"):
                return cls(60.0 / float(j["bpm"]), float(j.get("downbeat_offset", lead)))
        return None

    def at_or_after(self, mode: str, t: float):
        """(time, beat index) of the first grid point of `mode` at or after t; beat index 0 is the first beat."""
        step = self.STEP[mode]
        if self.beats is None:
            k = max(0, math.ceil((t - self.offset) / self.period / step - 1e-9)) * step
            return self.offset + k * self.period, k
        for k in range(0, len(self.beats), step):
            if self.beats[k] >= t - 1e-6:
                return self.beats[k], k
        k = len(self.beats) - 1 + max(1, math.ceil((t - self.beats[-1]) / self.period - 1e-9))
        k += -k % step
        return self.beats[-1] + (k - len(self.beats) + 1) * self.period, k

    def nearest(self, t: float):
        """(time, beat index) of the beat closest to t."""
        a, b = self.at_or_after("beat", t), self.at_or_after("beat", max(0.0, t - self.period))
        return min((b, a), key=lambda p: abs(p[0] - t))

    @staticmethod
    def label(k: int) -> str:
        return f"{k // 4 + 1}.{k % 4 + 1}"  # bar.beat


FINER = {"bar": ["halfbar", "beat"], "halfbar": ["beat"], "beat": []}


def snap_settings(s):
    """The `voice.snap` block with its defaults, or None when snapping is off."""
    if not s:
        return None
    s = {} if s is True else dict(s)
    out = {"mode": s.get("mode", "beat"), "min_gap": float(s.get("min_gap", 0.25)), "max_gap": float(s.get("max_gap", 1.0)),
           "fallback": s.get("fallback", "none")}
    if out["mode"] not in Grid.STEP or out["fallback"] not in ("none", "finer") or out["max_gap"] < out["min_gap"]:
        raise SystemExit('voice.snap: "mode" is beat, halfbar or bar; "fallback" is none or finer; max_gap must be >= min_gap')
    return out


def plan_gaps(takes: list, sr: int, lead: float, sent_gap: float, snap, grid):
    """Silence in samples in front of every take; each take also gets its `start` sample. Returns (silences, info per take).

    takes: dicts with li, si, a (samples), on/off (seconds of voice inside the take), last (final sentence of its line), gap_before (the
    pause in front of a line: line_gap or the previous line's pause_after) and pause_before (that pause_after, or None).
    Without snap: `lead`, then `sent_gap` inside a line and `gap_before` between lines, as the script has always done. With snap, the first
    word of every line goes on the first grid point that leaves min_gap seconds of silence after the previous line's last word (a
    pause_after replaces min_gap for its line); no speech is stretched. When that gap would pass max_gap the point is used anyway and the line
    is flagged LONG; with fallback "finer" smaller grid steps (bar, halfbar, beat) are tried before that."""
    pre, info, pos, vend = [], [], 0, 0
    for k, tk in enumerate(takes):
        new_line = k == 0 or takes[k - 1]["li"] != tk["li"]
        on = int(round(tk["on"] * sr))
        inf = {}
        if not new_line:
            z = int(sent_gap * sr)
        elif not snap:
            z = int(lead * sr) if k == 0 else int(tk["gap_before"] * sr)
        else:
            slack = snap["max_gap"] - snap["min_gap"]
            if k == 0:  # the first word waits for the first grid point after the lead-in
                lo = max(lead, on / sr)
                ok = lambda g: g - lo <= slack + 1e-9
            else:
                pause = tk["pause_before"]
                gmin = snap["min_gap"] if pause is None else pause
                gmax = snap["max_gap"] if pause is None else max(snap["max_gap"], pause + slack)
                lo = max(vend / sr + gmin, (pos + on) / sr)
                ok = lambda g: g - vend / sr <= gmax + 1e-9
            modes = [snap["mode"]] + (FINER[snap["mode"]] if snap["fallback"] == "finer" else [])
            cands = [(*grid.at_or_after(m, lo - 1e-6), m) for m in modes]
            g, bi, m = next((c for c in cands if ok(c[0])), cands[-1] if len(cands) > 1 else cands[0])
            z = max(0, int(round(g * sr)) - on - pos)
            inf = {"grid": g, "beat": bi, "mode": m, "flag": "" if ok(g) else "LONG"}
        pre.append(z)
        tk["start"] = pos + z
        pos = tk["start"] + len(tk["a"])
        if tk["last"]:
            vend = tk["start"] + int(round(tk["off"] * sr))
        info.append(inf)
    return pre, info


def assemble(takes: list, pre: list, tail: float, sr: int) -> np.ndarray:
    chunks = []
    for z, tk in zip(pre, takes):
        chunks += [np.zeros(z, np.float32), tk["a"]]
    chunks.append(np.zeros(int(tail * sr), np.float32))
    return np.concatenate(chunks)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="", help="comma-separated line numbers (1-based) to re-make")
    ap.add_argument("--tries", type=int, default=3)
    ap.add_argument("--list", action="store_true", help="list the voices (accent, sex, measured pitch and pace) and exit")
    ap.add_argument("--measure", action="store_true", help="with --list: measure every voice again")
    ap.add_argument("--no-check", action="store_true", help="do not run whisper over cached takes that have no match score yet")
    args = ap.parse_args()
    if not args.list or args.measure:
        import voicelock

        voicelock.acquire()  # one voice job at a time on this machine (a no-op under voice_chain.sh or `flock ~/.voice.lock`)
    if args.list:
        return list_voices(args)
    EP, CONFIG = episode()
    V = CONFIG.get("voice", {})
    lead, sent_gap, line_gap, tail = (V.get(k, d) for k, d in (("lead", 0.25), ("sentence_gap", 0.26), ("line_gap", 0.4), ("tail", 0.9)))  # seconds
    speed = float(V.get("speed", 1.0))
    tempo = float(V.get("tempo", 1.0))  # != 1 stretches the read (pitch kept)
    snap = snap_settings(V.get("snap"))
    grid = Grid.from_episode(CONFIG, EP, lead) if snap or (CONFIG.get("music") or {}).get("bpm") else None
    if snap and grid is None:
        raise SystemExit('voice.snap needs the music grid: set "music": {"bpm": ..., "downbeat_offset": ...} in episode.json')
    meta = EP / "audio" / "music_meta.json"
    if grid is not None and grid.beats is None and meta.exists():  # a music file made earlier must agree with the grid the voice is snapped to
        b = json.loads(meta.read_text(encoding="utf-8")).get("beats") or []
        if len(b) > 1 and (abs(60.0 / float(np.median(np.diff(b))) - 60.0 / grid.period) > 0.5 or abs(b[0] - grid.offset) > 0.02):
            print(f"WARNING: audio/music_meta.json has {60.0 / float(np.median(np.diff(b))):.1f} bpm with beat 0 at {b[0]:.3f}s but episode.json says "
                  f"{60.0 / grid.period:.1f} bpm at {grid.offset:.3f}s: the voice is snapped to episode.json's grid", flush=True)
    spec = json.loads((EP / "script.json").read_text(encoding="utf-8"))
    extra = tuple((str(k).lower(), str(v).lower()) for k, v in spec.get("fix", {}).items())
    work = EP / "work" / "vo_kokoro"
    work.mkdir(parents=True, exist_ok=True)
    only = {int(x) for x in args.only.split(",") if x.strip()}
    threads = V.get("threads")
    engine = V.get("engine", "kokoro")
    own = Ming(V.get("voice", "US_Emma"), threads) if engine == "ming" else Chatterbox(V, threads, EP) if engine == "chatterbox" else None
    if own:
        kokoro, voice, vkey, label, lang = None, None, own.key, own.label, "en"
    else:
        kokoro = load_kokoro(threads)
        voice, vkey, label, lang = resolve_voice(kokoro, V)
    print(f"voice {label} ({lang}), speed {speed}" + (f", snap {snap['mode']} to {60 / grid.period:.1f} bpm" if snap else ""), flush=True)
    jobs = []  # (line, sentence index, text, cache file, read speed)
    for li, line in enumerate(spec["lines"]):
        sp = float(line.get("speed", speed))  # a line may carry its own speed
        lkey = own.key_for(line_delivery(line)) if own else vkey  # ... and its own delivery
        for si, text in enumerate(line.get("say") or [line["text"]]):
            key = hashlib.sha1((f"{text}|{lkey}|{sp}" + ("" if lang == "en-us" else f"|{lang}")).encode()).hexdigest()[:12]
            f = work / f"l{li + 1:02d}_s{si + 1}_{key}.wav"
            if only and (li + 1) in only:
                for stale in (f, f.with_suffix(".json"), *work.glob(f.stem + "_t*.wav")):
                    stale.unlink(missing_ok=True)
            jobs.append((li, si, text, f, sp))

    todo = [j for j in jobs if not j[3].exists()]
    unscored = [] if args.no_check else [j for j in jobs if j[3].exists() and not j[3].with_suffix(".json").exists()]
    print(f"{len(jobs)} sentences, {len(todo)} to make", flush=True)
    tiny = [j[2] for j in todo if len(words(j[2])) < 3]
    if tiny and engine == "chatterbox":
        print(f"WARNING: Chatterbox often garbles a sentence of 1-2 words (M326), prefer a short full sentence: {tiny[:5]}", flush=True)
    sr = SR
    if todo or unscored:
        wm = load_whisper(threads)
        # voice_chain.sh sets VOICE_SLICE_S: after that long, stop with SLICE_EXIT (the takes so far are cached) so that other agents get the voice lock.
        slice_s = 0.0 if only else float(os.environ.get("VOICE_SLICE_S") or 0)  # (--only deletes its takes at every run: never sliced)
        started = time.time()
        for n, (li, si, text, f, sp0) in enumerate(todo):
            if slice_s and n and time.time() - started >= slice_s:
                if own:
                    own.close()
                print(f"voice slice done: {len(todo) - n} of {len(todo)} takes left; run again to finish (voice_chain.sh does, after other jobs get the voice lock)", flush=True)
                return SLICE_EXIT
            best = None
            for k in range(args.tries):
                t0 = time.time()
                if own:
                    sp, sr = sp0, SR
                    samples = own.say(text, seed=own.seed(li, si, k), tmp=f.with_name(f.stem + "_raw.wav"), delivery=line_delivery(spec["lines"][li]))
                    if abs(sp - 1.0) > 0.005:
                        samples = stretch(samples, sr, sp)
                else:
                    sp = sp0 * (1.0, 0.96, 1.04)[k % 3]
                    samples, sr = kokoro.create(text, voice=voice, speed=sp, lang=lang)
                a = trim(np.asarray(samples, dtype=np.float32), sr)
                heard = hear(wm, a, sr)
                ratio = difflib.SequenceMatcher(a=letters(text, extra), b=letters(heard, extra), autojunk=False).ratio()
                dur = len(a) / sr
                expect = len(words(text)) / (WPS * sp0)
                long = dur > expect * 1.7 + 0.8
                drop = dropped_words(text, heard, extra)
                add = added_words(text, heard, extra)
                swap = swapped_words(text, heard, extra)
                score = ratio - (0.3 if long else 0) - (0.1 if drop else 0) - (0.1 if add else 0) - (0.1 if swap else 0)
                print(f"line {li + 1}.{si + 1} try {k + 1} (speed {sp:.2f}): {dur:.2f}s (expect ~{expect:.1f}) match {ratio:.2f}"
                      f"{' TOO LONG' if long else ''}{' DROPPED ' + repr(', '.join(drop)) if drop else ''}{' ADDED ' + repr(', '.join(add)) if add else ''}{' SWAPPED ' + repr(', '.join(swap)) if swap else ''}"
                      f"  [{time.time() - t0:.0f}s]  heard: {heard}", flush=True)
                if best is None or score > best[0]:
                    best = (score, a, ratio, heard, sp)
                if ratio >= 0.93 and not long and not drop and not add and not swap:
                    break
            sf.write(str(f), best[1], sr)
            f.with_suffix(".json").write_text(json.dumps({"text": text, "match": round(best[2], 4), "heard": best[3], "speed": round(best[4], 3)}), encoding="utf-8")
        for li, si, text, f, sp0 in unscored:  # cached before match scores were kept: check them once
            a, sr = sf.read(str(f), dtype="float32")
            heard = hear(wm, a, sr)
            ratio = difflib.SequenceMatcher(a=letters(text, extra), b=letters(heard, extra), autojunk=False).ratio()
            f.with_suffix(".json").write_text(json.dumps({"text": text, "match": round(ratio, 4), "heard": heard, "speed": sp0}), encoding="utf-8")
            print(f"line {li + 1}.{si + 1} cached take: match {ratio:.2f}  heard: {heard}", flush=True)
    # join: lead-in, takes, pauses, tail
    takes = []
    for idx, (li, si, text, f, sp0) in enumerate(jobs):
        src = f
        if abs(tempo - 1.0) > 1e-3:
            src = f.with_name(f.stem + f"_t{tempo:.3f}.wav")
            if not src.exists():
                subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(f), "-af", f"rubberband=tempo={tempo}:pitchq=quality", str(src)], check=True)
        a, sr = sf.read(str(src), dtype="float32")
        try:
            info = json.loads(f.with_suffix(".json").read_text(encoding="utf-8"))
            match = info.get("match")
            drop, add, swap = [], [], []
            if info.get("heard") is not None:  # scored against today's "fix" list, not the one of the day the take was made
                match = round(similarity(text, info["heard"], extra), 4)
                drop = dropped_words(text, info["heard"], extra)
                add = added_words(text, info["heard"], extra)
                swap = swapped_words(text, info["heard"], extra)
        except (OSError, ValueError):
            match, drop, add, swap = None, [], [], []
        after = spec["lines"][jobs[idx - 1][0]].get("pause_after") if idx and jobs[idx - 1][0] != li else None  # the pause the line before asks for
        takes.append({"li": li, "si": si, "text": text, "a": a, "on": 0.0, "off": len(a) / sr, "match": match, "drop": drop, "add": add, "swap": swap,
                      "last": idx + 1 == len(jobs) or jobs[idx + 1][0] != li, "pause_before": None if after is None else float(after),
                      "gap_before": line_gap if after is None else float(after)})
    pre, _ = plan_gaps(takes, sr, lead, sent_gap, None, None)
    ref = ref_level(assemble(takes, pre, tail, sr), sr)  # the alignment script's loudness reference, to find where each take's voice starts
    for tk in takes:
        tk["on"], tk["off"] = speech_span(tk["a"], sr, ref) or (0.0, len(tk["a"]) / sr)
    pre, info = plan_gaps(takes, sr, lead, sent_gap, snap, grid)
    audio = assemble(takes, pre, tail, sr)
    audio = audio / (np.abs(audio).max() + 1e-9) * 0.89
    out = EP / "audio" / "voiceover.wav"
    out.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(out), audio, sr)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(out), "-ar", "44100", "-ac", "1", "-b:a", "192k", str(EP / "audio" / "voiceover.mp3")], check=True)

    # what came out: where every line's first word really starts in the file, against the grid
    ref = ref_level(audio, sr)
    line_match, dropped = {}, {tk["li"] for tk in takes if tk["drop"]}
    added = {tk["li"] for tk in takes if tk["add"]}
    swapped = {tk["li"] for tk in takes if tk["swap"]}
    said = {}  # line -> (words, seconds of speech)
    for tk in takes:
        n, s = said.get(tk["li"], (0, 0.0))
        said[tk["li"]] = (n + len(words(tk["text"])), s + tk["off"] - tk["on"])
    fast = {li for li, (n, s) in said.items() if n >= 4 and s > 0 and n / s > PACE_MAX_WPS}
    for tk in takes:
        if tk["match"] is not None:
            line_match[tk["li"]] = min(line_match.get(tk["li"], 1.0), tk["match"])
    manifest, rows, prev_end = [], [], None
    for k, (tk, inf) in enumerate(zip(takes, info)):
        t0 = tk["start"] / sr
        m = {"line": tk["li"] + 1, "sentence": tk["si"] + 1, "text": tk["text"], "start": round(t0, 3), "end": round(t0 + len(tk["a"]) / sr, 3),
             "onset": round(t0 + tk["on"], 3), "voiced_end": round(t0 + tk["off"], 3), "match": tk["match"]}
        if k == 0 or takes[k - 1]["li"] != tk["li"]:
            span = speech_span(audio[tk["start"]: tk["start"] + int((tk["on"] + 0.3) * sr)], sr, ref)
            onset = t0 + (span[0] if span else tk["on"])
            g, bi = (inf["grid"], inf["beat"]) if inf else (grid.nearest(onset) if grid else (None, None))
            row = {"line": tk["li"] + 1, "start": t0, "onset": onset, "gap": None if prev_end is None else onset - prev_end,
                   "grid": None if g is None else Grid.label(bi) + ("*" if inf and snap and inf["mode"] != snap["mode"] else ""), "err": None if g is None else (onset - g) * 1000, "match": line_match.get(tk["li"]),
                   "flag": " ".join(x for x in (inf.get("flag", ""), "LOW" if line_match.get(tk["li"], 1) < 0.93 else "", "DROP" if tk["li"] in dropped else "",
                                                "ADDED" if tk["li"] in added else "", "SWAP" if tk["li"] in swapped else "", "FAST" if tk["li"] in fast else "") if x), "text": tk["text"]}
            rows.append(row)
            m["onset"] = round(onset, 3)
            if g is not None:
                m["grid"] = {"t": round(g, 3), "label": row["grid"], "err_ms": round(row["err"], 1), "snapped": bool(inf)}
        if tk["last"]:
            prev_end = t0 + tk["off"]
        manifest.append(m)
    (EP / "work" / "vo").mkdir(parents=True, exist_ok=True)
    (EP / "work" / "vo" / "manifest.json").write_text(json.dumps(manifest, indent=1), encoding="utf-8")

    grid_note = "" if grid is None else f", grid {60 / grid.period:.1f} bpm from {grid.offset:.3f}s" + ("" if snap else " (not snapped: error is to the nearest beat)")
    print(f"\nline  start  onset    gap  grid  err ms  match  text{grid_note}")
    for r in rows:
        print(f"{r['line']:>4} {r['start']:6.2f} {r['onset']:6.2f} " + ("     -" if r["gap"] is None else f"{r['gap']:6.2f}") +
              f" {r['grid'] or '-':>5} " + ("      -" if r["err"] is None else f"{r['err']:+7.1f}") + " " + ("     -" if r["match"] is None else f"{r['match']:6.2f}") +
              f"  {r['text'][:46]}" + (f"  {r['flag']}" if r["flag"] else ""))
    if any((r["grid"] or "").endswith("*") for r in rows):
        print("  * a finer grid step than voice.snap.mode: the coarser one would have left a gap longer than max_gap")
    errs = [abs(r["err"]) for r in rows if r["err"] is not None]
    speech = sum(len(tk["a"]) for tk in takes) / sr
    print(f"total {len(audio) / sr:.2f}s = {speech:.2f}s of voice + {len(audio) / sr - speech:.2f}s of silence" +
          (f"; onset-to-grid error mean {np.mean(errs):.1f} ms, max {np.max(errs):.1f} ms" if errs else "") +
          (f"; flagged: {', '.join(str(r['line']) for r in rows if r['flag'])}" if any(r["flag"] for r in rows) else ""), flush=True)
    pace = sum(n for n, _ in said.values()) / max(takes[-1]["start"] / sr + takes[-1]["off"] - takes[0]["start"] / sr, 1e-6)
    print(f"pace {pace:.1f} words a second" + (f": a Short wants {SHORT_PACE_WPS}-3.5 (storylab TS2): tighten line_gap / sentence_gap, the takes are cached"
                                              if EP.name.endswith("-short") and pace < SHORT_PACE_WPS else ""), flush=True)
    print(f"wrote {out} ({len(audio) / sr:.2f}s)", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
