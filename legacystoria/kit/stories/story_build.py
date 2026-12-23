"""Build a story episode: kit/build.py's steps with the story voice, music, effects, renderer and limits.

    .venv/bin/python kit/stories/story_build.py <ep> [--from render] [--to check] [--workers 4]

Limits (owner, stories addendum 1, 23 Dec): narration 2.1 to 2.6 words/s (performed, with real pauses), 60 to 110 s,
a cut every 3 to 4 s on average (longer only on the question and the answer), 20 to 60 sound accents; voice, captions,
text size, effect and music levels and frozen pictures as for every episode. Soldier episodes keep kit/build.py's own
limits."""
import argparse
import json
import shutil
import sys
import time
from pathlib import Path

KIT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(KIT))
import build as base  # noqa: E402
from common import ROOT, load_episode  # noqa: E402

_soldier_style = base.style
SOLDIER_ONLY = ("narration", "s long (50", "scenes (15 to 17)", "scenes outside", "sound effects (20 to 28")
MINE = {"voice": "stories/story_voice.py", "music": "stories/story_music.py", "sfx": "stories/story_sfx.py", "mix": "stories/story_mix.py"}
LONG_PARTS = {"riddle", "drop"}


def story_style(work, ep: dict) -> dict:
    r = _soldier_style(work, ep)
    broken = [b for b in r["broken"] if not any(k in b for k in SOLDIER_ONLY)]
    scenes = json.loads((work / "scenes.json").read_text(encoding="utf-8"))
    if not 2.1 <= r["words_per_s"] <= 2.6:
        broken.append(f"narration {r['words_per_s']} words/s (2.1 to 2.6): change \"pace\" or words")
    if not 60 <= r["duration"] <= 110:
        broken.append(f"{r['duration']:.1f}s long (60 to 110)")
    odd = [f"{s[0]} {s[2] - s[1]:.1f}s" for s in scenes if not 1.7 <= s[2] - s[1] <= (7.0 if (len(s) > 3 and s[3] in LONG_PARTS) else 5.0)]
    if odd:
        broken.append(f"scenes outside 1.7-5 s (7 s for the question and answer): {', '.join(odd)}")
    mean = r["duration"] / len(scenes)
    if not 3.0 <= mean <= 4.2:
        broken.append(f"a cut every {mean:.1f}s on average (3 to 4 s)")
    if not 20 <= r["sfx"] <= 60:
        broken.append(f"{r['sfx']} sound accents (20 to 60, each matching the picture)")
    r["broken"], r["ok"] = broken, not broken
    return r


def check(work, ep: dict) -> bool:
    base.style = story_style
    report = base.check(work, ep)
    for name in ("final.mp4", "final_nomusic.mp4"):
        v = report[name]
        v["ok"] = "1080x1920" in v["video"] and 60 <= v["duration"] <= 110.2 and abs(v["lufs"] + 14) <= 0.6 and v["true_peak_dbtp"] <= -1.0
    (work / "check.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
    good = all(v["ok"] for v in report.values())
    print("story check:", "ok" if good else "BROKEN " + json.dumps(report["style"]["broken"], ensure_ascii=False))
    return good


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("episode")
    ap.add_argument("--from", dest="start", choices=base.STEPS, default="voice")
    ap.add_argument("--to", choices=base.STEPS, default="check")
    ap.add_argument("--workers", default="4")
    a = ap.parse_args()
    _, ep = load_episode(a.episode)
    if not ep.get("series"):
        sys.exit("story_build.py is for series episodes; soldiers use kit/build.py")
    work = ROOT / "work" / ep["id"]
    work.mkdir(parents=True, exist_ok=True)
    for step in base.STEPS[base.STEPS.index(a.start): base.STEPS.index(a.to) + 1]:
        t0 = time.time()
        if step in MINE:
            base.run(base.PY, f"kit/{MINE[step]}", a.episode)
        elif step in ("align", "srt"):
            base.run(base.PY, f"kit/{step}.py", a.episode)
        elif step == "plan":
            base.run(base.PY, "kit/stories/story_render.py", a.episode, "--still", "1")
        elif step == "render":
            base.run(base.PY, "kit/stories/story_render.py", a.episode, "--workers", a.workers)
            shutil.rmtree(work / "segments", ignore_errors=True)
        elif step == "mux":
            base.mux(work, "mix.wav", "final.mp4")
            base.mux(work, "mix_nomusic.wav", "final_nomusic.mp4")
        elif step == "thumb":
            base.run(base.PY, "kit/stories/story_render.py", a.episode, "--thumb")
        elif step == "check":
            if not check(work, ep):
                sys.exit("check failed: see work/<ep>/check.json")
        print(f"-- {step} done in {time.time() - t0:.0f}s", flush=True)


if __name__ == "__main__":
    main()
