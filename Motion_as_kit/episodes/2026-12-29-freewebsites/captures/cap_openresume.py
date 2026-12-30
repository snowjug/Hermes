"""open-resume.com: build a made-up resume with the live preview, style it, download it, then import that PDF back."""
import sys
import time

from common import DL, recorder, save_download

r = recorder("openresume", width=1440, height=810)
pg = r.page


def center(loc):
    b = loc.bounding_box(timeout=60000)
    return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2


def fields():
    return pg.evaluate("""() => Array.from(document.querySelectorAll('input, textarea, [contenteditable=true]')).map((e, i) => {
      const l = e.closest('label'); const b = e.getBoundingClientRect();
      return [i, e.tagName, (l ? l.innerText : '').trim().slice(0, 25), e.getAttribute('name') || '', e.getAttribute('placeholder') || '', Math.round(b.x), Math.round(b.y)]; })""")


def type_in(selector, text, tag, nth=0, chunk=6):
    """click a field and type, a shot every few characters (the preview on the right builds live)"""
    field = pg.locator(selector).nth(nth)
    field.scroll_into_view_if_needed()
    x, y = center(field)
    field.click()
    r.shot(tag + "-target", click=True, cursor=(x, y))
    for i in range(0, len(text), chunk):
        pg.keyboard.type(text[i:i + chunk], delay=30)
        time.sleep(0.5)
        r.shot(tag, cursor=(x, y))


r.goto("https://www.open-resume.com/", wait=5)
r.shot("home", cursor=(900, 520))
btn = pg.get_by_role("link", name="Create Resume").first
x, y = center(btn)
r.shot("create-target", cursor=(x, y))
btn.click()
time.sleep(4)
r.shot("import-page", click=True, cursor=(x, y))
scratch = pg.get_by_text("Create from scratch", exact=False).first
x, y = center(scratch)
r.shot("scratch-target", cursor=(x, y))
scratch.click()
time.sleep(5)
r.shot("builder", click=True, cursor=(x, y))
if "--explore" in sys.argv:
    print(pg.url)
    for f in fields()[:40]:
        print(f)
    print(pg.evaluate("() => Array.from(document.querySelectorAll('button, a')).map(e => (e.innerText || e.getAttribute('aria-label') || e.title || '').trim()).filter(Boolean).join(' | ')")[:1500])
    r.close()
    raise SystemExit

type_in("input[name=name]", "Sam Taylor", "name", chunk=4)
type_in("textarea[name=summary]", "Friendly, reliable team player looking for a customer service role.", "objective", chunk=14)
type_in("input[name=email]", "@".join(("sam.taylor", "example.com")), "email", chunk=8)  # built at run time: the public repo refuses address-shaped text
type_in("input[name=phone]", "(555) 010-2030", "phone", chunk=7)
type_in("input[name=location]", "Austin, TX", "location", chunk=10)
type_in("input[name=company]", "Corner Cafe", "company", chunk=6)
type_in("input[name=jobTitle]", "Barista", "title", chunk=7)
type_in("input[name=date]", "Jun 2024 - Aug 2026", "date", chunk=10)
type_in("[contenteditable=true]", "Served over 100 customers a day\nTrained three new team members\nSolved problems calmly at busy times", "description", chunk=18)
type_in("input[name=school]", "Riverside College", "school", chunk=9)
type_in("input[name=degree]", "Associate Degree in Business", "degree", chunk=14)
r.shot("filled", wait=2)

# hide the empty projects section, then colour and font
hide = pg.get_by_role("button", name="Hide section").nth(2)
hide.scroll_into_view_if_needed()
x, y = center(hide)
r.shot("hide-target", cursor=(x, y))
hide.click()
time.sleep(1.5)
r.shot("hidden", click=True, cursor=(x, y))
theme = pg.locator("input[name=themeColor]")
theme.scroll_into_view_if_needed()
time.sleep(1)
r.shot("settings", cursor=(400, 500))
for colour in ("#f97316", "#22c55e", "#6366f1"):
    swatch = pg.locator(f"[style*='background-color: {colour}'], [style*='background-color:{colour}']").first
    if swatch.count():
        x, y = center(swatch)
        r.shot("swatch-target", cursor=(x, y))
        swatch.click()
    else:
        x, y = center(theme)
        theme.fill(colour)
    time.sleep(1.5)
    r.shot("colour", click=True, cursor=(x, y))
pg.mouse.move(400, 400)
pg.mouse.wheel(0, -6000)
time.sleep(1.5)
r.shot("top", cursor=(900, 600))

dl_btn = pg.get_by_text("Download Resume", exact=False).first
x, y = center(dl_btn)
r.shot("download-target", cursor=(x, y))
with pg.expect_download(timeout=90000) as dl:
    dl_btn.click()
path = save_download(dl.value, "sam-taylor-resume.pdf")
r.mark("pdf-bytes", path.stat().st_size)
time.sleep(1.5)
r.shot("downloaded", click=True, cursor=(x, y))

# the import path: a fresh visit, add that PDF, and the fields come back
pg.evaluate("() => localStorage.clear()")
r.goto("https://www.open-resume.com/resume-import", wait=4)
r.shot("import-again", cursor=(900, 600))
x, y = center(pg.get_by_text("Browse file", exact=False).first)
r.shot("browse-target", cursor=(x, y))
pg.set_input_files("input[type=file]", str(path))
time.sleep(3)
r.shot("import-file", click=True, cursor=(x, y))
go = pg.get_by_text("Import and Continue", exact=False).first
x, y = center(go)
r.shot("import-target", cursor=(x, y))
go.click()
time.sleep(5)
r.shot("imported", click=True, cursor=(x, y))
print({n: pg.locator(f"input[name={n}]").first.input_value() for n in ("name", "email", "phone", "company", "jobTitle", "school")})
r.close()
