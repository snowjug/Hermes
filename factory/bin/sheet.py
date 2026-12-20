"""sheet.py <out-name> <cell-width> <cols> <png> [<png> ...]
Contact sheet for looking at stills without spending context: each image is shrunk to <cell-width> px wide, labelled with its file
name (stem), and laid out in a grid; written as ~/hermes-run/logs/view/<out-name>.jpg (quality 85)."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw

out_name, cw, cols = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
files = sys.argv[4:]
ims = []
for p in files:
    im = Image.open(p).convert("RGB")
    ch = round(im.height * cw / im.width)
    ims.append((Path(p).parent.name[-14:] + "/" + Path(p).stem, im.resize((cw, ch), Image.LANCZOS)))
rows = (len(ims) + cols - 1) // cols
ch = max(i.height for _, i in ims)
lab, pad = 16, 4
sheet = Image.new("RGB", (cols * (cw + pad) + pad, rows * (ch + lab + pad) + pad), (34, 34, 34))
d = ImageDraw.Draw(sheet)
for k, (name, im) in enumerate(ims):
    x, y = pad + (k % cols) * (cw + pad), pad + (k // cols) * (ch + lab + pad)
    d.text((x + 2, y + 2), name, fill=(220, 220, 220))
    sheet.paste(im, (x, y + lab))
dst = Path.home() / "hermes-run" / "logs" / "view" / f"{out_name}.jpg"
dst.parent.mkdir(parents=True, exist_ok=True)
sheet.save(dst, quality=85)
print(dst, sheet.size)
