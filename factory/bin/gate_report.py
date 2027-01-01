#!/usr/bin/env python3
"""gate_report.py: the picture checks, the QA sheet and gates.json for final_gate.sh (run that, not this).

    gate_report.py freeze FILE OUT.json [--max 1.0]      freezedetect (n=-60dB, d=1.0) windows + mpdecimate motion stats of the picture
    gate_report.py sheet FILE OUT.jpg [--freeze F.json]  a labelled contact sheet: a frame every 1.5 s (Short: 10 columns of 108 px, video: 6 columns of 320 px)
    gate_report.py assemble EPISODE --logs DIR ...       reads the logs of the other gates, writes EPISODE/out/gates.json, prints the summary, exit 0 = all pass
"""
from __future__ import annotations

import argparse
import datetime
import json
import re
import subprocess
import sys
from pathlib import Path


def probe(path: str) -> dict:
    p = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,duration,nb_frames,r_frame_rate:format=duration",
                        "-of", "json", path], capture_output=True, text=True)
    d = json.loads(p.stdout)
    s, f = d["streams"][0], d.get("format", {})
    dur = float(s.get("duration") or f.get("duration") or 0)
    return dict(w=int(s["width"]), h=int(s["height"]), dur=dur, frames=int(s["nb_frames"]) if str(s.get("nb_frames", "")).isdigit() else int(round(dur * 30)))


# ------------------------------------------------------------------ freeze + motion
def cmd_freeze(a) -> int:
    info = probe(a.file)
    cmd = ["ffmpeg", "-hide_banner", "-nostats", "-i", a.file, "-an", "-vf", "freezedetect=n=-60dB:d=1.0,mpdecimate,showinfo", "-f", "null", "-"]
    p = subprocess.Popen(cmd, stderr=subprocess.PIPE, text=True, errors="replace")
    starts, durs, ends, kept = [], [], [], []
    for line in p.stderr:
        m = re.search(r"freezedetect.*freeze_(start|duration|end): ([\d.]+)", line)
        if m:
            {"start": starts, "duration": durs, "end": ends}[m.group(1)].append(float(m.group(2)))
            continue
        m = re.search(r"pts_time:([\d.]+)", line)
        if m:
            kept.append(float(m.group(1)))
    rc = p.wait()
    dur = info["dur"]
    freezes = []
    for i, s in enumerate(starts):
        e = ends[i] if i < len(ends) else dur  # a freeze that lasts to the end of the file
        d = durs[i] if i < len(durs) else max(0.0, dur - s)
        freezes.append(dict(start=round(s, 3), end=round(e, 3), duration=round(d, 3)))
    freezes = [w for w in freezes if w["duration"] >= a.max]
    # mpdecimate keeps a frame only when the picture changed (grain does not count): the gaps between kept frames are near-static stretches
    gaps, prev = [], 0.0
    for t in kept + [dur]:
        if t - prev >= 1.0:
            gaps.append(dict(start=round(prev, 3), end=round(t, 3), duration=round(t - prev, 3)))
        prev = t
    per_s = [0] * max(1, int(dur) + 1)
    for t in kept:
        per_s[min(int(t), len(per_s) - 1)] += 1
    per_s = per_s[: max(1, int(dur))]
    srt = sorted(per_s)
    motion = dict(kept_frames=len(kept), total_frames=info["frames"], changing_pct=round(100.0 * len(kept) / max(1, info["frames"]), 1),
                  changes_per_s_median=srt[len(srt) // 2], changes_per_s_p10=srt[len(srt) // 10], changes_per_s_min=srt[0],
                  longest_static_s=round(max([g["duration"] for g in gaps] + [0.0]), 2))
    out = dict(file=a.file, duration=round(dur, 3), freeze_max=a.max, freeze_windows=freezes, static_windows=gaps, motion=motion, ffmpeg_rc=rc)
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text(json.dumps(out, indent=1), encoding="utf-8")
    print(f"freezedetect n=-60dB d=1.0: {len(freezes)} window(s) of {a.max:g} s or more")
    for w in freezes:
        print(f"  frozen picture {w['start']:.2f} - {w['end']:.2f} s ({w['duration']:.2f} s)")
    print(f"mpdecimate: {motion['changing_pct']}% of the frames change the picture, median {motion['changes_per_s_median']} changing frames per second "
          f"(10th percentile {motion['changes_per_s_p10']}, minimum {motion['changes_per_s_min']}), longest near-static stretch {motion['longest_static_s']} s")
    for g in gaps:
        print(f"  near-static picture {g['start']:.2f} - {g['end']:.2f} s ({g['duration']:.2f} s)")
    return 0 if rc == 0 else 1


# ------------------------------------------------------------------ the QA sheet
def cmd_sheet(a) -> int:
    from PIL import Image, ImageDraw, ImageFont

    info = probe(a.file)
    short = info["h"] > info["w"]
    cols, cw = (10, 108) if short else (6, 320)
    ch = int(round(cw * info["h"] / info["w"]))
    step = 5.0 if info["dur"] > 200 else 1.5  # a long video at 1.5 s a frame would make a 12,000 px sheet nobody can read
    # the first frame AT each label time (fps=1/step keeps the last frame of each slot: a cell showed a frame about 0.75 s later than its label)
    cmd = ["ffmpeg", "-v", "error", "-i", a.file, "-an", "-vf", f"select='gte(t\\,selected_n*{step}-0.001)',scale={cw}:{ch}:flags=area", "-fps_mode", "passthrough",
           "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
    raw = subprocess.run(cmd, capture_output=True).stdout
    fsz = cw * ch * 3
    n = len(raw) // fsz
    if n == 0:
        print("sheet: no frames decoded", file=sys.stderr)
        return 1
    freezes = []
    if a.freeze and Path(a.freeze).is_file():
        freezes = json.loads(Path(a.freeze).read_text(encoding="utf-8")).get("freeze_windows", [])
    size = 11 if short else 13
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf", size)
    except OSError:
        font = ImageFont.load_default()
    lab, pad, head = size + 5, 3, size + 10
    rows = (n + cols - 1) // cols
    W, H = pad + cols * (cw + pad), head + pad + rows * (ch + lab + pad)
    sheet = Image.new("RGB", (W, H), (26, 26, 26))
    d = ImageDraw.Draw(sheet)
    d.text((pad + 2, 3), f"{a.label or Path(a.file).parent.parent.name}  {info['w']}x{info['h']}  {info['dur']:.1f} s  a frame every {step:g} s"
           + (f"   FROZEN: {', '.join('%.1f-%.1f s' % (w['start'], w['end']) for w in freezes)}" if freezes else ""), fill=(235, 235, 235), font=font)
    for i in range(n):
        t = i * step
        im = Image.frombytes("RGB", (cw, ch), raw[i * fsz: (i + 1) * fsz])
        x, y = pad + (i % cols) * (cw + pad), head + pad + (i // cols) * (ch + lab + pad)
        frozen = any(w["start"] - 0.05 <= t <= w["end"] + 0.05 for w in freezes)
        d.rectangle([x, y, x + cw - 1, y + lab - 1], fill=(120, 20, 20) if frozen else (44, 44, 44))
        d.text((x + 3, y + 2), f"{t:5.1f}s" + (" FROZEN" if frozen else ""), fill=(255, 255, 255), font=font)
        sheet.paste(im, (x, y + lab))
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    sheet.save(a.out, quality=85, optimize=True)
    print(f"sheet: {a.out} ({W}x{H}, {n} frames, {Path(a.out).stat().st_size / 1e3:.0f} kB)")
    return 0


# ------------------------------------------------------------------ gates.json
def last_json(path: Path) -> dict:
    if path.is_file():
        for line in reversed(path.read_text(encoding="utf-8", errors="replace").splitlines()):
            if line.startswith("{") and line.rstrip().endswith("}"):
                try:
                    return json.loads(line)
                except ValueError:
                    pass
    return {}


def cmd_assemble(a) -> int:
    ep, logs = Path(a.episode).resolve(), Path(a.logs)
    final = ep / "out" / "final.mp4"
    lint = json.loads((logs / "lint.json").read_text(encoding="utf-8")) if (logs / "lint.json").is_file() else {}
    audio_txt = (logs / "qa_audio.txt").read_text(encoding="utf-8", errors="replace") if (logs / "qa_audio.txt").is_file() else ""
    aj = last_json(logs / "qa_audio.txt")
    audio_fails = [ln[5:].strip() for ln in audio_txt.splitlines() if ln.startswith("FAIL")]
    vtxt = (logs / "check_video.txt").read_text(encoding="utf-8", errors="replace") if (logs / "check_video.txt").is_file() else ""
    problems = vtxt.split("PROBLEMS:", 1)[1].strip().splitlines() if "PROBLEMS:" in vtxt else []
    fz = json.loads((logs / "freeze.json").read_text(encoding="utf-8")) if (logs / "freeze.json").is_file() else {}
    craft = json.loads((logs / "craft.json").read_text(encoding="utf-8")) if (logs / "craft.json").is_file() else {}  # a Short's SHORT CRAFT check (lint_format.py --craft-only)
    have = final.is_file()
    lint_pass = bool(lint) and a.rc_lint == 0 and bool(lint.get("pass"))
    audio_ran = have and a.rc_audio is not None and a.rc_audio >= 0 and bool(aj)
    audio_pass = audio_ran and a.rc_audio == 0 and bool(aj.get("pass"))
    video_ran = have and a.rc_video is not None and a.rc_video >= 0
    video_pass = video_ran and a.rc_video == 0 and not problems
    freeze_ran = bool(fz) and fz.get("ffmpeg_rc") == 0
    freezes = fz.get("freeze_windows", [])
    freeze_pass = freeze_ran and not freezes
    whisper = aj.get("similarity")
    whisper_ran = whisper is not None
    full = whisper_ran and not a.quick
    craft_ran = bool(craft)
    craft_pass = (not craft_ran) or bool(craft.get("pass"))  # videos and old gate runs have no craft.json: nothing changes for them
    ok = lint_pass and audio_pass and video_pass and freeze_pass and full and craft_pass
    doc = {
        "episode": ep.name, "file": str(final), "kind": lint.get("kind"), "checked": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "lufs": aj.get("lufs"), "true_peak": aj.get("true_peak_db"), "lra": aj.get("lra"), "whisper": whisper, "silence_max": aj.get("silence_max_s"),
        "freeze_windows": freezes, "duration_v": lint.get("duration_v"), "duration_a": lint.get("duration_a"), "size_mb": lint.get("size_mb"),
        "lint": {"pass": lint_pass, "fails": lint.get("fails", []) if lint else ["lint_publish did not run"], "warns": lint.get("warns", []), "to_fill": lint.get("to_fill", [])},
        "audio": {"pass": audio_pass, "checks": aj.get("checks", {}), "fails": audio_fails, "voice_over_music_db": aj.get("voice_over_music_db")},
        "video_check": {"pass": video_pass, "problems": problems},
        "motion": fz.get("motion", {}), "static_windows": fz.get("static_windows", []), "quick": bool(a.quick), "pass": bool(ok),
    }
    if craft_ran:
        doc["short_craft"] = {"pass": craft_pass, "fails": craft.get("fails", []), "warns": craft.get("warns", []), "measured": craft.get("measured")}
    snd_checks = aj.get("checks", {})  # RUNBOOK section 18: the sound gates of qa_audio.py, named on their own in gates.json
    if audio_ran and ("sfx_density" in snd_checks or "voice>sfx" in snd_checks):
        doc["sound"] = {"sfx_density": snd_checks.get("sfx_density"), "voice>sfx": snd_checks.get("voice>sfx"), "sfx_audible": snd_checks.get("sfx_audible"), "voice>music": snd_checks.get("voice>music"), "drum_free": snd_checks.get("drum-free"), "music_licence": snd_checks.get("licence"), "measured": aj.get("sound")}
    (ep / "out" / "gates.json").write_text(json.dumps(doc, indent=1), encoding="utf-8")

    def row(name, passed, ran, text):
        print(f"  {name:<14}{('PASS' if passed else 'FAIL') if ran else 'NOT RUN':<8}{text}")

    kind = doc["kind"] or "?"
    print(f"\n==== GATES for {ep.name}: {kind}, {doc['duration_v'] if doc['duration_v'] is not None else '?'} s, {doc['size_mb'] if doc['size_mb'] is not None else '?'} MB ====")
    row("lint_publish", lint_pass, bool(lint), f"{len(doc['lint']['fails'])} fail(s), {len(doc['lint']['warns'])} warning(s), {len(doc['lint']['to_fill'])} to fill")
    for f in doc["lint"]["fails"]:
        print(f"      FAIL {f}")
    for w in doc["lint"]["warns"]:
        print(f"      warn {w}")
    for w in doc["lint"]["to_fill"]:
        print(f"      TO-FILL {w}")
    num = lambda v, n=1: "-" if v is None else f"{v:.{n}f}"
    row("audio", audio_pass, audio_ran, (f"{num(aj.get('lufs'), 2)} LUFS, true peak {num(aj.get('true_peak_db'), 2)} dBTP, LRA {num(aj.get('lra'))} LU, longest silence {num(aj.get('silence_max_s'), 2)} s, "
        f"whisper {num(whisper, 3)}" + ("" if whisper_ran else " (skipped)")) if audio_ran else "qa_audio did not produce a result (no final.mp4, a crash or a timeout: see out/gate_logs/qa_audio.txt)")
    for x in audio_fails:
        print(f"      FAIL {x}")
    if audio_ran and aj.get("checks", {}).get("voice>music") == "SKIP":
        print("      note: voice>music was not measured (no out/stems: sfx_mix.py writes them next to the mix); re-run the gate once they exist")
    sd = aj.get("sound") or {}
    for gate, text in (("voice>music", lambda d: (f"music {d['median']:.1f} dB under the voice (median), {d['p10']:.1f} dB (10th percentile)"
                                                   + ("" if d.get("pause") is None else f", {d['pause']:.1f} dB under it in the pauses")) if d else "not measured"),
                       ("sfx_density", lambda d: (f"{d['hits']} hits = {d['hits_per_min']:g} a minute ({d['kind']}), at most {d['max_in_window']} in {d['window_s']:g} s, {d['textures']} textures, "
                                                  f"micro sounds {100 * d['micro_share']:.0f} %") if d else "no cue list measured"),
                       ("voice>sfx", lambda d: (f"effects {d['median']:.1f} dB under the voice (median), {d['p10']:.1f} dB (10th percentile)" if d and d.get("median") is not None
                                               else "no effect audible under the voice" if d else "not measured")),
                       ("sfx_audible", lambda d: (f"{d['checked']} hits checked, {len(d['dead'])} silent, {len(d['quiet'])} quieter than {d['quiet_below_db']:g} dBFS"
                                                  + ("" if not d["dead"] else ": " + ", ".join(f"{x['name']}@{x['t']:.2f}s {x['peak_db']:.0f} dBFS" for x in d["dead"][:6]))
                                                  + ("" if not d.get("phone_fail") else "; bass-only opening/signature: " + ", ".join(f"{x['name']}@{x['t']:.2f}s" for x in d["phone_fail"][:4])) if d else "not measured"))):
        st = aj.get("checks", {}).get(gate) if audio_ran else None
        if st is None and audio_ran and gate not in ("sfx_audible", "voice>music"):
            print(f"  {gate:<14}NOT RUN  qa_audio.py of this kit version has no such check (RUNBOOK section 18)")
        elif st is not None:
            d = sd.get({"sfx_density": "sfx_density", "sfx_audible": "sfx_audible", "voice>music": "voice_over_music"}.get(gate, "voice_over_sfx"))
            row(gate, st == "PASS", st in ("PASS", "FAIL"), text(d) + ("" if st != "SKIP" else " (skipped: no episode folder / stems / measurement)"))
    row("check_video", video_pass, video_ran, ("no black or error frames, streams as long as each other" if video_pass else f"{len(problems)} problem(s)") if video_ran else "did not run (no final.mp4)")
    for x in problems:
        print(f"      {x}")
    m = doc["motion"]
    row("frozen frames", freeze_pass, freeze_ran, (f"{len(freezes)} freeze window(s) of {fz.get('freeze_max', 1.0):g} s or more" + (f"; {m.get('changing_pct')}% of frames change, longest near-static {m.get('longest_static_s')} s" if m else "")) if freeze_ran else "did not run (no final.mp4 or ffmpeg failed)")
    for w in freezes:
        print(f"      FAIL frozen picture {w['start']:.2f} - {w['end']:.2f} s ({w['duration']:.2f} s)")
    for g in doc["static_windows"]:
        if g["duration"] >= 1.5:
            print(f"      warn near-static picture {g['start']:.2f} - {g['end']:.2f} s ({g['duration']:.2f} s; mpdecimate: only grain or tiny motion)")
    if craft_ran:
        cm = craft.get("measured") or {}
        row("short_craft", craft_pass, True, (f"longest stretch without a new visual {cm.get('max_gap_s')} s ({cm.get('cuts')} cuts), longest silence {cm.get('max_silence_s')} s, hook motion {cm.get('hook_motion')}"
                                               if cm else "final.mp4 not measured") + f"; {len(craft.get('fails', []))} fail(s), {len(craft.get('warns', []))} warning(s)")
        for x in craft.get("fails", []):
            print(f"      FAIL {x}")
        for x in craft.get("warns", []):
            print(f"      warn {x}")
    if a.quick:
        print("  QUICK RUN: Whisper (and the sheet) skipped, so this is not a release gate: pass is false")
    print(f"  {'=> GATE PASS' if ok else '=> GATE FAIL'}   ({ep / 'out' / 'gates.json'})")
    return 0 if ok else 1


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("freeze")
    s.add_argument("file"), s.add_argument("out"), s.add_argument("--max", type=float, default=1.0)
    s = sub.add_parser("sheet")
    s.add_argument("file"), s.add_argument("out"), s.add_argument("--freeze"), s.add_argument("--label")
    s = sub.add_parser("assemble")
    s.add_argument("episode"), s.add_argument("--logs", required=True)
    s.add_argument("--rc-lint", type=int, default=-1), s.add_argument("--rc-audio", type=int, default=-1), s.add_argument("--rc-video", type=int, default=-1)
    s.add_argument("--quick", action="store_true")
    a = ap.parse_args()
    return {"freeze": cmd_freeze, "sheet": cmd_sheet, "assemble": cmd_assemble}[a.cmd](a)


if __name__ == "__main__":
    sys.exit(main())
