"""vertical.py SHOTS.json --out picture.mp4: 1080x1920 Shorts from the same recordings as compose.py.

Layout (inside the Shorts safe area x 40..900, y 120..1480): a typed headline on top, one big panel with the recording,
a tool badge, then word-by-word captions with keyword pills.  SHOTS.json: {"duration", "sources", "shots": [{"t0",
"kind": "screen"|"wipe"|"grid", "source"/"a"/"b", "frames", "camera", "cursor", "highlights", ...}], "headline":
[{"word", "t"}], "captions": [{"text", "t0", "t1", "key"}], "badge": {"text", "t"}}
"""
from __future__ import annotations

import argparse
import json
import pathlib
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFilter

import compose as c

W, H = 1080, 1920
PANEL = (40, 430, 1000, 860)  # x, y, w, h
NAVY, WHITE = c.NAVY, c.WHITE
BG_TOP, BG_BOTTOM, BLOB = (120, 214, 255), (196, 238, 255), (255, 214, 70)


def background():
    ramp = Image.linear_gradient("L").resize((W, H))
    bg = Image.composite(Image.new("RGB", (W, H), BG_BOTTOM), Image.new("RGB", (W, H), BG_TOP), ramp)
    blobs = Image.new("L", (W // 4, H // 4), 0)
    d = ImageDraw.Draw(blobs)
    d.ellipse([150, -60, 340, 130], fill=150)
    d.ellipse([-80, 330, 110, 520], fill=110)
    blobs = blobs.filter(ImageFilter.GaussianBlur(20)).resize((W, H), Image.BILINEAR)
    bg.paste(BLOB, (0, 0), blobs)
    x, y, w, h = PANEL
    sh = c.shadow_sprite(w, h, 36, 24)
    bg.paste((20, 40, 80), (x - 48, y - 36), sh.point(lambda v: int(v * 0.35)))
    c.paste_rr(bg, (x - 6, y - 6), (w + 12, h + 12), WHITE, 40)
    return bg


class Vertical:
    def __init__(self, spec, base="."):
        self.spec = spec
        self.fps = spec.get("fps", 30)
        self.duration = spec["duration"]
        base = pathlib.Path(base)
        self.sources = {k: c.open_source(v if v.startswith("/") else base / v, self.fps) for k, v in spec["sources"].items()}
        self.shots = spec["shots"]
        c.check_shots(self.shots, self.duration)
        self.starts = [s["t0"] for s in self.shots]
        self.bg = background()

    def panel(self, shot, local, u):
        x, y, w, h = PANEL
        if shot["kind"] == "grid":  # drawn cards push in slowly too: a still card fails the freeze gate
            return c.slow_zoom(self.grid(shot, local), u, 0.035)
        if shot["kind"] == "price":
            return c.slow_zoom(self.price(shot, local), u, 0.05)
        src = self.sources[shot.get("source") or shot["a"]]
        cam = c.interp(shot["camera"], u) if shot.get("camera") else [src.w / 2, src.h / 2, src.w]
        view = c.drift(c.view_rect(cam, w / h, (src.w, src.h)), u)
        box = tuple(v * src.dsf for v in view)
        if shot["kind"] == "wipe":
            content = c.wipe_content(self, shot, u, view, (w, h))
        else:
            frames = shot.get("frames") or [[0.0, 0]]
            content = src.frame(frames[c.key_at(frames, u)][1]).resize((w, h), Image.BICUBIC, box=box)
        dur = shot["t1"] - shot["t0"]
        for hl in shot.get("highlights", []):
            a, b = hl.get("in", 0.0), hl.get("out", 1.0)
            if a <= u <= b:
                if "poly" in hl:  # a red dashed outline that draws itself, then marches (as compose.py)
                    age = local - a * dur
                    d = ImageDraw.Draw(content)
                    for p0, p1 in c.dashes([c.to_out(p, view, (w, h)) for p in hl["poly"]], phase=age * 30, upto=age / 0.4):
                        d.line([p0, p1], fill=(228, 24, 36), width=hl.get("width", 10))
                    continue
                p0, p1 = c.to_out(hl["box"][:2], view, (w, h)), c.to_out(hl["box"][2:], view, (w, h))
                c.draw_ring(content, (*p0, *p1), local - a * dur, (255, 80, 20), 10)
        if shot.get("cursor") and src.events:
            pos = c.cursor_at(shot["frames"], src.events, u)
            if pos is not None:
                c.draw_cursor(content, c.to_out(pos, view, (w, h)), 1.45)
        return content

    def grid(self, shot, local):
        """six small result tiles of the other items, popping one by one"""
        x, y, w, h = PANEL
        img = Image.new("RGB", (w, h), (235, 248, 255))
        tw, th = 460, 256
        for n, t in enumerate(shot["tiles"]):
            k = local - t["at"]
            cx = 26 + (n % 2) * (tw + 28)
            cy = 16 + (n // 2) * (th + 22)
            if k < 0:
                continue
            a = c.smooth(k / 0.2)
            thumb = c.thumb_of(self, t["thumb"], (tw, th - 52))
            c.paste_rr(img, (cx, cy), (tw, th), WHITE, 24, alpha=a, shadow=8)
            img.paste(thumb, (cx, cy), c.rr_mask(tw, th - 52, 22).point(lambda v: int(v * a)))
            c.text(img, t["title"], cx + tw / 2, cy + th - 26, 34, NAVY, 700, alpha=a)
        return img

    def price(self, shot, local):
        """the paid app's price on top (navy), the free one sliding up underneath (yellow) at new_at seconds"""
        x, y, w, h = PANEL
        img = Image.new("RGB", (w, h), NAVY)
        old, new = shot["old"], shot["new"]
        k = local - shot.get("new_at", 0.0)
        e = c.smooth(max(0.0, k) / 0.22)
        drop = int(190 * (1 - e))  # the old price sits mid-panel until the free one pushes it up
        c.text(img, old["name"], w / 2, 80 + drop, 70, WHITE, 800)
        c.text(img, old["price"], w / 2, 215 + drop, 160, WHITE, 900, 875)
        c.text(img, old["note"], w / 2, 335 + drop, 46, (200, 214, 232), 600)
        if k < 0:
            return img
        top = int(h - (h - 430) * e)
        c.paste_rr(img, (0, top), (w, h - 430 + 40), (255, 210, 40), 36)
        c.text(img, new["name"], w / 2, top + 80, 76, NAVY, 800)
        c.text(img, new["price"], w / 2, top + 225, 180, NAVY, 900, 875)
        c.text(img, new["note"], w / 2, top + 355, 50, NAVY, 700)
        if e >= 1:
            pw = c.text_width(old["price"], 160, 900, 875)
            strike = c.smooth((k - 0.25) / 0.25)
            if strike > 0:
                ImageDraw.Draw(img).line([(w / 2 - pw / 2 - 10, 225), (w / 2 - pw / 2 - 10 + (pw + 20) * strike, 205)], fill=(255, 80, 60), width=16)
        return img

    def headline(self, img, t):
        """words appear one by one (whole words only), big, two lines"""
        words = [h["word"] for h in self.spec.get("headline", []) if h["t"] <= t + 1e-6]
        if not words:
            return
        all_words = [h["word"] for h in self.spec["headline"]]
        size = 88
        lines = c.wrap(" ".join(all_words), lambda s: c.text_width(s, size, 900, 875), 840)
        shown, y = len(words), 190
        for line in lines:
            n = len(line.split())
            part = " ".join(line.split()[:max(0, min(n, shown))])
            shown -= n
            if part:
                full_w = c.text_width(line, size, 900, 875)
                c.text(img, part, 60 + (900 - 60 - full_w) / 2 if full_w < 840 else 60, y, size, NAVY, 900, 875, anchor="lm")
            y += 104

    def badge(self, img, t):
        b = self.spec.get("badge")
        if not b or t < b["t"]:
            return
        k = t - b["t"]
        c.draw_tag(img, b["text"], [470, 1340], "green", k, 100.0, 46)

    def captions(self, img, t):
        for cap in self.spec.get("captions", []):
            if not cap["t0"] <= t < cap["t1"]:
                continue
            size = 70
            words = cap["text"].upper().split()
            widths = [c.text_width(w, size, 900, 875) for w in words]
            gap = 22
            total = sum(widths) + gap * (len(words) - 1)
            if total > 820:
                size = int(size * 820 / total)
                widths = [c.text_width(w, size, 900, 875) for w in words]
                total = sum(widths) + gap * (len(words) - 1)
            k = c.ease_out_back((t - cap["t0"]) / 0.18, 1.2)
            x = 482 - total / 2
            y = 1440 + 16 * (1 - min(1.0, k))
            key = c.fold_word(cap.get("key", "")) if cap.get("key") else None
            for word, wd in zip(words, widths):
                if key and c.fold_word(word) == key:
                    c.paste_rr(img, (x - 14, y - size * 0.68), (wd + 28, size * 1.36), (255, 210, 40), 18)
                    c.text(img, word, x + wd / 2, y, size, NAVY, 900, 875)
                else:
                    c.text(img, word, x + wd / 2, y, size, WHITE, 900, 875, stroke=6, stroke_colour=NAVY)
                x += wd + gap

    def frame(self, t):
        import bisect
        i = max(0, bisect.bisect_right(self.starts, t + 1e-9) - 1)
        shot = self.shots[i]
        dur = shot["t1"] - shot["t0"]
        local = min(max(0.0, t - shot["t0"]), dur)
        u = local / dur
        content = self.panel(shot, local, u)
        x, y, w, h = PANEL
        img = self.bg.copy()
        if i and local < 0.18 and not shot.get("cut"):  # a quick slide of the panel at each cut ("cut": a hard cut, for a reveal)
            prev = self.shots[i - 1]
            old = self.panel(prev, prev["t1"] - prev["t0"], 1.0)
            e = c.smooth(local / 0.18)
            layer = Image.new("RGB", (w, h), WHITE)
            layer.paste(old, (int(-w * e), 0))
            layer.paste(content, (int(w * (1 - e)), 0))
            content = layer
        img.paste(content, (x, y), c.rr_mask(w, h, 36))
        self.headline(img, t)
        for tag in shot.get("tags", []):
            a, b = tag.get("in", 0.0), tag.get("out", 1.0)
            if a <= u <= b:
                c.draw_tag(img, tag["text"], tag["pos"], tag.get("style", "yellow"), local - a * dur, b * dur - local, tag.get("size", 46))
        self.badge(img, t)
        self.captions(img, t)
        for t0 in self.spec.get("flashes", []):
            if t0 <= t < t0 + 0.25:
                img = Image.blend(img, Image.new("RGB", img.size, WHITE), 0.75 * (1 - (t - t0) / 0.25))
        return img

    def render(self, out, crf=18, preset="medium"):
        n1 = int(round(self.duration * self.fps))
        cmd = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(self.fps), "-i", "-",
               "-vf", "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p", "-c:v", "libx264", "-preset", preset,
               "-crf", str(crf), "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv",
               "-movflags", "+faststart", str(out)]
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        for n in range(n1):
            proc.stdin.write(self.frame(n / self.fps).tobytes())
            if n % 150 == 0:
                print(f"frame {n} / {n1}", flush=True)
        proc.stdin.close()
        if proc.wait() != 0:
            raise RuntimeError("ffmpeg failed")

    def stills(self, times, sheet, cols=4):
        ims = [self.frame(t).resize((360, 640), Image.LANCZOS) for t in times]
        for t, im in zip(times, ims):
            d = ImageDraw.Draw(im)
            d.rectangle([0, 0, 60, 18], fill=(0, 0, 0))
            d.text((3, 2), f"{t:.2f}", fill=(255, 255, 0), font=c.font(13, 700))
        rows = (len(ims) + cols - 1) // cols
        out = Image.new("RGB", (cols * 364, rows * 644), (90, 90, 90))
        for k, im in enumerate(ims):
            out.paste(im, ((k % cols) * 364, (k // cols) * 644))
        out.save(sheet, quality=88)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("shots")
    ap.add_argument("--out")
    ap.add_argument("--stills")
    ap.add_argument("--sheet", default="vstills.jpg")
    a = ap.parse_args(argv)
    spec = json.loads(pathlib.Path(a.shots).read_text())
    v = Vertical(spec, pathlib.Path(a.shots).parent)
    if a.stills:
        v.stills([float(x) for x in a.stills.split(",")], a.sheet)
        return 0
    v.render(a.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
