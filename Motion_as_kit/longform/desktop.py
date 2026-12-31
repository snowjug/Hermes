"""desktop.py: screen captures of the real Google Chrome window (tab strip, menus, settings) on a private X display.

Page screenshots (capture.py) never show the browser itself, so this grabs the whole Xvfb screen and sends input with
XTest: keyboard shortcuts and right-click menus then behave as for a person.  The output is capture.Recorder's timeline
format (an MJPEG stream plus a JSON list of shots with the cursor), so compose.py renders it unchanged.  All coordinates
are logical screen pixels (1920x1080); frames are stored at `dsf` times that size.
"""
from __future__ import annotations

import io
import json
import os
import pathlib
import shutil
import signal
import socket
import subprocess
import sys
import time

KEYS = {"ctrl": "Control_L", "control": "Control_L", "shift": "Shift_L", "alt": "Alt_L", "super": "Super_L",
        "enter": "Return", "esc": "Escape", "escape": "Escape", "tab": "Tab", "backspace": "BackSpace",
        "delete": "Delete", "del": "Delete", "up": "Up", "down": "Down", "left": "Left", "right": "Right",
        "space": "space", "home": "Home", "end": "End", "pageup": "Prior", "pagedown": "Next", "menu": "Menu",
        "plus": "plus", "minus": "minus", "f1": "F1", "f5": "F5", "f6": "F6", "f11": "F11", "f12": "F12"}
PUNCT = {" ": "space", "-": "minus", "=": "equal", "+": "plus", "*": "asterisk", "/": "slash", "\\": "backslash",
         ".": "period", ",": "comma", ";": "semicolon", ":": "colon", "'": "apostrophe", '"': "quotedbl",
         "(": "parenleft", ")": "parenright", "%": "percent", "@": "at", "#": "numbersign", "$": "dollar",
         "&": "ampersand", "?": "question", "!": "exclam", "_": "underscore", "<": "less", ">": "greater",
         "[": "bracketleft", "]": "bracketright", "^": "asciicircum", "|": "bar", "~": "asciitilde",
         "`": "grave", "{": "braceleft", "}": "braceright", "\n": "Return", "\t": "Tab"}


def parse_combo(combo):
    """'ctrl+shift+t' -> keysym names in press order; a single character stands for itself"""
    out = []
    for part in combo.split("+") if combo != "+" else ["+"]:
        key = part.strip()
        out.append(KEYS.get(key.lower()) or PUNCT.get(key) or key)
    return out


def char_keysym(ch):
    return PUNCT.get(ch, ch)


def content_origin(win):
    """logical screen px of the page's top-left, from {screenX, screenY, outerWidth, outerHeight, innerWidth, innerHeight}
    (no window manager: side borders are equal, everything else is toolbar above the page)"""
    side = (win["outerWidth"] - win["innerWidth"]) / 2
    return (win["screenX"] + side, win["screenY"] + win["outerHeight"] - win["innerHeight"] - side)


def free_display(start=87, stop=120, exists=os.path.exists):
    for n in range(start, stop):
        if not exists(f"/tmp/.X{n}-lock") and not exists(f"/tmp/.X11-unix/X{n}"):
            return f":{n}"
    raise RuntimeError("no free X display")


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def mem_available_gb():
    for line in open("/proc/meminfo"):
        if line.startswith("MemAvailable:"):
            return int(line.split()[1]) / 1024 / 1024
    return 0.0


class Desktop:
    def __init__(self, outdir, name, profile, url="about:blank", width=1920, height=1080, dsf=2, quality=90,
                 chrome_args=(), prefs=None, settle=6.0, env=None, local_state=None):
        from Xlib import display  # imported here so that the pure helpers need no X libraries

        outdir = pathlib.Path(outdir)
        outdir.mkdir(parents=True, exist_ok=True)
        self.name, self.w, self.h, self.dsf, self.quality = name, width, height, dsf, quality
        self.stream_path, self.timeline_path = outdir / f"{name}.mjpeg", outdir / f"{name}.json"
        self.stream = open(self.stream_path, "wb")
        self.events, self.cursor = [], (width * 0.62, height * 0.55)
        while mem_available_gb() < 2.5:
            print("desktop: waiting for memory", flush=True)
            time.sleep(30)
        self.disp = free_display()
        self.env = dict(os.environ, DISPLAY=self.disp, LANG="en_US.UTF-8", LANGUAGE="en_US")
        self.env["DBUS_SESSION_BUS_ADDRESS"] = "disabled:"  # nothing on this display may talk to the user's session
        self.env.update(env or {})
        self.xvfb = subprocess.Popen(["Xvfb", self.disp, "-screen", "0", f"{width * dsf}x{height * dsf}x24", "-nolisten",
                                      "tcp", "-ac"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(50):
            try:
                self.x = display.Display(self.disp)
                break
            except Exception:
                time.sleep(0.2)
        else:
            raise RuntimeError("Xvfb did not start")
        self.profile = pathlib.Path(profile)
        self._prepare_profile(prefs or {}, local_state)
        self.port = free_port()
        self.chrome_log = open(outdir / f"{name}.chrome.log", "w")
        args = ["google-chrome", f"--user-data-dir={self.profile}", "--no-first-run", "--no-default-browser-check",
                f"--force-device-scale-factor={dsf}", "--window-position=0,0", f"--window-size={width},{height}",
                "--password-store=basic", "--disable-search-engine-choice-screen", "--hide-crash-restore-bubble",
                "--autoplay-policy=no-user-gesture-required", "--force-color-profile=srgb",
                f"--remote-debugging-port={self.port}", *chrome_args, url]
        self.chrome = subprocess.Popen(args, env=self.env, stdout=self.chrome_log, stderr=self.chrome_log,
                                       start_new_session=True)
        self._pw = self._browser = None
        time.sleep(settle)

    def _prepare_profile(self, prefs, local_state=None):
        (self.profile / "Default").mkdir(parents=True, exist_ok=True)
        (self.profile / "First Run").touch()
        for path, values in ((self.profile / "Default" / "Preferences", prefs), (self.profile / "Local State", local_state)):
            if not values:
                continue
            data = json.loads(path.read_text()) if path.exists() else {}
            for key, value in values.items():
                node = data
                *parents, leaf = key.split(".")
                for p in parents:
                    node = node.setdefault(p, {})
                node[leaf] = value
            path.write_text(json.dumps(data))

    # ---- input (XTest, logical px)
    def _fake(self, kind, detail=0, **kw):
        from Xlib.ext import xtest
        xtest.fake_input(self.x, kind, detail, **kw)

    def move(self, x, y):
        from Xlib import X
        self._fake(X.MotionNotify, x=int(round(x * self.dsf)), y=int(round(y * self.dsf)))
        self.x.sync()
        self.cursor = (x, y)

    def press(self, combo, hold=0.03):
        from Xlib import X, XK
        codes = []
        for name in parse_combo(combo):
            sym = XK.string_to_keysym(name)
            if not sym:
                raise ValueError(f"unknown key {name!r} in {combo!r}")
            codes.append(self.x.keysym_to_keycode(sym))
        for c in codes:
            self._fake(X.KeyPress, c)
        self.x.sync()
        time.sleep(hold)
        for c in reversed(codes):
            self._fake(X.KeyRelease, c)
        self.x.sync()

    def key_char(self, ch):
        from Xlib import X, XK
        sym = XK.string_to_keysym(char_keysym(ch)) or ord(ch)
        code = self.x.keysym_to_keycode(sym)
        shift = self.x.keycode_to_keysym(code, 0) != sym and self.x.keycode_to_keysym(code, 1) == sym
        shift_code = self.x.keysym_to_keycode(XK.string_to_keysym("Shift_L"))
        if shift:
            self._fake(X.KeyPress, shift_code)
        self._fake(X.KeyPress, code)
        self._fake(X.KeyRelease, code)
        if shift:
            self._fake(X.KeyRelease, shift_code)
        self.x.sync()

    def type(self, text, tag=None, every=3, delay=0.05):
        for i, ch in enumerate(text):
            self.key_char(ch)
            time.sleep(delay)
            if tag and (i % every == every - 1 or i == len(text) - 1):
                self.shot(tag + ":type", wait=0.15)

    def button(self, button=1):
        from Xlib import X
        self._fake(X.ButtonPress, button)
        self.x.sync()
        time.sleep(0.05)
        self._fake(X.ButtonRelease, button)
        self.x.sync()

    def click(self, x, y, tag=None, wait=1.0, button=1, after=True):
        """move there, shoot (cursor on target), click, shoot the result flagged as a click"""
        self.move(x, y)
        if tag:
            self.shot(tag + ":target", wait=0.35)
        self.button(button)
        if tag and after:
            return self.shot(tag + ":after", wait=wait, click=True)
        time.sleep(wait)

    def right_click(self, x, y, tag=None, wait=1.0):
        return self.click(x, y, tag, wait=wait, button=3)

    def scroll(self, clicks, x=None, y=None):
        if x is not None:
            self.move(x, y)
        button = 5 if clicks > 0 else 4
        for _ in range(abs(clicks)):
            self.button(button)
            time.sleep(0.04)

    # ---- picture
    def grab(self):
        from PIL import ImageGrab
        return ImageGrab.grab(xdisplay=self.disp).convert("RGB")

    def shot(self, tag, wait=0.0, click=False, cursor=None, note=None, show_cursor=True):
        if wait:
            time.sleep(wait)
        if cursor:
            self.cursor = cursor
        buf = io.BytesIO()
        self.grab().save(buf, "JPEG", quality=self.quality)
        data = buf.getvalue()
        offset = self.stream.tell()
        self.stream.write(data)
        self.stream.flush()
        ev = {"tag": tag, "i": sum(1 for e in self.events if "offset" in e), "offset": offset, "length": len(data),
              "cursor": [round(self.cursor[0], 1), round(self.cursor[1], 1)] if show_cursor else None, "click": click}
        if note:
            ev["note"] = note
        self.events.append(ev)
        self.save()
        print(f"  shot {ev['i']:03d} {tag}", flush=True)
        return ev

    def clip(self, path, seconds, fps=30):
        """record the live screen (moving pictures: a playing video, an animation) at 1920x1080"""
        cmd = ["ffmpeg", "-v", "error", "-y", "-f", "x11grab", "-draw_mouse", "0", "-framerate", str(fps), "-video_size",
               f"{self.w * self.dsf}x{self.h * self.dsf}", "-i", self.disp, "-t", str(seconds), "-vf",
               "scale=1920:1080:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", str(path)]
        subprocess.run(cmd, check=True)

    def mark(self, key, value):
        self.events.append({"mark": key, "value": value})
        self.save()

    def save(self):
        data = {"name": self.name, "width": self.w, "height": self.h, "dsf": self.dsf, "stream": self.stream_path.name,
                "events": self.events}
        tmp = self.timeline_path.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(data, indent=1))
        tmp.replace(self.timeline_path)

    # ---- pages (DevTools protocol)
    def browser(self):
        if self._browser is None:
            try:
                from playwright.sync_api import sync_playwright
            except ImportError:  # venv-media has no playwright: borrow the upload pipeline's copy (same Python)
                sys.path.append(str(pathlib.Path(__file__).resolve().parents[2] / "yt-automation/.venv/lib/python3.12/site-packages"))
                from playwright.sync_api import sync_playwright
            self._pw = sync_playwright().start()
            self._browser = self._pw.chromium.connect_over_cdp(f"http://127.0.0.1:{self.port}")
        return self._browser

    def reconnect(self):
        """drop the DevTools connection so that the next browser() sees every tab opened since (restored tabs included)"""
        if self._browser is not None:
            self._pw.stop()
            self._browser = None

    def pages(self):
        return [p for ctx in self.browser().contexts for p in ctx.pages]

    def page(self, match=""):
        found = [p for p in self.pages() if match in p.url]
        if not found:
            raise LookupError(f"no page matching {match!r} in {[p.url for p in self.pages()]}")
        return found[-1]

    def origin(self, page):
        return content_origin(page.evaluate("() => ({screenX: window.screenX, screenY: window.screenY, outerWidth: window.outerWidth,"
                                            " outerHeight: window.outerHeight, innerWidth: window.innerWidth, innerHeight: window.innerHeight})"))

    def box(self, page, selector, nth=0):
        """[x0, y0, x1, y1] on screen of an element of the page"""
        b = page.locator(selector).nth(nth).bounding_box(timeout=30000)
        ox, oy = self.origin(page)
        return [ox + b["x"], oy + b["y"], ox + b["x"] + b["width"], oy + b["y"] + b["height"]]

    def center(self, page, selector, nth=0):
        x0, y0, x1, y1 = self.box(page, selector, nth)
        return (x0 + x1) / 2, (y0 + y1) / 2

    def close(self):
        self.save()
        self.stream.close()
        if self._browser is not None:
            try:
                self._browser.close()
                self._pw.stop()
            except Exception:
                pass
        if self.chrome.poll() is None:
            self.chrome.terminate()
            try:
                self.chrome.wait(15)
            except subprocess.TimeoutExpired:
                os.killpg(self.chrome.pid, signal.SIGKILL)
        self.chrome_log.close()
        self.x.close()
        self.xvfb.terminate()
        self.xvfb.wait(10)

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()
