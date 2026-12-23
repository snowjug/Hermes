"""Check the narration without ears: Whisper (large-v3-turbo, Hindi) writes down each take, or list the phonemes.

    .venv/bin/python kit/listen.py <ep>                 word error rate and what Whisper heard, per line
    .venv/bin/python kit/listen.py <ep> --lines a,b     only those lines
    .venv/bin/python kit/listen.py <ep> --phonemes      espeak phonemes of every word (fixes go in tts.HINDI_FIXES)
    .venv/bin/python kit/listen.py <ep> --try "जसवंत सिंह रावत।" --pron '{}' --pron '{"जसवंत": "ɟˈʌsʋənt"}'
                                                        A/B a sentence with IPA fixes before putting them in episode.json

Read it with judgement: Whisper writes numbers as digits and often confuses सात/साथ or drops a nasal; a wrong name or a
missing word is what matters. Whisper varies between runs on borderline words."""
import argparse, json, re, tempfile

from common import ROOT, load_episode, wer, words


def phonemes(ep: dict) -> None:
    from tts import _kokoro, HINDI_FIXES

    tok = _kokoro().tokenizer
    seen: list[str] = []
    for line in ep["lines"]:
        for w in re.findall(r"[^\s,।.!?…—\"'“”-]+", line["say"]):
            if w not in seen:
                seen.append(w)
    fixed = {**HINDI_FIXES, **ep.get("pronounce", {})}
    for w in seen:
        print(f"{w:18s} {fixed.get(w, tok.phonemize(w, lang='hi'))}" + ("   (fixed)" if w in fixed else ""))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("episode")
    ap.add_argument("--lines", default="")
    ap.add_argument("--phonemes", action="store_true")
    ap.add_argument("--try", dest="tries", action="append", default=[], help="a sentence to say and transcribe (repeatable)")
    ap.add_argument("--pron", action="append", default=[], help='JSON {"word": "IPA"} to compare on each --try sentence (kokoro)')
    ap.add_argument("--speaker", help="zonos: the character for --try (kit/performance.py CAST)")
    ap.add_argument("--delivery", help="zonos: the delivery for --try")
    ap.add_argument("--seed", type=int, default=1, help="zonos: the take for --try")
    a = ap.parse_args()
    _, ep = load_episode(a.episode)
    if a.phonemes:
        phonemes(ep)
        return
    from faster_whisper import WhisperModel

    model = WhisperModel("large-v3-turbo", device="cpu", compute_type="int8", cpu_threads=4)

    def heard(path: str) -> str:
        segs, _ = model.transcribe(path, language="hi", beam_size=5, temperature=0.0, condition_on_previous_text=False)
        return " ".join(s.text.strip() for s in segs)

    if a.tries:
        import soundfile as sf
        import performance as P
        from tts import synth

        engine = ep.get("voice", {}).get("engine", "zonos")
        for text in a.tries:
            print("==", text)
            for pron in a.pron or ["{}"]:
                if engine == "kokoro":
                    voice = {k: v for k, v in ep["voice"].items() if k != "engine"}
                    x, sr = synth(text, engine, pronounce={**ep.get("pronounce", {}), **json.loads(pron)}, **voice)
                else:  # --pron is Kokoro only: with zonos, reword "say" instead
                    line = {"id": "try", "say": text, "speaker": a.speaker or P.narrator(ep), "delivery": a.delivery}
                    p = P.resolve(ep, {k: v for k, v in line.items() if v}, None)
                    x, sr = synth(text, engine, speaker=p.speaker, ref=p.voice.ref, controls=p.controls, seed=a.seed)
                with tempfile.NamedTemporaryFile(suffix=".wav") as f:
                    sf.write(f.name, x, sr)
                    got = heard(f.name)
                print(f"  {pron}\n      wer {wer(text, got, ep.get('numbers')):.2f}  {got}", flush=True)
        return

    say = {l["id"]: l["say"] for l in ep["lines"]}
    takes = json.loads((ROOT / "work" / ep["id"] / "vo.json").read_text(encoding="utf-8"))["lines"]
    only = set(a.lines.split(",")) if a.lines else set(say)
    total, n = 0.0, 0
    for t in takes:
        if t["id"] not in only:
            continue
        got = heard(t["take"])
        score = wer(say[t["id"]], got, ep.get("numbers"))
        total, n = total + score, n + 1
        print(f"{t['id']:10s} wer {score:.2f}  heard: {got}\n{'':10s}           said:  {' '.join(words(say[t['id']]))}", flush=True)
    print(f"mean wer {total / max(1, n):.2f} over {n} lines")


if __name__ == "__main__":
    main()
