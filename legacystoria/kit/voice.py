"""Make the narration: one take per line, performed (kit/performance.py), checked by ear-proxy and levelled.

    .venv/bin/python kit/voice.py <ep> [--redo line,line] [--no-check]
Writes work/<ep>/takes/<line>-<key>.wav (the takes, cached by text and settings), work/<ep>/vo.wav (48 kHz) and
work/<ep>/vo.json (per line: times, speaker, delivery, pauses, loudness and what Whisper heard).

"voice": {"engine": "zonos"}: a take that loses or changes words is recorded again with another seed (up to TRIES,
the closest one is kept), pauses after "...", "?", "!" and "।" inside a line are widened, and every voice is levelled
to the same loudness. "engine": "kokoro" is the old flat voice, kept as the fallback."""
import argparse, hashlib, json, re, subprocess
from fractions import Fraction

import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from scipy.signal import resample_poly

import performance as P
from common import ROOT, load_episode, wer, words
from tts import HINDI_FIXES, REFS, THREADS, synth, trim

SR = 48000
TAKE_LUFS = -18.0
TRIES = 4
MAX_PAUSE = 0.6  # the longest silence inside a line
ENGINE_VERSION = "zonos3-mini-ptq-cfg15-1"  # change to re-record every cached take


def resample(x: np.ndarray, sr: int, to: int = SR) -> np.ndarray:
    f = Fraction(to, sr).limit_denominator(1000)
    return resample_poly(x, f.numerator, f.denominator).astype(np.float32) if sr != to else x


def loudness(x: np.ndarray, sr: int) -> float:
    if len(x) >= int(0.45 * sr):
        return float(pyln.Meter(sr).integrated_loudness(x.astype(np.float64)))
    return float(20 * np.log10(np.sqrt(np.mean(x.astype(np.float64) ** 2)) + 1e-9) - 0.7)


def level(x: np.ndarray, sr: int, target: float = TAKE_LUFS) -> np.ndarray:
    """Every line and voice equally loud; peaks above 0.7 are rounded off softly instead of turning the line down."""
    y = x * 10 ** ((target - loudness(x, sr)) / 20)
    over = np.abs(y) > 0.7
    y[over] = np.sign(y[over]) * (0.7 + 0.28 * np.tanh((np.abs(y[over]) - 0.7) / 0.28))
    return y.astype(np.float32)


def pause_marks(say: str) -> list[tuple[int, float]]:
    """(index of the word, pause) for punctuation inside the line that calls for a breath."""
    marks, i = [], -1
    for tok in say.split():
        i += len(words(tok))
        m = re.search(r"(\.\.\.|…|[?!।])[\"'”’)]*$", tok)
        if m and i >= 0:
            marks.append((i, P.INNER_PAUSE[m.group(1)]))
    return [(k, p) for k, p in marks if k < len(words(say)) - 1]


def quiet_span(x: np.ndarray, sr: int, at: int) -> float:
    """Length in seconds of the silence (35 dB under the peak) around sample `at`."""
    floor = 10 ** (-35 / 20) * np.max(np.abs(x))
    hop = int(sr * 0.01)
    loud = lambda j: np.sqrt(np.mean(x[max(0, j):j + hop] ** 2) + 1e-12) > floor
    a = b = at
    while a - hop > 0 and not loud(a - hop):
        a -= hop
    while b + hop < len(x) and not loud(b):
        b += hop
    return (b - a) / sr


def cap_silences(x: np.ndarray, sr: int, longest: float = MAX_PAUSE) -> np.ndarray:
    """A breath, not dead air: silences inside a take longer than `longest` are cut down to it."""
    floor = 10 ** (-40 / 20) * np.max(np.abs(x))
    hop = int(sr * 0.01)
    quiet = [np.sqrt(np.mean(x[i:i + hop] ** 2) + 1e-12) < floor for i in range(0, len(x) - hop, hop)]
    keep = np.ones(len(x), bool)
    start = None
    for i, q in enumerate(quiet + [False]):
        if q and start is None:
            start = i
        elif not q and start is not None:
            if start > 0 and i < len(quiet):  # inside the take, not its edges
                extra = (i - start) * hop - int(longest * sr)
                if extra > 0:
                    mid = (start + i) * hop // 2
                    keep[mid - extra // 2: mid + extra - extra // 2] = False
            start = None
    return x[keep]


def stretch(x: np.ndarray, sr: int, speed: float) -> np.ndarray:
    """Faster or slower at the same pitch (ffmpeg's rubberband)."""
    if abs(speed - 1.0) < 0.005:
        return x
    out = subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "f32le", "-ar", str(sr), "-ac", "1", "-i", "-", "-af",
                          f"rubberband=tempo={speed:.3f}", "-f", "f32le", "-"], input=x.astype(np.float32).tobytes(),
                         capture_output=True, check=True).stdout
    return np.frombuffer(out, np.float32).copy()


def widen_pauses(x: np.ndarray, sr: int, say: str, path: str, aligner) -> np.ndarray:
    """Make the breaths real: at each mark, silence is added at the quietest point between the two words."""
    marks = pause_marks(say)
    if not marks:
        return x
    times = aligner.align_words(path, say)
    hop = int(sr * 0.01)
    for k, target in reversed(marks):
        a = int(max(0.0, times[k][2] - 0.03) * sr)
        b = int(min(len(x) / sr, max(times[k + 1][1] + 0.03, times[k][2] + 0.02)) * sr)
        spots = range(a, max(a + 1, b - hop), hop)
        at = min(spots, key=lambda j: float(np.mean(x[j:j + hop] ** 2))) + hop // 2
        add = target - quiet_span(x, sr, at)
        if add > 0.03:
            n = int(0.006 * sr)
            left, right = x[:at].copy(), x[at:].copy()
            left[-n:] *= np.linspace(1, 0, n)[-len(left[-n:]):]
            right[:n] *= np.linspace(0, 1, n)[: len(right[:n])]
            x = np.concatenate([left, np.zeros(int(add * sr), x.dtype), right])
    return x


class Ears:
    """Whisper (large-v3-turbo, Hindi) as the ear: what each take really says. Takes share 28 s windows (one encoder
    pass each, the slow part on a busy CPU); every word goes to the take it was heard in."""

    GAP = 1.0

    def __init__(self):
        from faster_whisper import WhisperModel

        self.model = WhisperModel("large-v3-turbo", device="cpu", compute_type="int8", cpu_threads=THREADS)

    def __call__(self, takes: list[tuple[np.ndarray, int]]) -> list[str]:
        wavs = [resample(x, sr, 16000) for x, sr in takes]
        heard = [""] * len(wavs)
        groups, size = [[]], 0.0
        for i, w in enumerate(wavs):
            if groups[-1] and size + len(w) / 16000 + self.GAP > 28.0:
                groups.append([])
                size = 0.0
            groups[-1].append(i)
            size += len(w) / 16000 + self.GAP
        for group in groups:
            parts, spans, t = [], [], 0.0
            for i in group:
                spans.append((t, t + len(wavs[i]) / 16000))
                parts += [wavs[i], np.zeros(int(self.GAP * 16000), np.float32)]
                t = spans[-1][1] + self.GAP
            segs, _ = self.model.transcribe(np.concatenate(parts), language="hi", beam_size=5, temperature=0.0,
                                            condition_on_previous_text=False, word_timestamps=True)
            for seg in segs:
                for word in seg.words or []:
                    mid = (word.start + word.end) / 2
                    k = min(range(len(spans)), key=lambda k: max(spans[k][0] - mid, 0.0, mid - spans[k][1]))
                    heard[group[k]] += word.word
        return [h.strip() for h in heard]


def settings_of(perf: P.Perf, soften: float = 0.0) -> dict:
    """The take's settings; `soften` 0..1 tones the delivery down toward the plain voice (clearer words)."""
    base = perf.voice.controls
    controls = {k: round(base.get(k, 0.0) + (v - base.get(k, 0.0)) * (1 - soften), 2) for k, v in perf.controls.items()}
    return {"speaker": perf.speaker, "ref": perf.voice.ref, "controls": {k: v for k, v in controls.items() if v},
            "spans": perf.spans if soften < 1 else [], "room": perf.voice.room}


# per retry: how much the delivery is toned down (a new seed each time)
SOFTEN = (0.0, 0.0, 0.5, 1.0)


def take_paths(line: dict, perf: P.Perf, takes):
    emb = REFS / f"{perf.voice.ref}.npy"
    ref_hash = hashlib.sha1(emb.read_bytes()).hexdigest()[:8] if emb.exists() else ""
    key_parts = [ENGINE_VERSION, line["say"], settings_of(perf), perf.seed, ref_hash, pause_marks(line["say"]), TAKE_LUFS]
    key = hashlib.sha1(json.dumps(key_parts, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:12]
    return takes / f"{line['id']}-{key}.wav", takes / f"{line['id']}-{key}.json"


def record_all(jobs: list, takes, redo: set, check: bool, numbers: dict | None, max_pause: float = MAX_PAUSE) -> dict:
    """The performed takes of all lines: cached ones are kept; new ones are checked together, and a line that lost words
    is recorded again with another seed (up to TRIES rounds), keeping the closest take. A new speed or max_pause only
    reworks the kept recordings."""
    done, todo = {}, []
    for line, perf in jobs:
        path, meta = take_paths(line, perf, takes)
        shaped = {"speed": perf.speed, "max_pause": max_pause}
        info = json.loads(meta.read_text(encoding="utf-8")) if meta.exists() else None
        if (path.exists() and info and line["id"] not in redo
                and shaped == {"speed": info.get("speed", 1.0), "max_pause": info.get("max_pause", MAX_PAUSE)}):
            x, sr = sf.read(path, dtype="float32")
            done[line["id"]] = (x, sr, path, info)
        else:
            n = len(words(line["say"]))
            todo.append({"line": line, "perf": perf, "path": path, "meta": meta, "n": n,
                         "allowed": int(0.2 * n), "best": None})  # spelling noise only in long lines
    pending, ears = list(todo), None
    for attempt in range(TRIES if check else 1):
        if not pending:
            break
        for job in pending:
            line, perf = job["line"], job["perf"]
            seed = perf.seed + 101 * attempt + (1000 if line["id"] in redo else 0)
            cand = job["path"].with_name(f"{job['path'].stem}-s{seed}.wav")  # every take is kept, so reruns are cheap
            if cand.exists():
                x, sr = sf.read(cand, dtype="float32")
            else:
                x, sr = synth(line["say"], "zonos", seed=seed, **settings_of(perf, SOFTEN[attempt]))
                x = cap_silences(trim(x, sr, floor_db=-42.0), sr)
                sf.write(cand, x, sr, subtype="FLOAT")
                print(f"  {line['id']:8s} take {attempt + 1} ({perf.speaker}, {perf.delivery})", flush=True)
            job["cand"] = (x, sr, seed)
            job["heard_file"] = cand.with_suffix(".txt")
        if check:
            unheard = [job for job in pending if not job["heard_file"].exists()]
            if unheard:
                ears = ears or Ears()
                for job, h in zip(unheard, ears([job["cand"][:2] for job in unheard])):
                    say = job["line"]["say"]
                    if wer(say, h, numbers) * job["n"] > job["allowed"] + 0.5 and len(unheard) > 1:
                        alone = ears([job["cand"][:2]])[0]  # shared windows can skip or move words: hear it alone
                        h = alone if wer(say, alone, numbers) < wer(say, h, numbers) else h
                    job["heard_file"].write_text(h, encoding="utf-8")
        for job in pending:
            say = job["line"]["say"]
            h = job["heard_file"].read_text(encoding="utf-8") if check else ""
            errors = round(wer(say, h, numbers) * job["n"]) if check else 0
            x, sr, _ = job["cand"]
            if len(x) / sr > 1.6 * (len(say) / 9 + 2.5):  # ran on far past the words
                errors = max(errors, job["n"])
            if job["best"] is None or errors < job["best"][0]:
                job["best"] = (errors, h, *job["cand"])
            if errors > job["allowed"]:
                print(f"  {job['line']['id']}: {errors} words lost, heard: {h}", flush=True)
        pending = [job for job in pending if job["best"][0] > job["allowed"]]
    aligner = None
    for job in todo:
        errors, heard, x, sr, seed = job["best"]
        line, path, speed = job["line"], job["path"], job["perf"].speed
        x = stretch(cap_silences(x, sr, max_pause), sr, speed)
        if pause_marks(line["say"]):
            if aligner is None:
                from align import Aligner

                aligner = Aligner()
            sf.write(path, x, sr, subtype="FLOAT")
            x = widen_pauses(x, sr, line["say"], str(path), aligner)
        x = level(x, sr)
        sf.write(path, x, sr, subtype="FLOAT")
        info = {"seed": seed, "wer": round(errors / max(1, job["n"]), 3), "heard": heard, "lufs": round(loudness(x, sr), 1)}
        if speed != 1.0 or max_pause != MAX_PAUSE:
            info.update(speed=speed, max_pause=max_pause)
        job["meta"].write_text(json.dumps(info, ensure_ascii=False), encoding="utf-8")
        done[line["id"]] = (x, sr, path, info)
    return done


def old_take(ep: dict, line: dict, takes, redo: bool):
    """The old Kokoro take, exactly as before."""
    voice = ep["voice"]
    own = {**{k: v for k, v in voice.items() if k != "engine"}, **line.get("voice", {})}
    pronounce = ep.get("pronounce", {})  # episode-specific IPA fixes for names espeak gets wrong
    fixes = {w: p for w, p in pronounce.items() if w in line["say"]}
    if fixes:
        own["pronounce"] = fixes
    shared = {w: p for w, p in HINDI_FIXES.items() if w in line["say"]}  # re-record when a series-wide fix changes
    key_parts = ["kokoro", own, line["say"], *([shared] if shared else [])]
    key = hashlib.sha1(json.dumps(key_parts, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:12]
    path = takes / f"{line['id']}-{key}.wav"
    if not path.exists() or redo:
        x, sr = synth(line["say"], "kokoro", **own)
        sf.write(path, trim(x, sr), sr, subtype="FLOAT")
    x, sr = sf.read(path, dtype="float32")
    return x / (np.max(np.abs(x)) + 1e-9) * 0.89, sr, path


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("episode")
    ap.add_argument("--redo", default="", help="comma-separated line ids to record again with new seeds")
    ap.add_argument("--no-check", action="store_true", help="skip the Whisper check (drafts only)")
    a = ap.parse_args()
    d, ep = load_episode(a.episode)
    engine = ep.get("voice", {}).get("engine", "zonos")
    work = ROOT / "work" / ep["id"]
    takes = work / "takes"
    takes.mkdir(parents=True, exist_ok=True)
    lead, gap, tail = ep.get("lead", 0.3), ep.get("gap", 0.16), ep.get("tail", 1.3)
    redo = {x for x in a.redo.split(",") if x}
    perfs, performed = {}, {}
    if engine != "kokoro":
        speaker = None
        for line in ep["lines"]:
            perfs[line["id"]] = P.resolve(ep, line, speaker)
            speaker = perfs[line["id"]].speaker
        max_pause = min(MAX_PAUSE, max(0.2, float(ep.get("voice", {}).get("max_pause", MAX_PAUSE))))
        performed = record_all([(l, perfs[l["id"]]) for l in ep["lines"]], takes, redo, not a.no_check, ep.get("numbers"),
                               max_pause)
    parts, manifest, t = [np.zeros(int(lead * SR), np.float32)], [], lead
    for i, line in enumerate(ep["lines"]):
        entry: dict = {"id": line["id"]}
        if engine == "kokoro":
            x, sr, path = old_take(ep, line, takes, line["id"] in redo)
            before, after = 0.0, line.get("pause_after", gap)
        else:
            perf = perfs[line["id"]]
            x, sr, path, info = performed[line["id"]]
            before, after = perf.pause_before if i else 0.0, perf.pause_after
            entry.update(speaker=perf.speaker, delivery=perf.delivery, defaulted=perf.defaulted, **info)
        if before:
            parts.append(np.zeros(int(before * SR), np.float32))
            t += before
        x = resample(x, sr)
        parts.append(x)
        entry.update(take=str(path), start=round(t, 4), end=round(t + len(x) / SR, 4), pause_before=before, pause_after=after)
        manifest.append(entry)
        t += len(x) / SR
        parts.append(np.zeros(int(after * SR), np.float32))
        t += after
        print(f"{line['id']:8s} {entry['start']:6.2f}-{entry['end']:6.2f}  {entry.get('speaker', '')} "
              f"{entry.get('delivery', '')}  {'wer %.2f' % entry['wer'] if 'wer' in entry else ''}", flush=True)
    parts.append(np.zeros(int(tail * SR), np.float32))
    vo = np.concatenate(parts)
    sf.write(work / "vo.wav", vo, SR, subtype="PCM_24")
    (work / "vo.json").write_text(json.dumps({"duration": round(len(vo) / SR, 4), "engine": engine, "lines": manifest},
                                             ensure_ascii=False, indent=1), encoding="utf-8")
    spoken = sum(len(words(l["say"])) for l in ep["lines"])
    speech = sum(m["end"] - m["start"] for m in manifest)
    print(f"total {len(vo) / SR:.2f}s, {spoken / speech:.2f} words/s")


if __name__ == "__main__":
    main()
