#!/usr/bin/env python3
"""Find stepped (low frame rate) motion: part of the picture holds for several frames, then jumps.

usage: smooth_check.py VIDEO [OUTDIR]    prints the times and saves frame strips to OUTDIR; exit 1 if any
Caption and title bands are skipped (words pop in steps by design); whole-picture cuts are ignored.
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

TS, TJ = 0.8, 3.5  # mean grey-level change of a block: below TS the picture holds, above TJ it jumps


def probe(video):
    out = subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                                   "stream=width,height,avg_frame_rate", "-of", "json", video])
    s = json.loads(out)["streams"][0]
    num, den = map(int, s["avg_frame_rate"].split("/"))
    return s["width"], s["height"], num / den


def block_diffs(video, w, h, rows, cols):
    pipe = subprocess.Popen(["ffmpeg", "-nostdin", "-v", "error", "-i", video, "-vf", f"scale={w}:{h}:flags=area,format=gray",
                             "-fps_mode", "passthrough", "-f", "rawvideo", "-"], stdout=subprocess.PIPE)
    prev, diffs = None, []
    while len(buf := pipe.stdout.read(w * h)) == w * h:
        f = np.frombuffer(buf, np.uint8).reshape(h, w).astype(np.int16)
        if prev is not None:
            d = np.abs(f - prev).reshape(rows, h // rows, cols, w // cols).mean(axis=(1, 3))
            diffs.append(d)
        prev = f
    pipe.wait()
    return np.array(diffs)  # [frame - 1, row, col]


def stepped(diffs, fps, keep_rows):
    L = max(12, round(fps)) + 2
    jump = diffs > TJ
    # a cut or flash changes most of the picture a lot; stepped animation changes it only moderately
    cut = (jump.reshape(len(diffs), -1).mean(axis=1) > 0.5) & (diffs.mean(axis=(1, 2)) > 12)
    single = jump.copy()  # one-frame jumps only: smooth motion changes many frames in a row
    single[1:] &= ~jump[:-1]
    single[:-1] &= ~jump[1:]
    still = diffs < TS
    hits = []
    for start in range(0, max(1, len(diffs) - L), 3):
        if cut[start:start + L].any():
            continue
        for r in keep_rows:
            for c in range(diffs.shape[2]):
                idx = np.flatnonzero(single[start:start + L, r, c])
                if len(idx) < 3:
                    continue
                gaps = np.diff(idx)
                held = still[start + idx[0]:start + idx[-1] + 1, r, c].sum() / (idx[-1] - idx[0] + 1 - len(idx))
                if gaps.min() >= 2 and gaps.max() <= 2 * gaps.min() and held >= 0.8:
                    hits.append((start, r, c, float(fps / np.median(gaps))))
    return hits, L


def intervals(hits, L, fps):
    out = []
    for start, r, c, rate in sorted(hits):
        a, b = start / fps, (start + L) / fps
        if out and a <= out[-1][1] + 0.2:
            out[-1][1] = max(out[-1][1], b)
            out[-1][2].add((r, c))
            out[-1][3].append(rate)
        else:
            out.append([a, b, {(r, c)}, [rate]])
    return out


def strip(video, at, path):
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-ss", f"{at:.3f}", "-i", video, "-vf", "scale=270:-2,tile=6x2",
                    "-frames:v", "1", str(path)], check=True)


def main():
    video = sys.argv[1]
    outdir = Path(sys.argv[2]) if len(sys.argv) > 2 else None
    vw, vh, fps = probe(video)
    portrait = vh > vw
    w, h, rows, cols = (108, 192, 8, 6) if portrait else (192, 108, 6, 8)
    # rows skipped: the title / camera overlay at the top, and the caption band
    keep = [r for r in range(rows) if r not in ((0, 5, 6) if portrait else (0, 4, 5))]
    hits, L = stepped(block_diffs(video, w, h, rows, cols), fps, keep)
    found = intervals(hits, L, fps)
    if not found:
        print("SMOOTH: ok, no stepped motion")
        return 0
    print(f"SMOOTH: FIX, stepped motion in {len(found)} place(s); look at the strips (12 frames in a row):")
    for n, (a, b, blocks, rates) in enumerate(found, 1):
        print(f"  {a:6.1f}-{b:5.1f} s  ~{np.median(rates):.0f} moves/s  {len(blocks)} block(s)")
        if outdir and n <= 8:
            outdir.mkdir(parents=True, exist_ok=True)
            strip(video, a, outdir / f"stepped{n}.jpg")
    return 1


if __name__ == "__main__":
    sys.exit(main())
