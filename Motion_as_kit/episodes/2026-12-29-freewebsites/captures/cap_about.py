"""audiomass.co/about.html on a narrow window (640x360 at 3x), so the maker's quoted sentences are readable on a phone."""
import time

from common import recorder

r = recorder("about", width=640, height=360, dsf=3)
pg = r.page
r.goto("https://audiomass.co/about.html", wait=6)
for needle, name in (("runs locally in the browser", "am-local"), ("not particularly well-optimized for mobile", "am-mobile")):
    handle = pg.get_by_text(needle, exact=False).filter(visible=True).first.element_handle(timeout=30000)
    handle.evaluate("e => e.scrollIntoView({block: 'center'})")
    time.sleep(1.5)
    # the box of the quoted words only (not the whole paragraph)
    b = handle.evaluate("""(el, needle) => {
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let node; while ((node = walk.nextNode())) { const i = node.data.indexOf(needle); if (i >= 0) {
        const range = document.createRange(); range.setStart(node, i); range.setEnd(node, i + needle.length);
        const rs = [...range.getClientRects()];
        return [Math.min(...rs.map(x => x.left)), Math.min(...rs.map(x => x.top)), Math.max(...rs.map(x => x.right)), Math.max(...rs.map(x => x.bottom))]; } }
      return null; }""", needle)
    if b is None:
        raise SystemExit(f"words not found: {needle}")
    r.mark(f"{name}-box", [round(b[0] - 6, 1), round(b[1] - 4, 1), round(b[2] + 6, 1), round(b[3] + 4, 1)])
    r.shot(name, show_cursor=False)
    print(name, [round(v) for v in b])
r.close()
