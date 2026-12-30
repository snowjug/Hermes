"""open-resume.com/resume-parser: drop the sample résumé in and show the details the parser reads from it."""
import time

from common import DL, recorder

r = recorder("parser", width=1440, height=810)
pg = r.page
r.goto("https://www.open-resume.com/resume-parser", wait=6)
r.shot("parser-home", show_cursor=False)
pg.locator("input[type=file]").first.set_input_files(str(DL / "sam-taylor-resume.pdf"))
pg.get_by_text("Sam Taylor", exact=False).nth(1).wait_for(timeout=60000)
time.sleep(3)
r.shot("parser-loaded", show_cursor=False)

heading = pg.get_by_text("Resume Parsing Results", exact=False).first
table = heading.element_handle().evaluate_handle("e => e.parentElement.querySelector('table') || e.nextElementSibling").as_element()
table.evaluate("e => e.scrollIntoView({block: 'start'})")
pg.mouse.wheel(0, -90)
time.sleep(1.5)
b = table.bounding_box()
r.mark("parser-table-box", [round(b["x"] - 8, 1), round(b["y"] - 8, 1), round(b["x"] + b["width"] + 8, 1), round(min(b["y"] + b["height"], 810) + 4, 1)])
r.shot("parser-result", show_cursor=False)
print("table", [round(v) for v in (b["x"], b["y"], b["width"], b["height"])])
print(pg.evaluate("() => document.body.innerText").split("Resume Parsing Results", 1)[1][:700].replace("\n", " | "))
r.close()
