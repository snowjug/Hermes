"""The voiceover, made locally with Kokoro-82M (hexgrad, Apache-2.0) through kokoro-onnx on the CPU.

Same contract as tts_chatterbox.py: reads script.json (`lines[].say[]`) and the `voice` block of episode.json, makes
one take per sentence, trims each take's silence and checks it with faster-whisper (a take whose words don't match the
sentence is made again at a slightly different speed), caches takes in work/vo_kokoro by text and settings, and joins
them with a lead-in, sentence and line pauses and a tail into audio/voiceover.wav and audio/voiceover.mp3.

episode.json "voice": {"engine": "kokoro", "voice": "am_michael", "speed": 1.08, "lead": 0.2, "sentence_gap": 0.26,
"line_gap": 0.3, "tail": 2.0, "tempo": 1.0}. "voice" may also be {"am_michael": 0.7, "am_fenrir": 0.3} to blend two voices.
Models: analysis/models/kokoro-v1.0.onnx and voices-v1.0.bin (or the folder in $KOKORO_DIR), from
github.com/thewh1teagle/kokoro-onnx (release model-files-v1.0).

    <py3.12 venv with kokoro-onnx faster-whisper soundfile numpy>/python analysis/tts_kokoro.py [--only 3,7] [--list]
"""
import argparse, difflib, hashlib, json, os, re, subprocess, sys, time
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ep import EP, CONFIG  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = EP / "script.json"
WORK = EP / "work" / "vo_kokoro"
VOICE = CONFIG.get("voice", {})
LEAD, SENT_GAP, LINE_GAP, TAIL = (VOICE.get(k, d) for k, d in (("lead", 0.25), ("sentence_gap", 0.26), ("line_gap", 0.4), ("tail", 0.9)))  # seconds
MODELS = Path(os.environ.get("KOKORO_DIR", ROOT / "analysis" / "models"))
WPS = 2.9  # expected words per second at speed 1.0, for the length check


def words(s: str) -> list[str]:
    s = s.lower().replace("’", "'")
    return [w for w in re.sub(r"[^a-z0-9' ]", " ", s).split() if w]


# whisper's usual spellings of the names and numbers in these scripts, folded to what the script says
FIX = (("p.o.v.", "pov"), ("p o v", "pov"), ("41%", "forty one percent"), ("41 percent", "forty one percent"), ("237", "two hundred thirty seven"),
       ("7,500", "seven thousand five hundred"), ("7500", "seven thousand five hundred"), ("sod", "zod"), ("zad", "zod"), ("zodd", "zod"),
       ("git hub", "github"), ("a.i.", "ai"), ("3.4", "three point four"), ("5%", "five percent"), ("1.71", "one point seven one"))


def letters(s: str) -> str:
    s = s.lower().replace("’", "'")
    for a, b in FIX:
        s = s.replace(a, b)
    return re.sub(r"[^a-z0-9]", "", s)


def trim(a: np.ndarray, sr: int) -> np.ndarray:
    hop = sr // 100
    n = len(a) // hop
    db = 20 * np.log10(np.sqrt((a[: n * hop].reshape(n, hop) ** 2).mean(1)) + 1e-9)
    on = np.where(db > max(db.max() - 40, -60))[0]
    if not len(on):
        return a
    i0 = max(0, on[0] * hop - int(0.03 * sr))
    i1 = min(len(a), (on[-1] + 1) * hop + int(0.08 * sr))
    out = a[i0:i1].copy()
    f = int(0.012 * sr)
    out[:f] *= np.linspace(0, 1, f)
    out[-f:] *= np.linspace(1, 0, f)
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="", help="comma-separated line numbers (1-based) to re-make")
    ap.add_argument("--tries", type=int, default=3)
    ap.add_argument("--list", action="store_true", help="list the voices and exit")
    args = ap.parse_args()
    from kokoro_onnx import Kokoro

    kokoro = Kokoro(str(MODELS / "kokoro-v1.0.onnx"), str(MODELS / "voices-v1.0.bin"))
    if args.list:
        print(" ".join(sorted(kokoro.get_voices())))
        return 0
    voice = VOICE.get("voice", "am_michael")
    if isinstance(voice, dict):  # a blend of voice style vectors
        total = sum(voice.values())
        voice = sum(kokoro.get_voice_style(n) * (w / total) for n, w in voice.items())
    speed = float(VOICE.get("speed", 1.0))
    vkey = json.dumps(VOICE.get("voice"), sort_keys=True)
    spec = json.loads(SCRIPT.read_text(encoding="utf-8"))
    WORK.mkdir(parents=True, exist_ok=True)
    only = {int(x) for x in args.only.split(",") if x.strip()}

    jobs = []  # (line, sentence index, text, cache file)
    for li, line in enumerate(spec["lines"]):
        for si, text in enumerate(line["say"]):
            key = hashlib.sha1(f"{text}|{vkey}|{speed}".encode()).hexdigest()[:12]
            f = WORK / f"l{li + 1:02d}_s{si + 1}_{key}.wav"
            if only and (li + 1) in only and f.exists():
                f.unlink()
            jobs.append((li, si, text, f))

    todo = [j for j in jobs if not j[3].exists()]
    print(f"{len(jobs)} sentences, {len(todo)} to make", flush=True)
    sr = 24000
    if todo:
        from faster_whisper import WhisperModel

        wm = WhisperModel("base.en", device="cpu", compute_type="int8")
        for li, si, text, f in todo:
            best = None
            for k in range(args.tries):
                t0 = time.time()
                sp = speed * (1.0, 0.96, 1.04)[k % 3]
                samples, sr = kokoro.create(text, voice=voice, speed=sp, lang="en-us")
                a = trim(np.asarray(samples, dtype=np.float32), sr)
                # a 16 kHz array goes to Whisper directly: faster-whisper's file decoder breaks on newer PyAV
                a16 = resample_poly(a, 16000, sr).astype(np.float32)
                segs, _ = wm.transcribe(a16, language="en", beam_size=1, condition_on_previous_text=False)
                heard = " ".join(s.text for s in segs)
                ratio = difflib.SequenceMatcher(a=letters(text), b=letters(heard), autojunk=False).ratio()
                dur = len(a) / sr
                expect = len(words(text)) / (WPS * speed)
                long = dur > expect * 1.7 + 0.8
                score = ratio - (0.3 if long else 0)
                print(f"line {li + 1}.{si + 1} try {k + 1} (speed {sp:.2f}): {dur:.2f}s (expect ~{expect:.1f}) match {ratio:.2f}"
                      f"{' TOO LONG' if long else ''}  [{time.time() - t0:.0f}s]  heard: {heard.strip()}", flush=True)
                if best is None or score > best[0]:
                    best = (score, a)
                if ratio >= 0.93 and not long:
                    break
            sf.write(str(f), best[1], sr)

    # join: lead-in, takes, pauses, tail
    chunks, manifest, t = [], [], LEAD
    tempo = float(VOICE.get("tempo", 1.0))  # != 1 stretches the read (pitch kept)
    for idx, (li, si, text, f) in enumerate(jobs):
        if abs(tempo - 1.0) > 1e-3:
            slow = f.with_name(f.stem + f"_t{tempo:.3f}.wav")
            if not slow.exists():
                subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(f), "-af", f"rubberband=tempo={tempo}:pitchq=quality", str(slow)], check=True)
            f = slow
        a, sr = sf.read(str(f), dtype="float32")
        if not chunks:
            chunks.append(np.zeros(int(LEAD * sr), np.float32))
        chunks.append(a)
        manifest.append({"line": li + 1, "sentence": si + 1, "text": text, "start": round(t, 3), "end": round(t + len(a) / sr, 3)})
        t += len(a) / sr
        last = idx + 1 == len(jobs)
        gap = TAIL if last else (LINE_GAP if jobs[idx + 1][0] != li else SENT_GAP)
        chunks.append(np.zeros(int(gap * sr), np.float32))
        t += gap
    audio = np.concatenate(chunks)
    audio = audio / (np.abs(audio).max() + 1e-9) * 0.89
    out = EP / "audio" / "voiceover.wav"
    out.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(out), audio, sr)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(out), "-ar", "44100", "-ac", "1", "-b:a", "192k", str(EP / "audio" / "voiceover.mp3")], check=True)
    (EP / "work" / "vo").mkdir(parents=True, exist_ok=True)
    (EP / "work" / "vo" / "manifest.json").write_text(json.dumps(manifest, indent=1), encoding="utf-8")
    print(f"wrote {out} ({len(audio) / sr:.2f}s)", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
