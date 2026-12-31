"""Item 7: two dozen tabs shrunk to icons; Ctrl+Shift+A, type "tent", Enter; the recently closed list; pin a tab."""
from common import *  # noqa: F401,F403

FIRST = "https://www.gov.uk/"
TABS = ["https://www.python.org/", "https://www.nasa.gov/", "https://archive.org/", "https://www.openstreetmap.org/",
        "https://www.gutenberg.org/", "https://developer.mozilla.org/en-US/", "https://www.who.int/",
        "https://en.wikipedia.org/wiki/Tent", "https://www.khanacademy.org/", "https://www.un.org/en", "https://www.weather.gov/",
        "https://www.nhs.uk/", "https://www.bbc.com/news", "https://www.nps.gov/", "https://www.loc.gov/",
        "https://en.wikipedia.org/wiki/Coffee", "https://www.apple.com/", "https://www.mozilla.org/en-US/",
        "https://www.unesco.org/en", "https://www.duolingo.com/", "https://www.theguardian.com/international",
        "https://www.w3.org/", "https://www.gimp.org/", "https://inkscape.org/", "https://www.libreoffice.org/",
        "https://www.videolan.org/", "https://www.eff.org/", "https://openlibrary.org/", "https://www.timeanddate.com/",
        "https://en.wikipedia.org/wiki/Paris", "https://en.wikipedia.org/wiki/Moon", "https://en.wikipedia.org/wiki/Chess",
        "https://en.wikipedia.org/wiki/Lighthouse", "https://ubuntu.com/", "https://www.iana.org/",
        "https://en.wikipedia.org/wiki/Golden_Retriever", "https://www.allrecipes.com/"]

with session("search", url=FIRST, settle=6) as d:
    ctx = d.browser().contexts[0]
    for u in TABS:
        p = ctx.new_page()
        try:
            p.goto(u, wait_until="domcontentloaded", timeout=30000)
            time.sleep(1.2 if "wikipedia" in u else 0.3)
            title = p.title()
            if any(s in title for s in ("Just a moment", "Error", "Access Denied", "Attention Required", "403")):
                print("drop", u, title)
                p.close()
        except Exception as e:
            print("skip", u, str(e)[:80])
            p.close()
    time.sleep(5)
    d.press("ctrl+w")   # close the last one (Allrecipes): it shows under "Recently closed"
    time.sleep(1.5)
    d.press("ctrl+3")   # NASA: a calm page with no adverts or banners to start the search from
    time.sleep(2.5)
    d.move(1885, 700)
    d.shot("tabs", wait=1.5)
    d.press("ctrl+shift+a")
    d.shot("search:open", wait=4.0)
    for i, ch in enumerate("tent"):
        d.key_char(ch)
        d.shot("search:type", wait=0.5)
    d.press("enter")
    d.shot("search:found", wait=2.5)
    d.press("ctrl+f")
    time.sleep(1.0)
    d.type("shelter", delay=0.12)
    d.shot("find:shelter", wait=1.5)
    d.press("esc")
    time.sleep(0.8)
    d.click(1885, 700, wait=0.8)  # the find bar leaves a link focused: click the empty margin
    d.press("ctrl+shift+a")
    d.shot("search:list", wait=3.0)
    d.scroll(40, 170, 500)
    d.move(1885, 700)  # off the list, or a tooltip covers it
    d.shot("search:recent", wait=1.2)
    d.press("esc")
    time.sleep(1)
    d.right_click(70, 20, tag="pin:menu", wait=1.2)
    d.click(128, 243, tag="pin:pick", wait=2)
    d.move(1885, 700)
    d.shot("pinned", wait=1)
