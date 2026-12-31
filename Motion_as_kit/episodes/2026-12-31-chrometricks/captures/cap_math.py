"""Item 5: answers in the address bar as you type (cups, oven temperature, a split bill), typed letter by letter."""
from common import *  # noqa: F401,F403

QUERIES = (("cups", "2 cups in milliliters"), ("oven", "350 f in c"), ("bill", "86 / 4"))
NAME = "math"
if len(sys.argv) > 1 and sys.argv[1] == "percent":
    QUERIES, NAME = (("percent", "18% of 240"),), "percent"

with session(NAME, url="about:blank", settle=5) as d:
    d.press("ctrl+t")
    time.sleep(2)
    for k, (tag, q) in enumerate(QUERIES):
        if k:
            d.press("ctrl+w")
            time.sleep(0.8)
            d.press("ctrl+t")
            time.sleep(1.5)
        d.move(1885, 1000)
        d.shot(tag + ":empty", wait=0.4, show_cursor=False)
        for i, ch in enumerate(q):
            d.key_char(ch)
            time.sleep(0.05)
            if i % 3 == 2 or i == len(q) - 1:
                d.shot(tag + ":type", wait=0.25, show_cursor=False)
        time.sleep(2.0)
        d.shot(tag + ":answer", wait=0.5, show_cursor=False)
