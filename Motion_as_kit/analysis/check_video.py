"""Sanity checks on a rendered video before it goes out.

- every 0.5 s: a frame must not be the engine's error fill (dark red) or flat black;
- every frame: no run of 3 or more flat mid-grey frames (a flash that washed the picture out);
- the audio and video streams must have the same length (within 0.1 s);
- writes a contact sheet (out/check_sheet.png) to look at.

    python analysis/check_video.py out/final.mp4
"""
import json, subprocess, sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent


def probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,duration,width,height,r_frame_rate",
                          "-of", "json", str(path)], capture_output=True, text=True, check=True).stdout
    return json.loads(out)["streams"]


def washed_frames(path, fps):
    """runs of flat frames that show no picture: 3 or more flat mid-grey ones (a post flash that ate the picture, MISTAKES M67; black, a white flash and a dark sky are not mid-grey),
    or flat dark ones for 0.4 s or more (a ground drawn before its content, a canvas the renderer blanked: M121, M139; no approved final had one)."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-vf", "scale=96:54", "-f", "rawvideo", "-pix_fmt", "gray", "-"],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.uint8).reshape(-1, 96 * 54).astype(np.float32)
    std, mean, n, out = x.std(axis=1), x.mean(axis=1), len(x), []
    for bad, least, what in (((std < 6) & (mean > 45) & (mean < 210), 3, "flat grey frames (a washed-out picture)"),
                             ((std < 4) & (mean <= 45), max(3, round(0.4 * fps)), "flat dark frames (an empty picture)")):
        i = 0
        while i < n:
            j = i
            while bad[i] and j + 1 < n and bad[j + 1]:
                j += 1
            if bad[i] and j - i + 1 >= least and i >= fps and j < n - fps:
                out.append(f"t={i / fps:.2f}s: {j - i + 1} {what}")
            i = j + 1
    return out


def main():
    path = Path(sys.argv[1])
    streams = probe(path)
    for s in streams:
        print(s)
    durs = [float(s["duration"]) for s in streams if "duration" in s]
    problems = []
    if len(durs) >= 2 and abs(durs[0] - durs[1]) > 0.1:
        problems.append(f"stream lengths differ: {durs}")
    w, h = 160, 90
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-vf", f"fps=2,scale={w}:{h}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                         capture_output=True, check=True).stdout
    frames = np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3).astype(np.float32)
    for i, f in enumerate(frames):
        r, g, b = f[..., 0].mean(), f[..., 1].mean(), f[..., 2].mean()
        red_px = ((f[..., 0] > 40) & (f[..., 0] > 3 * f[..., 1]) & (f[..., 0] > 3 * f[..., 2])).mean()
        if red_px > 0.6:
            problems.append(f"t={i / 2:.1f}s looks like the error fill (red {red_px:.0%})")
        if max(r, g, b) < 3 and 0 < i < len(frames) - 1:
            problems.append(f"t={i / 2:.1f}s is black")
    rate = next((s.get("r_frame_rate") for s in streams if s.get("codec_type") == "video"), None) or "30/1"
    num, den = (int(v) for v in rate.split("/"))
    problems += washed_frames(path, round(num / den))
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(path), "-vf", "fps=1/3,scale=480:-1,tile=6x5", "-frames:v", "1",
                    str(ROOT / "out" / "check_sheet.png")], check=True)
    print(f"{len(frames)} frames checked; sheet: out/check_sheet.png")
    print("PROBLEMS:\n" + "\n".join(problems) if problems else "no problems found")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
