"""sheets.py: review sheets of this Short's picture for the critics (the kit's critic_sheets.py renders three.js plates only).

    PLACEHOLDER_VOICE=1 ~/hermes-run/venv-media/bin/python tools/sheets.py <outdir>     # before the voice exists
    ~/hermes-run/venv-media/bin/python tools/sheets.py <outdir>                          # with the voiced timings
"""
import math
import os
import pathlib
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
import compose as c  # noqa: E402


def sheet(out, name, times, cols=8, cw=270, ch=480):
    rows = math.ceil(len(times) / cols)
    s = Image.new("RGB", (cols * cw, rows * (ch + 26)), (90, 0, 90))
    d = ImageDraw.Draw(s)
    for k, t in enumerate(times):
        x, y = (k % cols) * cw, (k // cols) * (ch + 26)
        d.text((x + 6, y + 3), f"t={t:.2f} {c.ORDER[c.beat_at(t)]}", font=c.font(500, 20), fill=(255, 255, 255))
        s.paste(c.draw(t).resize((cw - 4, ch), Image.LANCZOS), (x, y + 26))
    s.save(out / name, quality=85)


def main():
    out = pathlib.Path(sys.argv[1])
    (out / "detail").mkdir(parents=True, exist_ok=True)
    sheet(out, "hook.jpg", [i * 0.25 for i in range(40)])
    sheet(out, "overview.jpg", [float(i) for i in range(int(c.DUR) + 1)])
    cuts = []
    for n, _ in c.BEATS[1:]:
        t0, t1 = c.beat_span(n)
        cuts += [max(0, t0 - 0.1), t0 + 0.15, (t0 + t1) / 2]
    sheet(out, "cuts.jpg", cuts, cols=6, cw=300, ch=533)
    sheet(out, "end.jpg", [c.DUR - 5 + i * 0.25 for i in range(20)] + [c.DUR - 1 / 30, 0.0])
    for n, _ in c.BEATS:
        t0, t1 = c.beat_span(n)
        c.draw(min(t1 - 0.03, t0 + (t1 - t0) * 0.7)).save(out / "detail" / f"{c.ORDER.index(n):02d}_{n}.jpg", quality=88)
    kind = "PLACEHOLDER voice timing: final timings shift by a few tenths" if os.environ.get("PLACEHOLDER_VOICE") else "voiced timing"
    (out / "index.md").write_text(
        f"# Review sheets ({kind})\n\n- hook.jpg: 0-9.75 s at 4 fps\n- overview.jpg: 1 fps\n- cuts.jpg: every beat start -0.1 / +0.15 s and middle\n"
        "- end.jpg: last 5 s at 4 fps, then the last frame and frame 0 (loop seam)\n- detail/NN_beat.jpg: full-size 1080x1920 frame per beat\n\n"
        "Beats: " + ", ".join(f"{n}@{t:.2f}" for n, t in c.BEATS) + f", end {c.DUR:.2f}\n", encoding="utf-8")
    print("sheets in", out)


if __name__ == "__main__":
    main()
