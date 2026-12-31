"""Item 2's news example (an article with adverts, then reading mode) and item 6's form next to its instructions."""
from common import *  # noqa: F401,F403

with session("news", url="https://www.theguardian.com/science", settle=8) as d:
    d.click(636, 1038, wait=2)   # "Yes, I accept" on the consent wall (inside an iframe)
    page = d.page("theguardian")
    links = page.evaluate("() => [...document.querySelectorAll('a[href*=\"/science/2026/\"]')].map(a => a.href)")
    calm = [u for u in links if not any(w in u for w in ("drug", "death", "die", "cancer", "war", "virus", "abuse", "kill", "risk", "disease", "health", "trump"))]
    href = calm[0]
    href = href if href.startswith("http") else "https://www.theguardian.com" + href
    print("article:", href)
    d.press("ctrl+l")
    d.type(href + "\n", delay=0.002)
    time.sleep(9)
    d.move(1885, 700)
    d.shot("news:page", wait=2.5)
    d.scroll(3, 960, 700)
    d.shot("news:page-scrolled", wait=1.5)
    d.right_click(1700, 600, wait=1.2)
    d.click(1664, 854, wait=6)
    d.move(1885, 1000)
    d.shot("news:reading", wait=1.5)

FORM = "https://www.gov.uk/contact/govuk"
HELP = "https://www.gov.uk/help"
COOKIES = ("Reject additional cookies", "Hide cookie message", "Hide this message", "Hide")
if "news-only" in sys.argv:
    raise SystemExit
with session("formsplit", url=FORM, settle=7) as d:
    dismiss_banners(d.page("contact"), names=COOKIES)
    go(d, HELP, 4)
    d.reconnect()
    dismiss_banners(d.page("gov.uk/help"), names=COOKIES)
    d.click(150, 20, wait=1.5)
    d.right_click(160, 20, wait=1.2)
    d.click(283, 70, wait=3)
    d.click(1437, 224, wait=4)
    d.move(1885, 700)
    d.shot("side", wait=1.5)
    d.scroll(4, 480, 700)
    d.shot("side:scrolled", wait=1.2)
