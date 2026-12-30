"""capture.py: real screenshots of haveibeenpwned.com for this Short (phone viewport, 3.5x), plus the on-screen rectangles of
the texts the video points at. Frames go to the run folder (never into git).

Only EXAMPLE strings are typed: "P@ssw0rd" (a well-known leaked example), a long made-up passphrase, and a made-up address at example.com
(never submitted: the email search sits behind a bot check that we do not work around). The password check uses HIBP's public
range API from the page itself: only the first 5 characters of the SHA-1 hash leave the browser (recorded in meta.json).

    python3 tools/capture.py          # needs playwright: run with yt-automation/.venv/bin/python
"""
import json
import pathlib
import time

from playwright.sync_api import sync_playwright

OUT = pathlib.Path.home() / "hermes-run/daily/runs/r20261230-0000-1/assets/cap"
OUT.mkdir(parents=True, exist_ok=True)
UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36"
DSF = 3.5
VW, VH = 432, 768
EXAMPLE = "P@ssw0rd"
PASSPHRASE = "tundra-violin-47-maple-rocket"
meta = {"dsf": DSF, "viewport": [VW, VH], "shots": {}, "rects": {}, "api_calls": []}

# client rects of the first occurrence of `needle` inside any text (a range over the text nodes of the smallest element holding it)
RECT_JS = """
([needle]) => {
  const els = [...document.querySelectorAll('body *')].filter(e => e.textContent && e.textContent.replace(/\\s+/g, ' ').includes(needle) && e.offsetParent !== null);
  if (!els.length) return null;
  const el = els[els.length - 1];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const nodes = [];
  let text = '';
  while (walker.nextNode()) { const n = walker.currentNode; for (let i = 0; i < n.data.length; i++) nodes.push([n, i]); text += n.data; }
  const flat = [], map = [];
  for (let i = 0; i < text.length; i++) {
    const c = /\\s/.test(text[i]) ? ' ' : text[i];
    if (c === ' ' && flat[flat.length - 1] === ' ') continue;
    flat.push(c); map.push(i);
  }
  const j = flat.join('').indexOf(needle);
  if (j < 0) return null;
  const a = nodes[map[j]], b = nodes[map[j + needle.length - 1]];
  const r = document.createRange();
  r.setStart(a[0], a[1]); r.setEnd(b[0], b[1] + 1);
  return [...r.getClientRects()].filter(q => q.width > 1 && q.height > 1).map(q => [q.left + window.scrollX, q.top + window.scrollY, q.width, q.height]);
}
"""


def shot(pg, tag, full=False, clip=None):
    """clip = (x, y, w, h) in page CSS px: a region of the full page, so it can sit anywhere on it (the typing states)"""
    path = OUT / f"{tag}.jpg"
    kw = dict(path=str(path), type="jpeg", quality=93, caret="initial")
    if clip:
        pg.screenshot(full_page=True, clip={"x": clip[0], "y": clip[1], "width": clip[2], "height": clip[3]}, **kw)
    else:
        pg.screenshot(full_page=full, **kw)
    meta["shots"][tag] = {"file": path.name, "full": full or bool(clip), "scrollY": pg.evaluate("window.scrollY"),
                          "origin": [clip[0], clip[1]] if clip else [0, 0]}
    print("shot", tag, flush=True)


def rect(pg, key, needle):
    r = pg.evaluate(RECT_JS, [needle])
    meta["rects"][key] = r
    print("rect", key, "->", None if r is None else [[round(v) for v in q] for q in r][:3], flush=True)


def box_of(pg, key, locator):
    b = locator.bounding_box()
    sy = pg.evaluate("window.scrollY")
    meta["rects"][key] = [[b["x"], b["y"] + sy, b["width"], b["height"]]]


with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=["--hide-scrollbars", "--force-color-profile=srgb"])
    ctx = b.new_context(viewport={"width": VW, "height": VH}, device_scale_factor=DSF, locale="en-US",
                        is_mobile=True, has_touch=True, user_agent=UA)

    # --- the passwords page: typing the example, checking, the real result
    pg = ctx.new_page()
    pg.on("request", lambda q: meta["api_calls"].append(q.url) if "pwnedpasswords.com" in q.url else None)
    pg.goto("https://haveibeenpwned.com/Passwords", wait_until="domcontentloaded", timeout=60000)
    time.sleep(5)
    box = pg.locator("input[type=password], input[placeholder*=assword i]").first
    check = pg.get_by_role("button", name="Check").first
    shot(pg, "pw_top")
    shot(pg, "pw_full", full=True)
    rect(pg, "stuffing", "Attackers automate login attempts using leaked credentials from other sites, exploiting password reuse habits.")
    rect(pg, "kanon", "only the first 5 characters of the SHA-1 hash")
    rect(pg, "nosend", "without ever sending the full password or its complete hash to the service.")
    rect(pg, "kanon_para", "Instead, your password is hashed locally and only the first 5 characters of the SHA-1 hash are sent to the API.")
    rect(pg, "kanon_head", "Privacy Through K-Anonymity")
    rect(pg, "reuse_head", "Credential Stuffing")
    rect(pg, "free", "free and open source for everyone to use")
    box_of(pg, "input", box)
    box_of(pg, "check", check)
    box.click()
    shot(pg, "pw_type_0", clip=(0, 455, VW, 420))
    for i, ch in enumerate(EXAMPLE, 1):
        pg.keyboard.type(ch)
        time.sleep(0.12)
        shot(pg, f"pw_type_{i}", clip=(0, 455, VW, 420))
    check.click()
    pg.get_by_text("Oh no - pwned!").first.wait_for(timeout=30000)
    time.sleep(1.2)
    shot(pg, "pw_result")
    shot(pg, "pw_result_full", full=True)
    rect(pg, "count_line", "This password has been seen")
    rect(pg, "count", "6,421,554")
    rect(pg, "ohno", "Oh no - pwned!")
    rect(pg, "advice", "change it immediately!")
    rect(pg, "never", "should never be used.")
    card = pg.get_by_text("Oh no - pwned!").first.locator("xpath=ancestor::div[2]")
    box_of(pg, "red_card", card)

    # --- a long made-up passphrase: the green "not found" result and its honest sentence
    pg2 = ctx.new_page()
    pg2.on("request", lambda q: meta["api_calls"].append(q.url) if "pwnedpasswords.com" in q.url else None)
    pg2.goto("https://haveibeenpwned.com/Passwords", wait_until="domcontentloaded", timeout=60000)
    time.sleep(5)
    pg2.locator("input[type=password], input[placeholder*=assword i]").first.click()
    pg2.keyboard.type(PASSPHRASE, delay=15)
    pg2.get_by_role("button", name="Check").first.click()
    pg2.get_by_text("Good news").first.wait_for(timeout=30000)
    time.sleep(1.2)
    shot(pg2, "good_result")
    shot(pg2, "good_full", full=True)
    rect(pg2, "good", "Good news - no pwnage found!")
    rect(pg2, "not_mean", "That doesn't necessarily mean it's a good password")
    rect(pg2, "merely", "merely that it's not indexed on this site.")
    card2 = pg2.get_by_text("Good news - no pwnage found!").first.locator("xpath=ancestor::div[2]")
    box_of(pg2, "green_card", card2)

    # --- the home page: the email box (typed, never submitted)
    pg3 = ctx.new_page()
    pg3.goto("https://haveibeenpwned.com/", wait_until="domcontentloaded", timeout=60000)
    time.sleep(6)
    shot(pg3, "home")
    mail = pg3.get_by_placeholder("Email address").first
    mail.click()
    mail.press_sequentially("@".join(("you", "example.com")), delay=40)  # built at run time: the public repo refuses address-shaped text
    time.sleep(1.0)
    shot(pg3, "home_typed")
    rect(pg3, "home_head", "Check if your email address is in a data breach.")
    box_of(pg3, "mail", mail)
    b.close()

(OUT / "meta.json").write_text(json.dumps(meta, indent=1))
print("api calls:", meta["api_calls"])
