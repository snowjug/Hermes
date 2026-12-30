"""capture_sheet.py TIMELINE.json [OUT.jpg] [--cols 4] [--width 480] [--only tag1,tag2]: contact sheet of a capture's shots, for checking."""
import argparse
import io
import json
import pathlib

from PIL import Image, ImageDraw, ImageFont

from capture import read_frame

p = argparse.ArgumentParser()
p.add_argument("timeline")
p.add_argument("out", nargs="?")
p.add_argument("--cols", type=int, default=4)
p.add_argument("--width", type=int, default=480)
p.add_argument("--only", default="")
a = p.parse_args()

tl = pathlib.Path(a.timeline)
data = json.loads(tl.read_text())
shots = [e for e in data["events"] if "offset" in e]
if a.only:
    want = a.only.split(",")
    shots = [e for e in shots if any(e["tag"].startswith(w) for w in want)]
font = ImageFont.truetype(str(pathlib.Path(__file__).resolve().parents[1] / "app/public/fonts/Archivo-w1000-700.ttf"), 16)
h = round(a.width * data["height"] / data["width"])
rows = (len(shots) + a.cols - 1) // a.cols
sheet = Image.new("RGB", (a.cols * a.width, max(rows, 1) * (h + 22)), "white")
d = ImageDraw.Draw(sheet)
for k, e in enumerate(shots):
    im = Image.open(io.BytesIO(read_frame(tl.parent / data["stream"], e))).convert("RGB").resize((a.width, h))
    x, y = (k % a.cols) * a.width, (k // a.cols) * (h + 22)
    sheet.paste(im, (x, y + 22))
    d.text((x + 4, y + 2), f"{e['i']:03d} {e['tag']}", fill="black", font=font)
    if e.get("cursor"):
        cx, cy = e["cursor"]
        sx, sy = x + cx * a.width / data["width"], y + 22 + cy * h / data["height"]
        d.ellipse([sx - 6, sy - 6, sx + 6, sy + 6], outline="red", width=3)
out = a.out or str(tl.with_suffix(".sheet.jpg"))
sheet.save(out, quality=82)
print(out, sheet.size, len(shots), "shots")
