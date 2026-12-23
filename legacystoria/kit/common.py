"""Shared helpers of the series tools: episode loading and Hindi text comparison."""
import json
import os
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MODELS = ROOT / "models"
# the VM is busy: idle OpenMP threads (Whisper) must sleep instead of spinning, or every run is many times slower
os.environ.setdefault("OMP_WAIT_POLICY", "PASSIVE")


def episode_dir(name: str) -> Path:
    d = Path(name)
    return d if d.is_dir() else ROOT / "episodes" / name


def load_episode(name: str) -> tuple[Path, dict]:
    d = episode_dir(name)
    return d, json.loads((d / "episode.json").read_text(encoding="utf-8"))


NUMBERS = {"पॉइंट": "प्वाइंट", "जैहिंद": "जय हिंद", "लखनवू": "लखनऊ"}  # Whisper spellings; "numbers" adds an episode's

# Hindi number words 0-99 in order, with common spellings; Whisper writes most numbers as digits
_UNITS = ("शून्य|एक|दो|तीन|चार|पांच|छह,छः,छे|सात|आठ|नौ|दस|ग्यारह|बारह|तेरह|चौदह|पंद्रह|सोलह|सत्रह|अठारह|उन्नीस|बीस|इक्कीस|"
          "बाईस|तेईस|चौबीस|पच्चीस|छब्बीस|सत्ताईस|अट्ठाईस|उनतीस|तीस|इकतीस|बत्तीस|तैंतीस|चौंतीस|पैंतीस|छत्तीस|सैंतीस|अड़तीस|"
          "उनतालीस|चालीस|इकतालीस|बयालीस|तैंतालीस|चवालीस|पैंतालीस|छियालीस|सैंतालीस|अड़तालीस|उनचास|पचास|इक्यावन|बावन|तिरपन|चौवन|"
          "पचपन|छप्पन|सत्तावन|अट्ठावन|उनसठ|साठ|इकसठ|बासठ|तिरसठ|चौंसठ|पैंसठ|छियासठ|सड़सठ|अड़सठ|उनहत्तर|सत्तर|इकहत्तर|बहत्तर|"
          "तिहत्तर|चौहत्तर|पचहत्तर|छिहत्तर|सतहत्तर|अठहत्तर|उन्यासी|अस्सी|इक्यासी|बयासी|तिरासी|चौरासी|पचासी|छियासी|सत्तासी|"
          "अट्ठासी|नवासी|नब्बे|इक्यानवे,इक्यानबे|बानवे,बानबे|तिरानवे|चौरानवे|पचानवे,पचानबे|छियानवे|सत्तानवे|अट्ठानवे|"
          "निन्यानवे,निन्यानबे").split("|")
_SCALES = {"सौ": 100, "हजार": 1000, "लाख": 100000}


def words(text: str) -> list[str]:
    """Words of a Hindi line for comparison: no punctuation, nukta and chandrabindu folded (Whisper spells them both ways)."""
    t = unicodedata.normalize("NFD", text)
    t = t.replace("\u093c", "").replace("\u0901", "\u0902")
    t = unicodedata.normalize("NFC", t)
    t = re.sub(r"[।,.!?;:\"'“”‘’()\[\]…—–-]+", " ", t)
    return [w for w in t.split() if w]


_VALUE = {" ".join(words(v)): n for n, names in enumerate(_UNITS) for v in names.split(",")}


def digits(tokens: list[str]) -> list[str]:
    """Number words read as one figure: "उन्नीस सौ निन्यानबे" -> "1999", "एक" -> "1"."""
    out, total, part, inside = [], 0, 0, False
    for w in [*tokens, None]:
        scale = _SCALES.get(w)
        if w in _VALUE and not (inside and part % 100):
            part, inside = part + _VALUE[w], True
        elif scale:
            inside = True
            if scale == 100:
                part = (part or 1) * 100
            else:
                total, part = total + (part or 1) * scale, 0
        else:
            if inside:
                out.append(str(total + part))
                total, part, inside = 0, 0, False
            if w in _VALUE:
                part, inside = _VALUE[w], True
            elif w is not None:
                out.append(w)
    return out


def spelled(text: str, numbers: dict | None = None) -> str:
    """Numbers said in words -> digits, the way Whisper writes them, so WER counts real mistakes only."""
    t = " ".join(words(text))
    for k, v in {**NUMBERS, **(numbers or {})}.items():
        t = re.sub(rf"(?<!\S){' '.join(words(k))}(?!\S)", v, t)
    return " ".join(digits(t.split()))


def _heard_as(w: str) -> str:
    """A word as the ear takes it: Whisper's spelling of nasals, doubled consonants and long or short i and u is not a
    mistake ("कहाँ" / "कहा", "हम्म" / "हम", "ऊँचे" / "उचे")."""
    t = re.sub(r"[\u0901\u0902]", "", w)
    t = re.sub(r"([\u0915-\u0939])\u094d?\1", r"\1", t)
    return t.translate(str.maketrans("\u0940\u0942\u0908\u090a", "\u093f\u0941\u0907\u0909"))


def wer(ref: str, hyp: str, numbers: dict | None = None) -> float:
    """Word error rate on the words as heard; two words that together spell one ("खालू बार" / "खालूबार") are not a
    mistake."""
    r, h = ([_heard_as(w) for w in spelled(x, numbers).split()] for x in (ref, hyp))
    d = [list(range(len(h) + 1))] + [[i] + [0] * len(h) for i in range(1, len(r) + 1)]
    for i in range(1, len(r) + 1):
        for j in range(1, len(h) + 1):
            best = min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (r[i - 1] != h[j - 1]))
            if j >= 2 and h[j - 2] + h[j - 1] == r[i - 1]:
                best = min(best, d[i - 1][j - 2])
            if i >= 2 and r[i - 2] + r[i - 1] == h[j - 1]:
                best = min(best, d[i - 2][j - 1])
            d[i][j] = best
    return d[len(r)][len(h)] / max(1, len(r))
