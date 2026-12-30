"""gridsheet.py TIMELINE.json:i[,i..] [...] OUT.jpg: captured frames at CSS size with a labelled 100 px grid (for picking camera boxes)."""
import json
import pathlib
import sys
import io

from PIL import Image, ImageDraw

from capture import read_frame

*specs, out = sys.argv[1:]
cells = []
for spec in specs:
    path, idx = spec.rsplit(":", 1)
    p = pathlib.Path(path)
    d = json.loads(p.read_text())
    events = [e for e in d["events"] if "offset" in e]
    for i in idx.split(","):
        im = Image.open(io.BytesIO(read_frame(p.parent / d["stream"], events[int(i)]))).convert("RGB").resize((d["width"], d["height"]))
        dr = ImageDraw.Draw(im)
        for x in range(0, d["width"], 100):
            dr.line([(x, 0), (x, d["height"])], fill=(0, 200, 255), width=1)
            dr.text((x + 2, 2), str(x), fill=(255, 0, 255))
        for y in range(0, d["height"], 100):
            dr.line([(0, y), (d["width"], y)], fill=(0, 200, 255), width=1)
            dr.text((2, y + 2), str(y), fill=(255, 0, 255))
        dr.text((d["width"] // 2, d["height"] - 14), f"{p.stem} {i}", fill=(255, 0, 0))
        cells.append(im)
cw = max(c.width for c in cells)
ch = max(c.height for c in cells)
sheet = Image.new("RGB", (cw * 2 + 6, ((len(cells) + 1) // 2) * (ch + 6)), (255, 0, 0))
for k, c in enumerate(cells):
    sheet.paste(c, ((k % 2) * (cw + 6), (k // 2) * (ch + 6)))
if sheet.width > 2000:
    sheet = sheet.resize((2000, int(sheet.height * 2000 / sheet.width)))
sheet.save(out, quality=85)
print(out, sheet.size)
