"""the sites' own words we quote on screen, each with the box of the sentence (marks "<name>-box")."""
import time

from common import recorder

r = recorder("proofs", width=1440, height=810)
pg = r.page


def show(url, needle, name, climb=0):
    """scroll so that the element containing needle sits mid-screen; record its box (climb parents for a heading+text block)"""
    if url:
        r.goto(url, wait=6)
    loc = pg.get_by_text(needle, exact=False).filter(visible=True).first
    handle = loc.element_handle(timeout=30000)
    for _ in range(climb):
        handle = handle.evaluate_handle("e => e.parentElement").as_element()
    handle.evaluate("e => e.scrollIntoView({block: 'center'})")
    time.sleep(1.5)
    b = handle.bounding_box()
    r.mark(f"{name}-box", [round(b["x"] - 14, 1), round(b["y"] - 10, 1), round(b["x"] + b["width"] + 14, 1), round(b["y"] + b["height"] + 10, 1)])
    r.shot(name, show_cursor=False)
    print(name, [round(v) for v in (b["x"], b["y"], b["width"], b["height"])])


show("https://squoosh.app/", "Images never leave your device", "squoosh-secure")
show("https://online-video-cutter.com/", "automatically deleted", "cutter-deleted")
show("https://tools.pdf24.org/en/", "100% free of charge", "pdf24-free", climb=1)
show(None, "completely removed", "pdf24-deleted")
show("https://www.open-resume.com/", "stores data locally", "resume-local")
r.close()
