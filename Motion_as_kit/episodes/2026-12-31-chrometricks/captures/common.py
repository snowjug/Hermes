"""Shared helpers of this episode's captures (real Google Chrome on a private X display, longform/desktop.py).

Every script records one session into <run>/work/cap/<name>.json + .mjpeg.  Run through the browser slot:
  python3 ~/hermes-run/bin/runslot -- ~/hermes-run/venv-media/bin/python captures/cap_<x>.py
"""
import contextlib
import pathlib
import shutil
import sys
import time

EP = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(EP.parents[1] / "longform"))
import desktop  # noqa: E402
import numpy as np  # noqa: E402
from Xlib import X  # noqa: E402

RUN = pathlib.Path.home() / "hermes-run/daily/runs/r20261231-0250-1"
CAP = RUN / "work/cap"
PREFS = {"browser.custom_chrome_frame": True, "signin.allowed": False, "signin.allowed_on_next_startup": False}


@contextlib.contextmanager
def session(name, url="about:blank", settle=6.0, prefs=None, args=(), local_state=None):
    prof = RUN / "scratch/profiles" / f"cap-{name}"
    shutil.rmtree(prof, ignore_errors=True)
    d = desktop.Desktop(CAP, name, prof, url=url, settle=settle, prefs={**PREFS, **(prefs or {})}, chrome_args=args,
                        local_state=local_state)
    try:
        yield d
    finally:
        d.close()
        shutil.rmtree(prof, ignore_errors=True)


def go(d, url, wait=4.0, new_tab=True):
    """type an address the way a person does (a new tab unless told otherwise)"""
    d.press("ctrl+t" if new_tab else "ctrl+l")
    time.sleep(0.8)
    d.type(url + "\n", delay=0.004)
    time.sleep(wait)


def drag(d, a, b, tag=None, steps=12, shots=4, pause=0.06, after=1.0):
    """press at a, move to b, release: a shot along the way every steps//shots moves"""
    d.move(*a)
    time.sleep(0.3)
    if tag:
        d.shot(tag + ":start", wait=0.2)
    d._fake(X.ButtonPress, 1)
    d.x.sync()
    for k in range(1, steps + 1):
        d.move(a[0] + (b[0] - a[0]) * k / steps, a[1] + (b[1] - a[1]) * k / steps)
        time.sleep(pause)
        if tag and shots and k % max(1, steps // shots) == 0:
            d.shot(tag + ":move", wait=0.15)
    d._fake(X.ButtonRelease, 1)
    d.x.sync()
    if tag:
        d.shot(tag + ":end", wait=after)


def scroll_shots(d, tag, x, y, clicks=2, times=4, wait=0.7):
    for _ in range(times):
        d.scroll(clicks, x, y)
        d.shot(tag, wait=wait)


def prompt_up(d, x=387, y=197):
    """is Chrome's light-blue "Allow" button at (x, y)? (the permission bubble under the address bar)"""
    r, g, b = d.grab().getpixel((int(x * d.dsf), int(y * d.dsf) - 14))
    return b > 235 and r < 225 and g < 240


def wait_prompt(d, seconds=40):
    for k in range(seconds):
        if prompt_up(d):
            return True
        if k == 10:
            d.scroll(4, 960, 600)
        time.sleep(1)
    return False


def dismiss_banners(page, names=("Accept additional cookies", "Accept all cookies", "Reject all", "Hide", "Accept", "I agree")):
    """click away a site's cookie banner (over CDP, not on camera)"""
    for name in names:
        try:
            page.get_by_role("button", name=name, exact=True).first.click(timeout=1500)
            time.sleep(0.5)
        except Exception:
            pass


def shown(d, match=""):
    """the tab on screen (CDP keeps closed and hidden pages too)"""
    for p in reversed(d.pages()):
        try:
            if match in p.url and not p.is_closed() and p.evaluate("document.visibilityState") == "visible":
                return p
        except Exception:
            continue
    raise LookupError(f"no visible page matching {match!r}")


def box_mark(d, key, box):
    d.mark(key, [round(v, 1) for v in box])


# the sentence around `needle` on a Wikipedia page: its client rects and document position
FIND_SENTENCE = """(needle) => {
  const ps = [...document.querySelectorAll('#mw-content-text p, #mw-content-text li')];
  const p = ps.find(e => e.textContent.includes(needle));
  if (!p) return null;
  const full = p.textContent, k = full.indexOf(needle);
  let s = full.lastIndexOf('. ', k); s = s < 0 ? 0 : s + 2;
  const e = full.indexOf('.', k) + 1;
  const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
  let n, pos = 0, a = null, b = null;
  while ((n = walker.nextNode())) {
    const len = n.textContent.length;
    if (!a && s < pos + len) a = [n, s - pos];
    if (!b && e <= pos + len) b = [n, e - pos];
    pos += len;
  }
  const r = document.createRange(); r.setStart(a[0], a[1]); r.setEnd(b[0], b[1]);
  const rs = [...r.getClientRects()].filter(q => q.width > 2);
  const first = rs[0], last = rs[rs.length - 1], all = r.getBoundingClientRect();
  return {text: r.toString(), start: [first.left, first.top + first.height / 2], end: [last.right, last.top + last.height / 2],
          box: [all.left, all.top, all.right, all.bottom], doc_y: all.top + window.scrollY};
}"""


def find_sentence(page):
    """the first of a few needles whose sentence sits far down the page"""
    res = needle = None
    for needle in ("eager to please", "easy to train", "hunting", "retrieving"):
        res = page.evaluate(FIND_SENTENCE, needle)
        if res and res["doc_y"] > 1800:
            break
    return needle, res


def proactive_link(img, dsf=2.0):
    """logical (x, y) of the first enabled "Proactive Discard" link on chrome://discards. Its column moves as the table
    reflows, so it is found from the pixels: the link blue of "[Urgent Discard] [Proactive Discard] [Freeze]", which
    only rows that can be discarded have; "Freeze" ends furthest right."""
    a = np.asarray(img.convert("RGB"), dtype=np.int16)
    blue = (a[..., 2] - a[..., 0] > 90) & (a[..., 2] > 140)
    blue[: int(180 * dsf)] = False
    blue[int(620 * dsf):] = False
    cols = np.nonzero(blue.any(axis=0))[0]
    if not len(cols):
        return None
    right = cols.max()
    window = blue[:, int(right - 190 * dsf): right + 1]
    runs = []
    for y in np.nonzero(window.any(axis=1))[0]:
        if runs and y - runs[-1][-1] <= 2:
            runs[-1].append(y)
        else:
            runs.append([y])
    for run in runs:
        if blue[run[0]:run[-1] + 1, int(right - 40 * dsf): right + 1].any():
            return round(right / dsf - 76), round((run[0] + run[-1]) / 2 / dsf)
    return None
