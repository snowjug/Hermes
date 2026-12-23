"""Render an episode's scenes (episodes/<ep>/scenes.js) on its voice timeline with headless system Chrome.

    .venv/bin/python kit/render.py <ep>                      full video -> work/<ep>/video.mp4 and cues.json
    .venv/bin/python kit/render.py <ep> --sheet 1,4,9 ...    stills at those seconds -> work/<ep>/sheet.jpg
    .venv/bin/python kit/render.py <ep> --still 12.5         one full-size frame -> work/<ep>/still.jpg
Frames are piped as JPEG into ffmpeg, one segment per worker (at most 4: the VM is shared), then joined."""
import argparse, base64, json, math, os, subprocess, sys, time
from multiprocessing import Process, Queue
from urllib.parse import unquote, urlparse

from common import ROOT, load_episode

HOST = "http://series.local"
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json",
         ".jpg": "image/jpeg", ".png": "image/png", ".ttf": "font/ttf"}


def files_for(ep_dir):
    return {"/index.html": ROOT / "kit" / "render" / "index.html", "/lib/": ROOT / "kit" / "render",
            "/episode/": ep_dir, "/fonts/": ROOT / "fonts", "/assets/": ROOT / "assets"}


def open_page(pw, ep_dir, timeline):
    browser = pw.chromium.launch(channel="chrome", headless=True,
                                 args=["--disable-gpu", "--disable-accelerated-2d-canvas", "--force-color-profile=srgb",
                                       "--renderer-process-limit=1"])
    page = browser.new_page(viewport={"width": 1080, "height": 1920})
    table = files_for(ep_dir)

    def serve(route):
        path = unquote(urlparse(route.request.url).path)
        target = table.get(path)
        if target is None:
            for prefix, folder in table.items():
                if prefix.endswith("/") and path.startswith(prefix):
                    target = folder / path[len(prefix):]
        if target is None or not target.is_file():
            route.fulfill(status=404, body="not found")
            return
        route.fulfill(status=200, body=target.read_bytes(), content_type=TYPES.get(target.suffix, "application/octet-stream"))

    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.route(f"{HOST}/**", serve)
    page.goto(f"{HOST}/index.html")
    try:
        page.evaluate("data => setup(data)", timeline)
    except Exception:
        print("\n".join(errors), file=sys.stderr)
        raise
    return browser, page, errors


SCENE_LIST = "() => R.scenes.map(s => [s.id, +s.start.toFixed(3), +s.end.toFixed(3), s.part ?? null])"


def frame(page, t, quality=0.95) -> bytes:
    return base64.b64decode(page.evaluate("([t, q]) => renderFrame(t, q)", [t, quality]))


def worker(ep_dir, timeline, start, end, fps, out, q):
    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        browser, page, errors = open_page(pw, ep_dir, timeline)
        ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", str(fps), "-i", "-",
                               "-vf", "scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p",
                               "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-threads", "4",
                               "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
                               "-g", str(fps * 2), str(out)], stdin=subprocess.PIPE)
        for n in range(start, end):
            ff.stdin.write(frame(page, n / fps))
            if (n - start) % 120 == 119:
                q.put((start, n - start + 1))
        ff.stdin.close()
        rc = ff.wait()
        browser.close()
        if rc or errors:
            print("\n".join(errors[:5]), file=sys.stderr)
            sys.exit(1)


def contact_sheet(paths, out, cols=6, cell=270):
    from PIL import Image, ImageDraw

    rows = math.ceil(len(paths) / cols)
    sheet = Image.new("RGB", (cols * (cell + 8), rows * (cell * 16 // 9 + 30)), (40, 40, 40))
    d = ImageDraw.Draw(sheet)
    for i, (t, p) in enumerate(paths):
        x, y = (i % cols) * (cell + 8), (i // cols) * (cell * 16 // 9 + 30)
        sheet.paste(Image.open(p).resize((cell, cell * 16 // 9), Image.LANCZOS), (x, y + 26))
        d.text((x + 6, y + 6), f"{t:.2f}s", fill=(255, 255, 255))
    sheet.save(out, quality=90)


def write_reports(page, work) -> list:
    """What build.py's check and the sound steps read: cues, scenes, caption pages, big texts and ambience beds. Both
    the plan step and every full render write them, so a render from new art is never checked against old places."""
    cues = page.evaluate("() => getCues()")
    scenes = page.evaluate(SCENE_LIST)
    pages = page.evaluate("() => captionReport()")
    texts = page.evaluate("() => textReport()")
    ambience = page.evaluate("() => getAmbience()")
    (work / "cues.json").write_text(json.dumps(cues, ensure_ascii=False, indent=1), encoding="utf-8")
    (work / "scenes.json").write_text(json.dumps(scenes), encoding="utf-8")
    (work / "pages.json").write_text(json.dumps(pages, ensure_ascii=False, indent=1), encoding="utf-8")
    (work / "texts.json").write_text(json.dumps(texts, ensure_ascii=False, indent=1), encoding="utf-8")
    (work / "ambience.json").write_text(json.dumps(ambience), encoding="utf-8")
    return scenes


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("episode")
    ap.add_argument("--sheet", default="")
    ap.add_argument("--auto-sheet", type=float, default=0, help="a sheet with one frame every N seconds")
    ap.add_argument("--still", type=float)
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--from", dest="t0", type=float, default=0.0)
    ap.add_argument("--to", dest="t1", type=float)
    ap.add_argument("--thumb", action="store_true", help="the episode's thumbnail() -> work/<ep>/thumbnail.jpg")
    a = ap.parse_args()
    d, ep = load_episode(a.episode)
    work = ROOT / "work" / ep["id"]
    timeline = json.loads((work / "timeline.json").read_text(encoding="utf-8"))
    fps, duration = timeline["fps"], timeline["duration"]

    from playwright.sync_api import sync_playwright

    if a.thumb:
        with sync_playwright() as pw:
            browser, page, errors = open_page(pw, d, timeline)
            data = page.evaluate("() => { R.ctx.setTransform(1,0,0,1,0,0); thumbnail(R.ctx); return R.canvas.toDataURL('image/jpeg', 0.92).slice(23); }")
            browser.close()
        (work / "thumbnail.jpg").write_bytes(base64.b64decode(data))
        print(work / "thumbnail.jpg", "\n".join(errors[:3]))
        return

    if a.still is not None or a.sheet or a.auto_sheet:
        times = [a.still] if a.still is not None else [float(x) for x in a.sheet.split(",") if x]
        if a.auto_sheet:
            times = [round(i * a.auto_sheet + 0.05, 2) for i in range(int(duration / a.auto_sheet) + 1) if i * a.auto_sheet + 0.05 < duration]
        with sync_playwright() as pw:
            browser, page, errors = open_page(pw, d, timeline)
            shots = []
            for i, t in enumerate(times):
                p = work / ("still.jpg" if a.still is not None else f"sheet-{i:03d}.jpg")
                p.write_bytes(frame(page, t, 0.92))
                shots.append((t, p))
            scenes = write_reports(page, work)
            browser.close()
        print("scenes:", scenes)
        if errors:
            print("\n".join(errors[:5]), file=sys.stderr)
        if a.still is None:
            contact_sheet(shots, work / "sheet.jpg")
            for _, p in shots:
                p.unlink()
        return

    with sync_playwright() as pw:
        browser, page, _ = open_page(pw, d, timeline)
        write_reports(page, work)
        browser.close()
    first, last = int(a.t0 * fps), int(round((a.t1 or duration) * fps))
    n = max(1, min(a.workers, 4))
    size = math.ceil((last - first) / n)
    segments = work / "segments"
    segments.mkdir(exist_ok=True)
    q: Queue = Queue()
    procs, outs = [], []
    t_start = time.time()
    for k in range(n):
        s, e = first + k * size, min(last, first + (k + 1) * size)
        if s >= e:
            break
        out = segments / f"seg{k:02d}.mp4"
        outs.append(out)
        p = Process(target=worker, args=(d, timeline, s, e, fps, out, q))
        p.start()
        procs.append(p)
    done: dict[int, int] = {}
    while any(p.is_alive() for p in procs):
        try:
            key, cnt = q.get(timeout=5)
            done[key] = cnt
            total = sum(done.values())
            print(f"{total}/{last - first} frames, {total / (time.time() - t_start):.1f} fps", flush=True)
        except Exception:  # queue timeout
            pass
    for p in procs:
        p.join()
    if any(p.exitcode for p in procs):
        sys.exit("a render worker failed")
    listing = segments / "list.txt"
    listing.write_text("".join(f"file '{o.name}'\n" for o in outs), encoding="utf-8")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(listing), "-c", "copy",
                    "-movflags", "+faststart", str(work / "video.mp4")], check=True)
    print(f"rendered {last - first} frames in {time.time() - t_start:.0f}s -> {work / 'video.mp4'}")


if __name__ == "__main__":
    main()
