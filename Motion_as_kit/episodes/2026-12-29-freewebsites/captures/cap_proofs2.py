"""more proof frames: the video cutter's Merge Videos tool, and the AudioMass maker's own words."""
import time

from common import recorder

r = recorder("proofs2", width=1440, height=810)
pg = r.page


def show(url, needle, name):
    """scroll so that the element containing needle sits mid-screen; record its box"""
    if url:
        r.goto(url, wait=6)
    handle = pg.get_by_text(needle, exact=False).filter(visible=True).first.element_handle(timeout=30000)
    handle.evaluate("e => e.scrollIntoView({block: 'center'})")
    time.sleep(1.5)
    b = handle.bounding_box()
    r.mark(f"{name}-box", [round(b["x"] - 14, 1), round(b["y"] - 10, 1), round(b["x"] + b["width"] + 14, 1), round(b["y"] + b["height"] + 10, 1)])
    r.shot(name, show_cursor=False)
    print(name, [round(v) for v in (b["x"], b["y"], b["width"], b["height"])])


show("https://online-video-cutter.com/merge-videos", "Video Merger", "merge-videos")
show("https://audiomass.co/about.html", "runs locally in the browser", "am-local")
show(None, "not particularly well-optimized for mobile", "am-mobile")
r.close()
