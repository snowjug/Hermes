"""Flood / black check of a rendered file (analysis/check_video.py samples with ffmpeg fps=2 = t = k/2 + 0.2333 on a 30 fps file and scales to 160x90):
a frame with > 60 % red pixels (R > 40, R > 3G, R > 3B) or a flat black one (max channel mean < 3) fails the gate. This script prints the worst frames of EVERY frame of the file.

    ~/hermes-run/venv-media/bin/python episodes/2026-12-21-magnitude-short/tools/floodcheck.py work/draft10.mp4 [fps]
"""
import subprocess, sys
import numpy as np

path, fps = sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else 10.0
w, h = 160, 90
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vf", f"fps={fps},scale={w}:{h}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
fr = np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3).astype(np.float32)
red = np.array([((f[..., 0] > 40) & (f[..., 0] > 3 * f[..., 1]) & (f[..., 0] > 3 * f[..., 2])).mean() for f in fr])
dark = np.array([max(f[..., 0].mean(), f[..., 1].mean(), f[..., 2].mean()) for f in fr])
print(f"{len(fr)} frames at {fps} fps; max red fraction {red.max():.1%} at t={red.argmax() / fps:.2f}s; min channel mean {dark.min():.1f} at t={dark.argmin() / fps:.2f}s")
top = np.argsort(-red)[:6]
print("reddest:", ", ".join(f"{i / fps:.1f}s {red[i]:.0%}" for i in sorted(top)))
samp = [k * 0.5 + 0.2333 for k in range(int(len(fr) / fps / 0.5))]
bad = [(t, red[min(len(fr) - 1, int(round(t * fps)))]) for t in samp if red[min(len(fr) - 1, int(round(t * fps)))] > 0.5]
print("sampled instants above 50 % red:", bad or "none")
