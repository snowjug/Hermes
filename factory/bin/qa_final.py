"""QA of an episode's out/final.mp4, for a quick human review: writes out/qa_report.txt (streams, size, A/V lengths, loudness,
check_video.py result) and out/qa_sheet.png (a frame every ~1.4 s with its time).

    python ~/hermes-run/bin/qa_final.py <episode folder>
"""
import re, subprocess, sys
from pathlib import Path

from PIL import Image, ImageDraw

EP = Path(sys.argv[1]).resolve()
OUT = EP / "out"
V = OUT / "final.mp4"
KIT = EP.parent.parent
lines = []


def sh(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, **kw)


probe = sh(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,codec_name,profile,width,height,r_frame_rate,pix_fmt,sample_rate,channels,duration,nb_frames,bit_rate",
            "-show_entries", "format=duration,size,bit_rate", "-of", "default=nw=1", str(V)]).stdout
lines += ["== ffprobe", probe.strip(), ""]
loud = sh(["ffmpeg", "-hide_banner", "-nostats", "-i", str(V), "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"]).stderr
summary = loud[loud.rindex("Summary:"):] if "Summary:" in loud else loud[-600:]
keep = [l.strip() for l in summary.splitlines() if re.search(r"I:|LRA:|Peak:", l)]
lines += ["== loudness (ebur128 of the audio track)", *keep, ""]
chk = sh([str(Path.home() / "hermes-run" / "venv-media" / "bin" / "python"), str(KIT / "analysis" / "check_video.py"), str(V)], cwd=str(KIT))
lines += ["== check_video.py", (chk.stdout + chk.stderr).strip(), ""]
(OUT / "qa_report.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
print("\n".join(lines))

dur = max(float(x) for x in re.findall(r"duration=([\d.]+)", probe))
times = [round(i * 1.4, 2) for i in range(int(dur / 1.4) + 1)]
w = 270
tiles = []
for t in times:
    png = OUT / f"_qa_{t}.png"
    sh(["ffmpeg", "-v", "error", "-y", "-ss", str(t), "-i", str(V), "-frames:v", "1", "-vf", f"scale={w}:-1", str(png)])
    if png.exists():
        tiles.append((t, Image.open(png).convert("RGB")))
        png.unlink()
cols = 8
h = tiles[0][1].height
rows = (len(tiles) + cols - 1) // cols
sheet = Image.new("RGB", (cols * (w + 4) + 4, rows * (h + 20) + 4), (34, 34, 34))
d = ImageDraw.Draw(sheet)
for i, (t, im) in enumerate(tiles):
    x, y = 4 + (i % cols) * (w + 4), 4 + (i // cols) * (h + 20)
    d.text((x + 2, y + 3), f"{t:.1f}s", fill=(220, 220, 220))
    sheet.paste(im, (x, y + 16))
sheet.save(OUT / "qa_sheet.png")
print(f"wrote {OUT / 'qa_report.txt'} and {OUT / 'qa_sheet.png'} ({len(tiles)} frames)")
