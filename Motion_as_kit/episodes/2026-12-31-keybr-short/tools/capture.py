"""capture.py: real screenshots of keybr.com for this Short (no account, no sign-in). Frames go to the run folder (never into git).

The typing is done by this script pressing keys on the real site; nothing on the page is edited, added or removed.
  static (4x):  the practice screen before any key (keyboard with its F and J bumps) and the help page's finger-placement figure
  keys   (2.5x): a fresh session, the first words typed key by key: held = the key lights up on the on-screen keyboard
  unlock (2.5x): a fresh session, fast lessons until the site unlocks letters (its own "New letter unlocked!" toast); then one
                 letter typed slowly until the site makes it the target and puts it into every word
  typo   (4x):   a fresh session with a few wrong keys pressed on purpose, so the site's own red error marks show

    bin/runslot -- yt-automation/.venv/bin/python Motion_as_kit/episodes/2026-12-31-keybr-short/tools/capture.py [static|keys|unlock|weak|typo|all]
"""
import json
import pathlib
import random
import sys
import time

from playwright.sync_api import sync_playwright

OUT = pathlib.Path.home() / "hermes-run/daily/runs/r20261231-0000-1/assets/cap"
OUT.mkdir(parents=True, exist_ok=True)
URL = "https://www.keybr.com/"
VIEW = {"width": 1600, "height": 1000}
random.seed(31)

WORDS_JS = """() => [...document.querySelector('[class*=VWtF2mmR6I]').querySelectorAll(':scope span[style*="inline-block"]')]
  .map(s => s.textContent.replace(/\\ue000/g, ''))"""

# the 26-letter strip: the parent of 26 sibling [data-code-point] spans
STRIP_EL = """const stripSpan = () => { const l = [...document.querySelectorAll('[data-code-point]')].find(e => e.parentElement.querySelectorAll(':scope > [data-code-point]').length === 26); return l ? l.parentElement : null; };"""

RECTS_JS = "() => {" + STRIP_EL + """
  const box = e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; };
  const out = {};
  out.text = box(document.querySelector('[class*=VWtF2mmR6I]'));
  const svgs = [...document.querySelectorAll('svg')].filter(s => { const r = s.getBoundingClientRect(); return r.width > 300 && r.height > 100 && r.height < 400; });
  const inner = svgs[svgs.length - 1];
  out.kb = box(inner);
  out.kb_outer = box(svgs[0]);
  out.keys = {};
  for (const k of inner.querySelectorAll('svg[data-key]')) {
    const m = k.getAttribute('data-key').match(/^Key([A-Z])$/);
    if (m || k.getAttribute('data-key') === 'Space') out.keys[m ? m[1] : 'Space'] = box(k.querySelector('rect') || k);
  }
  const s = stripSpan();
  if (s) {
    out.strip = box(s.parentElement);
    out.letters = [...s.querySelectorAll(':scope > [data-code-point]')].map(e => [e.textContent.trim(), box(e)]);
  }
  const label = [...document.querySelectorAll('span')].find(e => e.textContent.trim() === 'Current key:');
  if (label) out.current = box(label.parentElement);
  return out;
}"""

STRIP_JS = "() => {" + STRIP_EL + """
  return [...stripSpan().querySelectorAll(':scope > [data-code-point]')]
    .map(e => [e.textContent.trim(), getComputedStyle(e).backgroundColor, e.className]);
}"""

CURRENT_JS = """() => {
  const label = [...document.querySelectorAll('span')].find(e => e.textContent.trim() === 'Current key:');
  if (!label) return null;
  const k = label.parentElement.querySelector('[data-code-point]');
  return k ? k.textContent.trim() : null;
}"""

TOAST_JS = """() => {
  const els = [...document.querySelectorAll('body *')].filter(e => (e.textContent || '').trim() === 'New letter unlocked!');
  if (!els.length) return null;
  let e = els[els.length - 1];
  for (let i = 0; i < 4 && e.parentElement && e.parentElement.getBoundingClientRect().height < 420; i++) e = e.parentElement;
  const r = e.getBoundingClientRect();
  return [r.x, r.y, r.width, r.height];
}"""


CHAR_RECTS_JS = """(ch) => {
  const root = document.querySelector('[class*=VWtF2mmR6I]');
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), out = [];
  while (walk.nextNode()) {
    const n = walk.currentNode;
    for (let i = 0; i < n.data.length; i++) if (n.data[i] === ch) {
      const r = document.createRange();
      r.setStart(n, i); r.setEnd(n, i + 1);
      const b = r.getBoundingClientRect();
      out.push([b.x, b.y, b.width, b.height]);
    }
  }
  return out;
}"""


ALL_CHARS_JS = """() => {
  const root = document.querySelector('[class*=VWtF2mmR6I]');
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), out = [];
  while (walk.nextNode()) {
    const n = walk.currentNode;
    for (let i = 0; i < n.data.length; i++) {
      const r = document.createRange();
      r.setStart(n, i); r.setEnd(n, i + 1);
      const b = r.getBoundingClientRect();
      out.push([n.data[i] === '\\ue000' ? ' ' : n.data[i], b.x, b.y, b.width, b.height]);
    }
  }
  return out;
}"""


def open_practice(p, dsf):
    b = p.chromium.launch(channel="chrome", headless=True, args=["--hide-scrollbars", "--force-color-profile=srgb"])
    ctx = b.new_context(viewport=VIEW, device_scale_factor=dsf, locale="en-US")
    pg = ctx.new_page()
    pg.goto(URL, wait_until="domcontentloaded", timeout=60000)
    pg.wait_for_selector("[class*=VWtF2mmR6I]", timeout=60000)
    time.sleep(6)
    for _ in range(12):
        pg.keyboard.press("ArrowRight")
        time.sleep(0.15)
    close = pg.locator("text=Close")
    if close.count():
        close.first.click()
    time.sleep(1.2)
    pg.mouse.move(5, 5)
    return b, pg


def shot(pg, name, clip=None):
    kw = dict(path=str(OUT / f"{name}.jpg"), type="jpeg", quality=92)
    if clip:
        kw["clip"] = {"x": clip[0], "y": clip[1], "width": clip[2], "height": clip[3]}
    pg.screenshot(**kw)


def pad(r, dx, dy):
    return [r[0] - dx, r[1] - dy, r[2] + 2 * dx, r[3] + 2 * dy]


def type_fast(pg, words, slow=None, fast=(95, 140)):
    """type a whole lesson; `slow` = one letter typed with a long pause before it"""
    text = " ".join(words) + " "
    for ch in text:
        if slow and ch == slow:
            time.sleep(random.uniform(0.75, 0.95))
        pg.keyboard.press("Space" if ch == " " else ch)
        time.sleep(random.uniform(*fast) / 1000)


def practice_region(rects):
    """from the top of the text board to the bottom of the keyboard, keyboard-wide"""
    top = rects["text"][1] - 10
    return [rects["kb_outer"][0], top, rects["kb_outer"][2], rects["kb"][1] + rects["kb"][3] + 16 - top]


def static(p):
    b, pg = open_practice(p, 5)
    pg.keyboard.press("Shift")
    time.sleep(0.15)
    first = pg.evaluate(WORDS_JS)[0]
    pg.keyboard.type(first, delay=120)
    time.sleep(0.12)   # the next-key ring appears only after a pause, so F and J stay uncovered
    rects = pg.evaluate(RECTS_JS)
    kb = pad(rects["kb"], 14, 14)
    text = pad(rects["text"], 10, 10)
    shot(pg, "kb_static", clip=kb)
    meta = {"dsf": 5, "rects": rects, "clips": {"kb_static": kb, "text_static": text}, "words": pg.evaluate(WORDS_JS)}
    pg.goto(URL + "help", wait_until="domcontentloaded", timeout=60000)
    time.sleep(6)
    cap = pg.get_by_text("Keyboard zones and the proper finger placement").first
    cap.scroll_into_view_if_needed()
    time.sleep(1.5)
    fig = cap.locator("xpath=..")
    fig.screenshot(path=str(OUT / "zones.jpg"), type="jpeg", quality=93)
    (OUT / "static.json").write_text(json.dumps(meta, indent=1))
    b.close()
    print("static done", json.dumps({k: meta["rects"][k] for k in ("text", "kb")}))


def keys(p):
    b, pg = open_practice(p, 2.5)
    pg.keyboard.press("Shift")
    time.sleep(0.2)
    rects = pg.evaluate(RECTS_JS)
    region = practice_region(rects)
    words = pg.evaluate(WORDS_JS)
    meta = {"dsf": 2.5, "rects": rects, "region": region, "words": words, "keys": [], "chars": pg.evaluate(ALL_CHARS_JS)}
    shot(pg, "key_start", clip=region)
    text = " ".join(words[:8]) + " "
    for i, ch in enumerate(text):
        k = "Space" if ch == " " else ch
        pg.keyboard.down(k)
        time.sleep(0.03)
        shot(pg, f"key_{i:02d}_d", clip=region)
        pg.keyboard.up(k)
        time.sleep(0.02)
        shot(pg, f"key_{i:02d}_u", clip=region)
        meta["keys"].append(ch)
    time.sleep(2.0)
    shot(pg, "key_idle", clip=region)   # the site's own ring round the next key
    (OUT / "keys.json").write_text(json.dumps(meta, indent=1))
    b.close()
    print("keys done", len(meta["keys"]), words[:8])


def strip_state(pg, name, clip):
    shot(pg, name, clip=clip)
    return {"file": name, "letters": pg.evaluate(STRIP_JS), "current": pg.evaluate(CURRENT_JS)}


def unlock(p):
    b, pg = open_practice(p, 5)
    pg.keyboard.press("Shift")
    time.sleep(0.2)
    rects = pg.evaluate(RECTS_JS)
    strip_clip = pad(rects["strip"], 12, 12)
    meta = {"dsf": 5, "rects": rects, "strip_clip": strip_clip, "strips": [], "toasts": [], "lessons": [pg.evaluate(WORDS_JS)]}
    meta["strips"].append(strip_state(pg, "strip_00", strip_clip))
    for n in range(1, 5):
        type_fast(pg, meta["lessons"][-1])
        time.sleep(0.25)
        toast = pg.evaluate(TOAST_JS)
        if toast:
            clip = pad(toast, 30, 30)
            clip[1] = max(0, clip[1])
            clip[3] = min(clip[3], VIEW["height"] - clip[1])
            frames = []
            for j in range(14):
                shot(pg, f"toast_{n}_{j:02d}", clip=clip)
                frames.append(f"toast_{n}_{j:02d}")
                time.sleep(0.05)
            meta["toasts"].append({"lesson": n, "clip": clip, "frames": frames})
        time.sleep(1.6)
        meta["strips"].append(strip_state(pg, f"strip_{n:02d}", strip_clip))
        meta["lessons"].append(pg.evaluate(WORDS_JS))
        print("lesson", n, "target", meta["strips"][-1]["current"], "toast", bool(toast), meta["lessons"][-1][:6], flush=True)
    (OUT / "unlock.json").write_text(json.dumps(meta, indent=1))
    b.close()
    print("unlock done")


def weak(p):
    """a fresh session where R is slow from the first lesson (the other letters fast): keybr makes R the target"""
    b, pg = open_practice(p, 5)
    pg.keyboard.press("Shift")
    time.sleep(0.2)
    meta = {"dsf": 5, "letter": "r", "lessons": [pg.evaluate(WORDS_JS)]}
    for n in range(1, 4):
        type_fast(pg, meta["lessons"][-1], slow="r")
        time.sleep(1.8)
        target = pg.evaluate(CURRENT_JS)
        meta["lessons"].append(pg.evaluate(WORDS_JS))
        print("weak lesson", n, "target", target, meta["lessons"][-1][:8], flush=True)
        if target == "R" and all("r" in w for w in meta["lessons"][-1]):
            break
    words = meta["lessons"][-1]
    rects = pg.evaluate(RECTS_JS)
    region = practice_region(rects)
    meta.update({"target": pg.evaluate(CURRENT_JS), "words": words, "every_word": all("r" in w for w in words), "rects": rects,
                 "region": region, "strip_clip": pad(rects["strip"], 12, 12), "current_clip": pad(rects["current"], 12, 12),
                 "text_clip": pad(rects["text"], 10, 10), "letters": pg.evaluate(STRIP_JS), "r_rects": pg.evaluate(CHAR_RECTS_JS, "r")})
    shot(pg, "weak_strip", clip=meta["strip_clip"])
    shot(pg, "weak_current", clip=meta["current_clip"])
    shot(pg, "weak_text", clip=meta["text_clip"])
    shot(pg, "weak_region", clip=region)
    time.sleep(2.0)
    shot(pg, "weak_idle", clip=region)
    (OUT / "weak.json").write_text(json.dumps(meta, indent=1))
    b.close()
    print("weak done; target", meta["target"], "every word:", meta["every_word"])


def typo(p):
    """a fresh session with a few deliberate wrong keys, so keybr's own red error marks show (the hook: typos you miss
    while looking down)"""
    b, pg = open_practice(p, 4)
    pg.keyboard.press("Shift")
    time.sleep(0.2)
    rects = pg.evaluate(RECTS_JS)
    clip = pad(rects["text"], 10, 10)
    words = pg.evaluate(WORDS_JS)
    text = " ".join(words[:9]) + " "
    letters = [i for i, c in enumerate(text) if c != " "]
    wrong_at = {letters[2], letters[7], letters[12], letters[20], letters[27]}
    meta = {"dsf": 4, "rects": rects, "clip": clip, "words": words, "chars": pg.evaluate(ALL_CHARS_JS), "frames": []}

    def snap(wrong):
        name = f"typo_{len(meta['frames']):03d}"
        shot(pg, name, clip=clip)
        meta["frames"].append({"file": name, "wrong": wrong})

    snap(False)
    for i, ch in enumerate(text):
        if i in wrong_at:
            pg.keyboard.press("j" if ch != "j" else "f")
            time.sleep(0.1)
            snap(True)
        pg.keyboard.press("Space" if ch == " " else ch)
        time.sleep(0.07)
        snap(False)
    (OUT / "typo.json").write_text(json.dumps(meta, indent=1))
    b.close()
    print("typo done", len(meta["frames"]), words[:9])


if __name__ == "__main__":
    what = sys.argv[1] if len(sys.argv) > 1 else "all"
    with sync_playwright() as p:
        for name, fn in (("static", static), ("keys", keys), ("unlock", unlock), ("weak", weak), ("typo", typo)):
            if what in (name, "all"):
                fn(p)
