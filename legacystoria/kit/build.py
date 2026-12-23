"""Build an episode end to end:  .venv/bin/python kit/build.py <ep> [--from render]

    voice   narration takes (engine/voice from episode.json)          work/<ep>/vo.wav
    align   word timings by forced alignment (ONNX model)             work/<ep>/timeline.json
    plan    scene and sound-effect times from scenes.js               work/<ep>/scenes.json, cues.json
    music   the original score, arranged to the scenes                work/<ep>/music.wav
    sfx     sparse effects on the cue sheet                           work/<ep>/sfx.wav
    mix     voice + ducked music + effects, and a no-music master     work/<ep>/mix.wav, mix_nomusic.wav
    render  all frames (at most 4 workers, run under nice)            work/<ep>/video.mp4
    mux     final.mp4 (with music) and final_nomusic.mp4              work/<ep>/
    srt     Hindi (Devanagari) subtitles                              work/<ep>/captions.hi.srt
    thumb   the episode's thumbnail()                                 work/<ep>/thumbnail.jpg
    check   loudness, true peak, duration 50-58 s, size and the style v3 limits (see style())   work/<ep>/check.json"""
import argparse, json, re, shutil, subprocess, sys, time

from common import ROOT, load_episode

STEPS = ["voice", "align", "plan", "music", "sfx", "mix", "render", "mux", "srt", "thumb", "check"]
PY = str(ROOT / ".venv" / "bin" / "python")


def run(*cmd: str) -> None:
    print("$", " ".join(cmd), flush=True)
    subprocess.run(["nice", "-n", "10", *cmd], check=True, cwd=ROOT)


def mux(work, audio: str, out: str) -> None:
    run("ffmpeg", "-y", "-loglevel", "error", "-i", str(work / "video.mp4"), "-i", str(work / audio), "-map", "0:v:0", "-map", "1:a:0",
        "-c:v", "copy", "-c:a", "aac", "-b:a", "320k", "-ar", "48000", "-shortest", "-movflags", "+faststart", str(work / out))


def style(work, ep: dict) -> dict:
    """Style v3 (addendum 4: "Batra, only slightly calmer") with the owner's 23 Dec rules for voice, mix and captions:
    each limit with what was measured; "ok" if none is broken."""
    read = lambda name: json.loads((work / name).read_text(encoding="utf-8"))
    vo, scenes, pages, cues = read("vo.json"), read("scenes.json"), read("pages.json"), read("sfx_cues.json")
    texts, mix = read("texts.json"), read("mix_report.json")
    spoken = sum(len(re.findall(r"[^\s,।.!?…—]+", l["say"])) for l in ep["lines"])
    rate = spoken / sum(l["end"] - l["start"] for l in vo["lines"])
    lengths = [f"{s[0]} {s[2] - s[1]:.1f}s" for s in scenes if not 2.45 <= s[2] - s[1] <= 4.55]
    years = [t for t in texts if t["px"] > 100 and re.fullmatch(r"\d{4}", t["text"])]
    giants = [f"{t['scene']}: '{t['text']}' {t['px']}px" for t in texts if t["px"] > 100 and t not in years]
    music, fx = mix.get("music_under_voice_db"), mix.get("sfx_under_voice_db")
    frozen = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(work / "final.mp4"), "-map", "0:v:0",
                             "-vf", "freezedetect=n=-45dB:d=2", "-f", "null", "-"], capture_output=True, text=True, check=True).stderr
    broken = voice_rules(vo, ep) + caption_rules(pages) + music_rules(music)
    if not 2.5 <= rate <= 2.95:
        broken.append(f"narration {rate:.2f} words/s (2.5 to 2.95): change \"pace\" or words")
    if not 50 <= vo["duration"] <= 58:
        broken.append(f"{vo['duration']:.1f}s long (50 to 58)")
    if not 15 <= len(scenes) <= 17:
        broken.append(f"{len(scenes)} scenes (15 to 17)")
    if lengths:
        broken.append(f"scenes outside 2.5-4.5 s: {', '.join(lengths)}")
    if giants or len(years) > 1:
        broken.append(f"giant text over scenes (a year once, nothing else above 100 px): {', '.join(giants) or years}")
    if not 20 <= len(cues) <= 28:
        broken.append(f"{len(cues)} sound effects (20 to 28, each matching the picture)")
    if not cues or min(c["t"] for c in cues) > 1.0:
        broken.append("no sound in the first second")
    if not isinstance(fx, list) or fx[0] < 7.5 or fx[1] > 12.5:
        broken.append(f"effects {fx} dB under the voice (8 to 12)")
    if "freeze_start" in frozen:
        broken.append(f"a still picture for more than 2 s: {', '.join(re.findall(r'freeze_start: ([\d.]+)', frozen))} s")
    return {"words_per_s": round(rate, 2), "duration": vo["duration"], "scenes": len(scenes), "sfx": len(cues),
            "sfx_under_voice_db": fx, "music_under_voice_db": music, "broken": broken, "ok": not broken}


def voice_rules(vo: dict, ep: dict) -> list[str]:
    """A performance: the designed voices, a speaker and delivery on every line, every word heard, one loudness."""
    if vo.get("engine", "kokoro") == "kokoro":
        return [] if ep.get("voice", {}).get("fallback") else \
            ['voice: the old flat voice; set "voice": {"engine": "zonos"} (or "fallback": true if the new one is not ready)']
    out = []
    missing = [l["id"] for l in ep["lines"] if not (l.get("speaker") and l.get("delivery"))]
    if missing:
        out.append(f"voice: set speaker and delivery on lines {', '.join(missing)} (kit/performance.py)")
    lost = [f"{m['id']} ({m['wer']:.2f}: '{m['heard']}')" for m in vo["lines"] if m.get("wer", 0) > 0.34]
    if lost:
        out.append(f"voice: words lost, reword the line or voice.py --redo: {'; '.join(lost)}")
    loud = [m["lufs"] for m in vo["lines"] if m.get("lufs") is not None and m["end"] - m["start"] >= 1.0]
    if loud and max(loud) - min(loud) > 2.0:
        out.append(f"voice: lines from {min(loud)} to {max(loud)} LUFS (within 2 dB)")
    return out


def caption_rules(pages: list) -> list[str]:
    """Lower-middle (62-72 %), 56-64 px, two rows at most, 3-5 words held 1.2 s, never over a face."""
    bad = []
    for p in pages:
        why = [name for name, wrong in (
            ("words", not min(3, p.get("lineWords", 3)) <= p["words"] <= 5), ("rows", p["rows"] > 2),
            ("size", not 56 <= p["size"] <= 64), ("short", p["hold"] < 1.15),
            ("place", "y" not in p or not 1190 <= p["y"] <= 1382 or p["right"] > 950),
            ("covers a face: move the art up", p.get("cover", 1) > 0.02)) if wrong]
        if why:
            bad.append(f"{p['line']} @{p.get('start')}s '{p['text']}' ({', '.join(why)})")
    return [f"captions: {'; '.join(bad)}"] if bad else []


def music_rules(music: dict | None) -> list[str]:
    """Voice clearly on top: 0.8-4 kHz median 18 dB over the music (p10 12) while speaking, no melody in 1-4 kHz then,
    pauses 8 dB under the voice, and music still audible."""
    if not music or "speech_median" not in music:
        return ["music: no speech-band levels in mix_report.json: re-run from the mix step"]
    bad = []
    if music["speech_median"] < 18 or music["speech_p10"] < 12:
        bad.append(f"speech band only {music['speech_median']} dB median / {music['speech_p10']} p10 over the music (18 / 12)")
    if music.get("pauses") is not None and (music["pauses"] < 8 or music["speech_pauses"] < 8):
        bad.append(f"pauses: music {music['pauses']} dB (speech band {music['speech_pauses']}) under the voice (8 or more)")
    if music.get("melody_1_4k") is not None and music["melody_1_4k"] < 25:
        bad.append(f"melody in 1-4 kHz while speaking, only {music['melody_1_4k']} dB under the voice (25 or more)")
    if music["median"] > 22 or (music.get("pause_level") or 0) > 18:
        bad.append(f"music hardly audible: {music['median']} dB under speech, {music.get('pause_level')} dB in pauses")
    return [f"music: {'; '.join(bad)}"] if bad else []


def check(work, ep: dict) -> dict:
    report = {"style": style(work, ep)}
    for name in ("final.mp4", "final_nomusic.mp4"):
        path = work / name
        probe = json.loads(subprocess.run(["ffprobe", "-v", "error", "-print_format", "json", "-show_format", "-show_streams", str(path)],
                                          capture_output=True, text=True, check=True).stdout)
        video = next(s for s in probe["streams"] if s["codec_type"] == "video")
        ebur = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"],
                              capture_output=True, text=True, check=True).stderr
        summary = ebur[ebur.rfind("Summary:"):]
        lufs = float(summary.split("I:")[1].split("LUFS")[0])
        peak = float(summary.split("Peak:")[1].split("dBFS")[0])
        duration = float(probe["format"]["duration"])
        report[name] = {"duration": round(duration, 2), "size_mb": round(path.stat().st_size / 1e6, 1),
                        "video": f"{video['codec_name']} {video['width']}x{video['height']} {video['r_frame_rate']} {video.get('pix_fmt')}",
                        "lufs": lufs, "true_peak_dbtp": peak,
                        "ok": video["width"] == 1080 and video["height"] == 1920 and 50 <= duration <= 58.2 and abs(lufs + 14) <= 0.6 and peak <= -1.0}
    (work / "check.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
    print(json.dumps(report, indent=1))
    return report


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("episode")
    ap.add_argument("--from", dest="start", choices=STEPS, default="voice")
    ap.add_argument("--to", choices=STEPS, default="check")
    ap.add_argument("--workers", default="4")
    a = ap.parse_args()
    _, ep = load_episode(a.episode)
    work = ROOT / "work" / ep["id"]
    work.mkdir(parents=True, exist_ok=True)
    todo = STEPS[STEPS.index(a.start): STEPS.index(a.to) + 1]
    for step in todo:
        t0 = time.time()
        if step in ("voice", "align", "music", "sfx", "mix", "srt"):
            run(PY, f"kit/{step}.py", a.episode)
        elif step == "plan":
            run(PY, "kit/render.py", a.episode, "--still", "1")
        elif step == "render":
            run(PY, "kit/render.py", a.episode, "--workers", a.workers)
            shutil.rmtree(work / "segments", ignore_errors=True)  # already joined into video.mp4
        elif step == "mux":
            mux(work, "mix.wav", "final.mp4")
            mux(work, "mix_nomusic.wav", "final_nomusic.mp4")
        elif step == "thumb":
            run(PY, "kit/render.py", a.episode, "--thumb")
        elif step == "check":
            if not all(v["ok"] for v in check(work, ep).values()):
                sys.exit("check failed: see work/<ep>/check.json")
        print(f"-- {step} done in {time.time() - t0:.0f}s", flush=True)


if __name__ == "__main__":
    main()
