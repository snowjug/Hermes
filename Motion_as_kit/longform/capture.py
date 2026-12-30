"""capture.py: screenshot-based screen recorder used to capture real web apps for longform videos.

A Recorder keeps one JSON timeline per session: every shot is a real screenshot of the running app (Playwright capture,
JPEG at device resolution) plus the cursor position in CSS pixels and an optional click flag.  The compositor draws
the cursor between shots, so the picture stays sharp even when the machine is too loaded to record live video.
"""
import json, pathlib, re, sys, time

try:
    from playwright.sync_api import sync_playwright
except ImportError:  # venv-media (PIL, numpy) has no playwright: borrow the upload pipeline's copy (same Python 3.12)
    sys.path.append(str(pathlib.Path(__file__).resolve().parents[2] / "yt-automation/.venv/lib/python3.12/site-packages"))
    from playwright.sync_api import sync_playwright

AD_HOSTS = re.compile(r"(doubleclick|googlesyndication|googletag|google-analytics|googleadservices|adservice\.|criteo|onetag|360yield|adnxs|rubiconproject|pubmatic|openx|amazon-adsystem|taboola|outbrain|adsrvr|casalemedia|smartadserver|adform|id5-sync|quantserve|scorecardresearch|hotjar|clarity\.ms|facebook\.net|cpmstar|media\.net|sharethrough|teads|yieldmo|indexexchange|lijit|33across|sovrn|bidswitch|liveintent|crwdcntrl|adsafeprotected|moatads|serving-sys|adingo|vidazoo|primis|connatix|aniview|adlightning|confiant|openweb|pub\.network|freestar|adthrive|mediavine|nitropay|snigel|setupad|gumgum|seedtag|inmobi|smaato|yahoo\.com/|yieldlab|a-mo\.net|adyoulike|improvedigital|ezoic)")

LAUNCH_ARGS = ["--force-color-profile=srgb", "--hide-scrollbars", "--autoplay-policy=no-user-gesture-required"]


class Recorder:
    def __init__(self, outdir, name, width=1280, height=720, dsf=2, quality=88, block_ads=True):
        outdir = pathlib.Path(outdir)
        outdir.mkdir(parents=True, exist_ok=True)
        # one Motion-JPEG stream per session (a video ffmpeg can read), never a folder of frames: the disk is shared and tight
        self.stream_path, self.timeline_path = outdir / f"{name}.mjpeg", outdir / f"{name}.json"
        self.stream = open(self.stream_path, "wb")
        self.name, self.w, self.h, self.dsf, self.quality = name, width, height, dsf, quality
        self.events, self.cursor = [], (width * 0.62, height * 0.55)
        self.pw = sync_playwright().start()
        self.browser = self.pw.chromium.launch(channel="chrome", headless=True, args=LAUNCH_ARGS)
        self.ctx = self.browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=dsf,
                                            locale="en-US", accept_downloads=True, color_scheme="light")
        self.ctx.add_init_script("delete window.showOpenFilePicker; delete window.showSaveFilePicker;")
        if block_ads:
            self.ctx.route(re.compile(r".*"), self._route)
        self.page = self.ctx.new_page()

    def _route(self, route):
        if AD_HOSTS.search(route.request.url):
            route.abort()
        else:
            route.continue_()

    def use(self, page):
        self.page = page

    def goto(self, url, wait=4):
        self.page.goto(url, wait_until="domcontentloaded", timeout=90000)
        time.sleep(wait)

    def shot(self, tag, wait=0.0, click=False, cursor=None, note=None, show_cursor=True):
        if wait:
            time.sleep(wait)
        if cursor:
            self.cursor = cursor
        t = time.time()
        # Playwright's screenshot keeps the emulated device pixel ratio; a raw CDP capture with a clip resets it to 1 and re-lays out the app.
        data = self.page.screenshot(type="jpeg", quality=self.quality, timeout=120000, caret="initial")
        offset = self.stream.tell()
        self.stream.write(data)
        self.stream.flush()
        ev = {"tag": tag, "i": sum(1 for e in self.events if "offset" in e), "offset": offset, "length": len(data),
              "cursor": [round(self.cursor[0], 1), round(self.cursor[1], 1)] if show_cursor else None,
              "click": click, "secs": round(time.time() - t, 2)}
        if note:
            ev["note"] = note
        self.events.append(ev)
        self.save()
        print(f"  shot {ev['i']:03d} {tag} ({ev['secs']}s)", flush=True)
        return ev

    def frame(self, ev):
        """the JPEG bytes of a recorded shot"""
        return read_frame(self.stream_path, ev)

    def center(self, locator):
        box = locator.bounding_box(timeout=60000)
        return (box["x"] + box["width"] / 2, box["y"] + box["height"] / 2), box

    def click(self, x, y, tag, wait=1.0, after=True):
        """shot before (cursor on target), click, shot after"""
        self.cursor = (x, y)
        self.shot(tag + ":target")
        self.page.mouse.click(x, y)
        if after:
            self.shot(tag + ":after", wait=wait, click=True)

    def click_on(self, locator, tag, wait=1.0):
        (x, y), _ = self.center(locator)
        self.click(x, y, tag, wait=wait)

    def drag(self, points, tag, steps_per=4):
        """press at points[0], move through the points, release; a shot at every sub-step"""
        x0, y0 = points[0]
        self.page.mouse.move(x0, y0)
        self.cursor = (x0, y0)
        self.shot(tag + ":start")
        self.page.mouse.down()
        for (ax, ay), (bx, by) in zip(points, points[1:]):
            for i in range(1, steps_per + 1):
                x, y = ax + (bx - ax) * i / steps_per, ay + (by - ay) * i / steps_per
                self.page.mouse.move(x, y)
                self.shot(tag + ":move", cursor=(x, y))
        self.page.mouse.up()
        return self.shot(tag + ":end", wait=1.5)

    def type(self, text, tag, every=4, delay=20):
        for i in range(0, len(text), every):
            self.page.keyboard.type(text[i:i + every], delay=delay)
            self.shot(tag + ":type")

    def box(self, locator):
        b = locator.bounding_box(timeout=60000)
        return [b["x"], b["y"], b["x"] + b["width"], b["y"] + b["height"]]

    def mark(self, key, value):
        self.events.append({"mark": key, "value": value})
        self.save()

    def save(self):
        data = {"name": self.name, "width": self.w, "height": self.h, "dsf": self.dsf, "stream": self.stream_path.name, "events": self.events}
        tmp = self.timeline_path.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(data, indent=1))
        tmp.replace(self.timeline_path)

    def close(self):
        self.save()
        self.stream.close()
        self.browser.close()
        self.pw.stop()


def read_frame(stream_path, ev):
    """the JPEG bytes of one shot of a capture stream"""
    with open(stream_path, "rb") as f:
        f.seek(ev["offset"])
        return f.read(ev["length"])
