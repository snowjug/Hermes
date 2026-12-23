"""The performance script (owner, 23 Dec: "no voice modulation, no stops... monotonous"): every narrated line has a
speaker, a delivery and pauses. Voices are designed (never a real person's) and performed by ZONOS3-Mini.

episode.json: "voice": {"engine": "zonos"}, and per line
    "speaker"      one of CAST ("betaal", "vikram", "veer", "kahani", "birbal", "tenali", "akbar", ...)
    "delivery"     one of DELIVERY ("teasing", "suspense", "hushed", "ask", "calm", ...)
    "pause_before" seconds of silence before the line (a beat before a reveal)
    "pause_after"  seconds after it (after a question, before the answer)
    "emphasis"     words of "say" to stress, "whisper" words to whisper (optional)
    "controls"     extra ZONOS3 controls, "pace" (-2 slower .. +2 faster) and "seed" (another take) (optional)
    "speed"        1.0 to 1.3: the finished take played faster, same pitch (also "voice": {"speed": 1.12} or
                   {"speed": {"betaal": 1.15}} for whole voices); "voice": {"max_pause": 0.3} shortens the silences
                   inside lines. Neither records again.
Whatever is left out is filled from the series, the line's old voice settings and its punctuation, but writers set
speaker and delivery on every line: a performance, never a list read aloud."""
import re
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Voice:
    ref: str  # models/voice/refs/<ref>.npy, a designed voice (kit/voice_design.py)
    controls: dict = field(default_factory=dict)
    room: float = 0.0  # a short dark room, for spirits
    who: str = ""


CAST = {
    "betaal": Voice("betaal", {"identity.age": 1.0, "texture.husky": 1.5}, room=0.1, who="Betaal: sly, teasing spirit"),
    "vikram": Voice("vikram", {"texture.authoritative": 2.0, "pitch.pitch": -0.5}, who="King Vikram: calm, deep"),
    "veer": Voice("veer", {"texture.authoritative": 1.5}, who="soldier stories narrator: warm, proud"),
    "kahani": Voice("kahani", who="woman storyteller: Birbal and Tenali narrator"),
    "birbal": Voice("chatur", who="Birbal: quick, clever"),
    "tenali": Voice("chatur", {"pitch.pitch": 0.6, "texture.shrill": 1.0}, who="Tenali: playful"),
    "akbar": Voice("raja", {"texture.authoritative": 2.0}, who="emperor Akbar: booming"),
    "raja": Voice("raja", {"identity.age": -0.5}, who="another king"),
    "wazir": Voice("chatur", {"identity.age": 1.5, "pitch.pitch": -0.6, "texture.raspy": 2.0}, who="sly courtier"),
    "chor": Voice("raja", {"identity.age": -1.2, "texture.husky": 2.5, "pitch.pitch": 0.5}, who="thief, rough"),
    "naari": Voice("kahani", {"identity.age": -0.8, "pitch.pitch": 0.6}, who="a young woman"),
    "budha": Voice("vikram", {"identity.age": 2.0, "texture.raspy": 2.0}, who="old man"),
    "bhai1": Voice("veer", {"identity.age": -1.5}, who="brother 1"),
    "bhai2": Voice("chatur", {"pitch.pitch": 0.8}, who="brother 2"),
    "bhai3": Voice("vikram", {"identity.age": -1.5, "pitch.pitch": 0.5}, who="brother 3"),
    "bhai4": Voice("chatur", {"identity.age": -1.0, "pitch.pitch": -1.0}, who="brother 4"),
    "tota": Voice("kahani", {"pitch.pitch": 2.0, "texture.shrill": 4.0}, who="the parrot"),
    "rakshas": Voice("raja", {"texture.deep": 4.0, "pitch.pitch": -2.0, "texture.raspy": 2.0}, room=0.25, who="demon"),
}

# How a line is said: ZONOS3 delivery, mood and emotion doses (see steer.gguf), all within their safe ranges.
DELIVERY = {
    "tell": {"delivery.conversational": 1.5, "expressive.expressive": 3.0},
    "teasing": {"emotions.happy": 2.5, "expressive.expressive": 6.0, "delivery.conversational": 2.0},
    "ask": {"emotions.interested": 2.0, "expressive.expressive": 5.0, "delivery.conversational": 2.0},
    "excited": {"emotions.happy": 2.0, "mood.arousal": 3.0, "expressive.expressive": 6.0},
    "surprise": {"emotions.surprised": 3.5, "expressive.expressive": 6.0},
    "suspense": {"delivery.tempo": -0.6, "expressive.expressive": 4.0, "mood.arousal": -1.5},
    "hushed": {"delivery.whisper": 0.6, "delivery.tempo": -0.4, "expressive.expressive": 3.0},
    "menace": {"delivery.whisper": 0.7, "delivery.tempo": -0.5, "emotions.angry": 2.5},
    "urgent": {"mood.arousal": 3.5, "delivery.tempo": 0.5, "expressive.expressive": 5.0},
    "angry": {"emotions.angry": 3.5, "mood.arousal": 2.5},
    "worried": {"emotions.distressed": 3.0, "expressive.expressive": 4.0},
    "sad": {"emotions.sad": 4.0, "delivery.tempo": -0.4},
    "solemn": {"emotions.serene": 3.0, "delivery.tempo": -0.5, "mood.arousal": -2.0},
    "calm": {"emotions.serene": 4.0, "delivery.tempo": -0.3},
    "proud": {"emotions.proud": 3.5, "expressive.expressive": 4.0},
    "chuckle": {"emotions.ecstatic": 2.5, "delivery.conversational": 3.0, "expressive.expressive": 5.0},
}
QUESTION_PAUSE, ELLIPSIS_PAUSE, SPEAKER_BEAT = 0.4, 0.45, 0.25
# pauses widened inside one take, by the punctuation they follow
INNER_PAUSE = {"…": 0.45, "...": 0.45, "?": 0.35, "!": 0.2, "।": 0.25}

SERIES_NARRATOR = {"betaal": "betaal", "birbal": "kahani", "tenali": "kahani"}


@dataclass
class Perf:
    speaker: str
    delivery: str
    voice: Voice
    controls: dict
    pause_before: float
    pause_after: float
    seed: int
    spans: list  # (start, end, controls) over code points of "say"
    defaulted: list  # fields the writer left out
    speed: float = 1.0  # time-stretch of the finished take


def narrator(ep: dict) -> str:
    return ep.get("narrator") or SERIES_NARRATOR.get(ep.get("series", ""), "veer")


def _speaker_from_old_voice(ep: dict, line: dict) -> str:
    """The old scripts picked characters with Kokoro settings; keep those characters apart."""
    v = line.get("voice") or {}
    name, pitch = v.get("voice"), float(v.get("pitch", 1.0))
    series = ep.get("series", "")
    if not name:
        return narrator(ep)
    if series == "betaal":
        if name == "hf_alpha":
            return "tota"
        if name == "hm_omega" and abs(pitch - 0.94) < 0.005:
            return "vikram"
        return {("hm_omega", 1.04): "bhai1", ("hm_psi", 1.12): "bhai2", ("hm_omega", 0.92): "bhai3",
                ("hm_omega", 1.1): "bhai4"}.get((name, round(pitch, 2)), "bhai2" if pitch > 1 else "bhai3")
    if series == "birbal":
        if name == "hm_omega" and pitch <= 0.95:
            return "akbar"
        if name == "hm_psi" and pitch >= 1.1:
            return "wazir"
        return "birbal" if name == "hm_psi" else narrator(ep)
    if series == "tenali":
        if name == "hm_psi":
            return "chor" if pitch < 0.95 else "tenali"
        return narrator(ep)
    return narrator(ep)


def _delivery_from_text(say: str, speaker: str) -> str:
    s = say.strip()
    if s.endswith("?"):
        return "teasing" if speaker == "betaal" else "ask"
    if s.endswith("...") or s.endswith("…"):
        return "suspense"
    if s.endswith("!"):
        return "excited"
    if speaker == "vikram":
        return "calm"
    return "teasing" if speaker == "betaal" else "tell"


def spans_for(say: str, words: list, controls: dict) -> list:
    out = []
    for w in words:
        i = say.find(w)
        if i < 0:
            raise ValueError(f"emphasis/whisper word {w!r} is not in {say!r}")
        out.append((i, i + len(w), controls))
    return out


def resolve(ep: dict, line: dict, prev_speaker: str | None, next_line: dict | None = None) -> Perf:
    defaulted = []
    speaker = line.get("speaker")
    if not speaker:
        speaker = _speaker_from_old_voice(ep, line)
        defaulted.append("speaker")
    if speaker not in CAST:
        raise SystemExit(f"line {line['id']}: unknown speaker {speaker!r} (one of {', '.join(CAST)})")
    say = line["say"].strip()
    delivery = line.get("delivery")
    if not delivery:
        delivery = _delivery_from_text(say, speaker)
        defaulted.append("delivery")
    if delivery not in DELIVERY:
        raise SystemExit(f"line {line['id']}: unknown delivery {delivery!r} (one of {', '.join(DELIVERY)})")
    voice = CAST[speaker]
    controls = dict(voice.controls)
    for k, v in {**DELIVERY[delivery], **line.get("controls", {})}.items():
        controls[k] = round(controls.get(k, 0.0) + v, 2) if k.startswith("pitch.") else v
    if line.get("pace") or ep.get("pace"):
        controls["delivery.tempo"] = round(controls.get("delivery.tempo", 0.0) + line.get("pace", 0) + ep.get("pace", 0), 2)
    pause_before = line.get("pause_before")
    if pause_before is None:
        pause_before = SPEAKER_BEAT if prev_speaker and prev_speaker != speaker else 0.0
    pause_after = line.get("pause_after")
    if pause_after is None:
        pause_after = QUESTION_PAUSE if say.endswith("?") else \
            ELLIPSIS_PAUSE if re.search(r"(\.\.\.|…)$", say) else ep.get("gap", 0.16)
    spans = spans_for(line["say"], line.get("emphasis", []), {"emphasis_nv_nodur.emphasis": 4.0}) + \
        spans_for(line["say"], line.get("whisper", []), {"delivery.whisper": 1.5})
    speed = ep.get("voice", {}).get("speed", 1.0)
    speed = float(speed.get(speaker, 1.0) if isinstance(speed, dict) else speed) * float(line.get("speed", 1.0))
    return Perf(speaker, delivery, voice, controls, float(pause_before), float(pause_after), int(line.get("seed", 1)),
                spans, defaulted, round(min(1.35, max(0.8, speed)), 3))
