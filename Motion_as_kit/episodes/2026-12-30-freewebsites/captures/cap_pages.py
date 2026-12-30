"""The real pages behind the head fakes and catches (no fake UI): Zety's help page, Resume.io's pricing, Gmail Help on big
attachments and WeTransfer's plan limits.  For each: the page scrolled to the sentence, with its box (mark "<tag>-box").

    python3 ~/hermes-run/bin/runslot -- ~/hermes-run/venv-media/bin/python captures/cap_pages.py [tag ...]
"""
import re
import sys
import time

from common import recorder

PAGES = {
    "zety": ("https://zety.com/help-center/subscription", r"active subscription"),
    "resumeio": ("https://resume.io/pricing", r"Downloads only in TXT"),
    "gmail": ("https://support.google.com/mail/answer/6584?hl=en", r"adds it as a Google Drive link"),
    "wetransfer": ("https://wetransfer.com/help-center/subscriptions/plan-limits", r"3 GB in any 30-day"),
    "pdf24tools": ("https://tools.pdf24.org/en/", r"^Add watermark$"),
}
# more boxes to mark on a page (mark "<tag>:<text>"), for rings that follow the narration
EXTRA = {"pdf24tools": ["Split PDF", "Images to PDF", "PDF to Word", "Protect PDF", "Rotate PDF pages", "Remove PDF pages",
                        "Add watermark", "Add page numbers", "PDF OCR", "Merge PDF", "Sign PDF", "Compress PDF"]}
# cookie walls in the way of the sentence: the plainest "no" button, else "accept", on the recording's own throw-away profile
DISMISS = re.compile(r"^(reject all|decline all|deny|only necessary|necessary only|reject|decline|accept all|accept|got it|ok|i agree)$", re.I)

r = recorder("pages", width=1440, height=810, block_ads=True)
pg = r.page
for tag in sys.argv[1:] or PAGES:
    url, phrase = PAGES[tag]
    try:
        pg.goto(url, wait_until="domcontentloaded", timeout=60000)
    except Exception as e:  # a slow third party keeps the load open: the page is usually readable anyway
        print(tag, "load:", str(e).splitlines()[0])
    time.sleep(5)
    buttons = pg.get_by_role("button", name=DISMISS)
    for i in range(min(buttons.count(), 4)):
        try:
            if buttons.nth(i).is_visible():
                buttons.nth(i).click(timeout=3000)
                time.sleep(1.5)
                break
        except Exception:
            pass
    hit = pg.get_by_text(re.compile(phrase, re.I)).first
    try:
        hit.scroll_into_view_if_needed(timeout=20000)
    except Exception as e:
        print(tag, "MISSING:", phrase, str(e).splitlines()[0])
        r.shot(tag + "-missing", show_cursor=False)
        continue
    pg.evaluate("([el]) => el.scrollIntoView({block: 'center'})", [hit.element_handle()])
    time.sleep(1.5)
    b = hit.bounding_box()
    r.mark(tag + "-box", [b["x"] - 6, b["y"] - 6, b["x"] + b["width"] + 6, b["y"] + b["height"] + 6])
    for name in EXTRA.get(tag, []):
        other = pg.get_by_text(name, exact=True)
        for i in range(other.count()):
            o = other.nth(i).bounding_box()
            if o and 0 <= o["y"] < 810:
                r.mark(f"{tag}:{name}", [o["x"] - 6, o["y"] - 6, o["x"] + o["width"] + 6, o["y"] + o["height"] + 6])
                break
    r.shot(tag, show_cursor=False)
    print(tag, "ok", [round(v) for v in (b["x"], b["y"], b["width"], b["height"])])
r.close()
