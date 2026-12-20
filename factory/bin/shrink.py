"""shrink.py <png> [<png> ...]: write <name>.jpg (<= 600 px wide) next to the work dir ~/hermes-run/logs/view/ for the image viewer."""
import sys
from pathlib import Path
from PIL import Image

out = Path.home() / "hermes-run" / "logs" / "view"
out.mkdir(parents=True, exist_ok=True)
for p in sys.argv[1:]:
    im = Image.open(p).convert("RGB")
    w = 600
    im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    dst = out / (Path(p).stem + ".jpg")
    im.save(dst, quality=88)
    print(dst)
