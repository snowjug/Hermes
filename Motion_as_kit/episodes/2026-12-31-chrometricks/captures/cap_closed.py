"""Item 1 (and the hook): type into the GOV.UK contact form, close its tab, bring it back with Ctrl+Shift+T,
press again for the one closed before it, load the form fresh (empty), close and restore a whole window, the strip menu."""
from common import *  # noqa: F401,F403

FORM = "https://www.gov.uk/contact/govuk"
TEXT = ("I was trying to renew my passport and the page kept timing out. I tried three times, on two different days. "
        "Could someone please check what is going wrong? Thank you!")
TABX = (260, 498, 736)  # the close buttons of the first three tabs
CLEAR = (1885, 640)     # a blank margin: nothing to hover


def show_box(page):
    page.evaluate("() => { const t = document.querySelector('textarea'); window.scrollBy(0, t.getBoundingClientRect().top - 430); }")
    time.sleep(1.2)


with session("closed", url="https://en.wikipedia.org/wiki/Golden_Retriever", settle=7) as d:
    go(d, "https://en.wikipedia.org/wiki/Lisbon", 4)
    go(d, FORM, 6)
    page = d.page("gov.uk")
    dismiss_banners(page)
    show_box(page)
    d.shot("start:three-tabs", wait=1)
    d.click(TABX[1], 20, tag="lisbon:close", wait=0.8)  # Lisbon goes first, so it is under the form in the closed stack
    d.move(*CLEAR)
    time.sleep(0.8)
    page = d.page("gov.uk")
    show_box(page)
    box_mark(d, "textarea", d.box(page, "textarea"))
    x, y = d.center(page, "textarea")
    d.shot("form:empty", wait=0.5, cursor=(x + 40, y + 60))
    d.click(x - 150, y - 45, tag="form:focus", wait=0.5)
    d.type(TEXT, tag="form:type", every=6, delay=0.01)
    d.shot("form:typed", wait=1.0)
    d.click(TABX[1], 20, tag="form:close", wait=0.3)
    d.move(*CLEAR)
    d.shot("form:closed", wait=1.2)
    d.press("ctrl+shift+t")
    d.shot("restore1", wait=0.25)
    d.shot("restore1:done", wait=4.5)
    d.press("ctrl+shift+t")
    d.shot("restore2:done", wait=5)
    go(d, FORM, 6)
    d.reconnect()
    for p in d.pages():
        if "gov.uk" in p.url:
            try:
                show_box(p)
            except Exception:
                pass
    d.shot("fresh:empty", wait=1, cursor=(x + 40, y + 60))
    d.press("ctrl+w")
    time.sleep(1.5)
    d.press("ctrl+n")
    time.sleep(2)
    d.type("https://en.wikipedia.org/wiki/K2\n", delay=0.004)
    time.sleep(3)
    go(d, "https://en.wikipedia.org/wiki/Tent", 3)
    go(d, "https://en.wikipedia.org/wiki/Banana_bread", 4)
    d.move(*CLEAR)
    d.shot("window:open", wait=1)
    d.press("ctrl+shift+w")
    d.move(*CLEAR)
    d.shot("window:closed", wait=2)
    d.press("ctrl+shift+t")
    d.move(*CLEAR)
    d.shot("window:back", wait=5)
    d.press("ctrl+w")
    time.sleep(2)
    d.right_click(1350, 20, tag="strip", wait=1.5)
    d.shot("strip:menu", wait=0.5)
    d.press("esc")
    time.sleep(0.5)
