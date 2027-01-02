"""capture.py: real captures of https://workout.cool for this Short (no account; nothing on the page is edited).

A phone-sized browser (540x1300 css at 2x), reduced motion (which stops the site's seasonal snow). Taps and typing are done by
this script on the real site, in one real session per path. Screenshots and the element boxes (meta.json, css px) go to the run
folder, never into git.

    bin/runslot -- yt-automation/.venv/bin/python Motion_as_kit/episodes/2027-01-02-workoutcool-short/tools/capture.py [demo|bw|premium ...]
"""
import json
import pathlib
import sys

from playwright.sync_api import sync_playwright

OUT = pathlib.Path.home() / "hermes-run/daily/runs/r20270102-0320-1/assets/cap"
OUT.mkdir(parents=True, exist_ok=True)
URL = "https://workout.cool/en"
META_PATH = OUT / "meta.json"
META = json.loads(META_PATH.read_text()) if META_PATH.exists() else {}

# centre of the first hit area of each muscle group + the boxes of all its visible parts (to draw glows and rings)
MUSCLES_JS = """() => { const out = {};
  for (const p of document.querySelectorAll('[data-elem]')) {
    const b = p.getBoundingClientRect();
    if (b.width > 4) (out[p.getAttribute('data-elem')] = out[p.getAttribute('data-elem')] || []).push([b.x, b.y, b.width, b.height]);
  }
  return out; }"""

# how many visible muscle parts are painted blue (the site's selected colour)
BLUE_JS = """() => [...document.querySelectorAll('path')].filter(p => { const m = getComputedStyle(p).fill.match(/\\d+/g);
  return m && +m[2] > 200 && +m[0] < 120 && p.getBoundingClientRect().width > 4; }).length"""

# the card (ancestor) around an element with exactly this text, once it is at least minh tall
CARD_JS = """([text, minh, minw]) => { const e = [...document.querySelectorAll('*')].find(x => x.childElementCount === 0 && x.textContent.trim() === text);
  if (!e) return null; let n = e; while (n && n.parentElement) { const b = n.getBoundingClientRect(); if (b.height >= minh && b.width >= minw) break; n = n.parentElement; }
  const b = n.getBoundingClientRect(); return [b.x, b.y + window.scrollY, b.width, b.height]; }"""


def box(loc):
    b = loc.bounding_box()
    return [b["x"], b["y"], b["width"], b["height"]] if b else None


def context(browser, height=1300, scale=2, width=540):
    return browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=scale, is_mobile=True,
                               has_touch=True, locale="en-US", timezone_id="America/New_York", reduced_motion="reduce")


def shot(pg, name, **kw):
    pg.screenshot(path=str(OUT / f"{name}.png"), timeout=90000, animations="disabled", **kw)
    print("shot", name, flush=True)


def tap_until(pg, x, y, ready, tries=8):
    """tap (x, y) until ready() is true (the page may still be hydrating on a loaded VM)"""
    for _ in range(tries):
        pg.mouse.click(x, y)
        pg.wait_for_timeout(300)
        pg.mouse.move(2, 300)                              # a hovered muscle is painted blue too: look away first
        pg.wait_for_timeout(700)
        if ready():
            return
    raise RuntimeError(f"tap at {x},{y} never took effect")


def centre(b):
    return b[0] + b[2] / 2, b[1] + b[3] / 2


def continue_enabled(pg):
    return pg.get_by_role("button", name="Continue").is_enabled()


def pick_equipment(pg, name, shot_none=None, shot_sel=None):
    pg.goto(URL, wait_until="domcontentloaded", timeout=90000)
    pg.get_by_text(name, exact=True).wait_for(timeout=60000)
    pg.wait_for_timeout(5000)
    cards = {}
    for n in ("Bodyweight", "Dumbbell", "Barbell", "Kettlebell", "Band", "Plate", "Pull-up bar", "Bench"):
        cards[n] = pg.evaluate(CARD_JS, [n, 100, 200])
    if shot_none:
        shot(pg, shot_none)
    tap_until(pg, *centre(cards[name]), lambda: continue_enabled(pg))
    pg.wait_for_timeout(700)
    if shot_sel:
        shot(pg, shot_sel)
    cont = box(pg.get_by_role("button", name="Continue"))
    return cards, cont


def to_muscles(pg, cont):
    tap_until(pg, *centre(cont), lambda: pg.get_by_text("Select the muscle(s)").count() > 0)
    pg.wait_for_timeout(2500)
    return pg.evaluate(MUSCLES_JS)


def selected_count(pg):
    return pg.evaluate(BLUE_JS)


def toggle_muscle(pg, muscles, name):
    """tap one of the muscle's parts until the selection changes (the centre of a two-sided group can be empty skin)"""
    before = selected_count(pg)
    for b in sorted(muscles[name], key=lambda b: b[2] * b[3]):
        if b[2] < 15 or b[3] < 15:
            continue
        try:
            tap_until(pg, *centre(b), lambda: selected_count(pg) != before, tries=2)
        except RuntimeError:
            continue
        pg.wait_for_timeout(600)
        return b
    raise RuntimeError(f"no part of {name} takes a tap")


def to_exercises(pg):
    cont = box(pg.get_by_role("button", name="Continue"))
    tap_until(pg, *centre(cont), lambda: pg.get_by_role("button", name="Start Workout").count() > 0)
    pg.wait_for_timeout(5000)
    rows = pg.evaluate("""() => { const names = [...document.querySelectorAll('*')].filter(x => x.childElementCount === 0 &&
        x.textContent.trim().length === 1 && 'CBAQSTFGHK'.includes(x.textContent.trim()) && x.getBoundingClientRect().width < 40);
      return names.map(e => { let n = e; while (n.parentElement && n.getBoundingClientRect().width < 440) n = n.parentElement;
        const b = n.getBoundingClientRect(); return [b.x, b.y, b.width, b.height, e.textContent.trim(), n.innerText.trim()]; }); }""")
    return rows


def demo(browser):
    ctx = context(browser)
    pg = ctx.new_page()
    m = META.setdefault("demo", {})
    m["cards"], cont = pick_equipment(pg, "Dumbbell", "eq_none", "eq_dumbbell")
    m["muscles"] = to_muscles(pg, cont)
    shot(pg, "map_none")
    for name in ("CHEST", "BICEPS"):
        toggle_muscle(pg, m["muscles"], name)
        shot(pg, "map_chest" if name == "CHEST" else "map_both")
    m["continue_muscles"] = box(pg.get_by_role("button", name="Continue"))
    m["rows"] = to_exercises(pg)
    shot(pg, "ex_list")
    m["start"] = box(pg.get_by_role("button", name="Start Workout"))
    tap_until(pg, *centre(m["start"]), lambda: pg.get_by_role("button", name="Finish Set").count() > 0)
    pg.wait_for_timeout(3000)
    inputs = pg.locator("input")
    reps, weight = None, None
    for i in range(inputs.count()):
        b = box(inputs.nth(i))
        if b and b[2] > 40:
            if reps is None:
                reps = i
            elif weight is None:
                weight = i
    m["reps"], m["weight"] = box(inputs.nth(reps)), box(inputs.nth(weight))
    for name, key in (("Exercise Progress", "progress"), ("Total Volume", "volume"), ("SET 1", "set")):
        m[key] = pg.evaluate(CARD_JS, [name, 120 if key != "set" else 150, 200])
    m["finish"] = box(pg.get_by_role("button", name="Finish Set"))
    shot(pg, "session_empty")
    inputs.nth(reps).fill("12")
    pg.wait_for_timeout(300)
    shot(pg, "session_reps")
    inputs.nth(weight).fill("10")
    pg.wait_for_timeout(600)
    shot(pg, "session_filled")
    tap_until(pg, *centre(m["finish"]), lambda: pg.get_by_role("button", name="Finish Set").count() == 0)
    pg.wait_for_timeout(2500)
    for name, key in (("Exercise Progress", "progress_done"), ("Total Volume", "volume_done"), ("Edit", "set_done")):
        m[key] = pg.evaluate(CARD_JS, [name, 120 if key != "set_done" else 300, 200])
    shot(pg, "session_done")
    pg.get_by_text("See instructions").first.click()
    pg.wait_for_timeout(4000)
    m["modal"] = pg.evaluate(CARD_JS, ["Video", 600, 400])
    shot(pg, "instr")
    ctx.close()


def cta(browser):
    """one muscle at a time on a fresh map, for the closing question"""
    ctx = context(browser)
    pg = ctx.new_page()
    m = META.setdefault("demo", {})
    cards, cont = pick_equipment(pg, "Dumbbell")
    muscles = to_muscles(pg, cont)
    m["muscles_cta"] = muscles
    for name in ("SHOULDERS", "ABDOMINALS", "QUADRICEPS", "BICEPS", "CHEST", "CALVES", "TRICEPS", "BACK", "GLUTES"):
        if name not in muscles:
            continue
        toggle_muscle(pg, muscles, name)
        shot(pg, f"map_one_{name.lower()}")
        toggle_muscle(pg, muscles, name)
    ctx.close()


def bw(browser):
    ctx = context(browser)
    pg = ctx.new_page()
    m = META.setdefault("bw", {})
    m["cards"], cont = pick_equipment(pg, "Bodyweight", None, "eq_bodyweight")
    muscles = to_muscles(pg, cont)
    for name in ("CHEST", "BICEPS"):
        toggle_muscle(pg, muscles, name)
    shot(pg, "map_bw")
    m["rows"] = to_exercises(pg)
    shot(pg, "ex_bw")
    ctx.close()


def thumb(browser):
    """the chest and biceps lit on the map at 4x, for a sharp thumbnail"""
    ctx = context(browser, scale=4)
    pg = ctx.new_page()
    cards, cont = pick_equipment(pg, "Dumbbell")
    muscles = to_muscles(pg, cont)
    for name in ("CHEST", "BICEPS"):
        toggle_muscle(pg, muscles, name)
    shot(pg, "map_both_4x", clip={"x": 0, "y": 500, "width": 540, "height": 500})
    ctx.close()


# the largest ancestor of each muscle badge that holds no other badge: that is the exercise row
ROWS_JS = """() => { const badges = [...document.querySelectorAll('*')].filter(x => x.childElementCount === 0 &&
    x.textContent.trim().length === 1 && 'CBAQSTFGHK'.includes(x.textContent.trim()) && x.getBoundingClientRect().width < 40 &&
    x.getBoundingClientRect().width > 10);
  return badges.map(e => { let n = e; while (n.parentElement && badges.filter(b => n.parentElement.contains(b)).length === 1) n = n.parentElement;
    const r = n.getBoundingClientRect(), s = e.getBoundingClientRect(), btn = n.querySelector('button');
    const b = btn ? btn.getBoundingClientRect() : null;
    return {row: [r.x, r.y, r.width, r.height], badge: [s.x, s.y, s.width, s.height], shuffle: b ? [b.x, b.y, b.width, b.height] : null,
    name: n.innerText.trim().split('\\n').pop()}; }); }"""


def demo360(browser):
    """the exercise list, the written steps and the live session on a 360 px wide phone at 3x (the site's own text reads 1.5x
    bigger there), all from one session"""
    ctx = context(browser, height=1300, scale=3, width=360)
    pg = ctx.new_page()
    m = META.setdefault("d360", {})
    pg.goto(URL, wait_until="domcontentloaded", timeout=90000)
    dumbbell = pg.get_by_text("Dumbbell", exact=True)
    dumbbell.wait_for(timeout=60000)
    pg.wait_for_timeout(5000)
    tap_until(pg, *centre(box(dumbbell)), lambda: continue_enabled(pg))
    muscles = to_muscles(pg, box(pg.get_by_role("button", name="Continue")))
    for name in ("CHEST", "BICEPS"):
        toggle_muscle(pg, muscles, name)
    to_exercises(pg)
    pg.set_viewport_size({"width": 540, "height": 1300})          # the list truncates names at 360 px: same session, wider
    pg.wait_for_timeout(2500)
    m["rows"] = pg.evaluate(ROWS_JS)
    shot(pg, "s_list")
    pg.set_viewport_size({"width": 360, "height": 1300})
    pg.wait_for_timeout(2500)
    start = box(pg.get_by_role("button", name="Start Workout"))
    m["start"] = start
    tap_until(pg, *centre(start), lambda: pg.get_by_role("button", name="Finish Set").count() > 0)
    pg.wait_for_timeout(3000)
    inputs = pg.locator("input")
    fields = [i for i in range(inputs.count()) if (box(inputs.nth(i)) or [0, 0, 0])[2] > 30]
    reps, weight = fields[0], fields[1]
    for name, key, minh, minw in (("Exercise Progress", "progress", 90, 130), ("Total Volume", "volume", 90, 130), ("SET 1", "set", 150, 250)):
        m[key] = pg.evaluate(CARD_JS, [name, minh, minw])
    inputs.nth(reps).fill("12")
    inputs.nth(weight).fill("10")
    pg.wait_for_timeout(600)
    m["finish"] = box(pg.get_by_role("button", name="Finish Set"))
    shot(pg, "s_filled")
    tap_until(pg, *centre(m["finish"]), lambda: pg.get_by_role("button", name="Finish Set").count() == 0)
    pg.wait_for_timeout(2500)
    for name, key, minh, minw in (("Exercise Progress", "progress_done", 90, 130), ("Total Volume", "volume_done", 90, 130), ("Edit", "set_done", 200, 250)):
        m[key] = pg.evaluate(CARD_JS, [name, minh, minw])
    m["scroll"] = pg.evaluate("() => window.scrollY")
    shot(pg, "s_done")
    pg.get_by_text("See instructions").first.click()
    pg.wait_for_timeout(4000)
    m["title"] = box(pg.locator("h2").last) if pg.locator("h2").count() else None
    m["video_tab"] = box(pg.get_by_text("Video", exact=True).last)
    m["steps"] = box(pg.locator("ol").last) if pg.locator("ol").count() else box(pg.locator("ul").last)
    m["modal"] = pg.evaluate("""() => { const t = [...document.querySelectorAll('ol, ul')].pop(); let n = t;
        while (n && n.parentElement && n.getBoundingClientRect().height < 500) n = n.parentElement;
        const r = n.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }""")
    shot(pg, "s_instr")
    ctx.close()


ALLOWED = {"DUMBBELL", "BENCH"}


def exercise_equipment(bodies):
    """[(english name, {equipment})] from the newest server response that lists the generated exercises"""
    for r in reversed(bodies):
        try:
            text = r.text()
        except Exception:
            continue
        if "EQUIPMENT" not in text:
            continue
        out = []

        def walk(o):
            if isinstance(o, dict):
                if "attributes" in o and ("nameEn" in o or "name" in o):
                    eq = {a["attributeValue"]["value"] for a in o["attributes"] if a["attributeName"]["name"] == "EQUIPMENT"}
                    out.append((o.get("nameEn") or o.get("name"), eq))
                for v in o.values():
                    walk(v)
            elif isinstance(o, list):
                for v in o:
                    walk(v)

        for line in text.splitlines():
            if ":" in line and "{" in line:
                try:
                    walk(json.loads(line.split(":", 1)[1]))
                except ValueError:
                    pass
        return out
    return []


def story(browser, tries=8):
    """one real session, from the empty equipment screen to the written steps: Bench + Dumbbell, chest + biceps. Retried until
    every listed move needs only what was ticked (the site includes a move if ANY of its equipment matches)"""
    for attempt in range(1, tries + 1):
        ctx = context(browser, height=1300, scale=3, width=540)
        pg = ctx.new_page()
        bodies = []
        pg.on("response", lambda r: bodies.append(r) if r.request.method == "POST" and "workout.cool" in r.url else None)
        m = {}
        pg.goto(URL, wait_until="domcontentloaded", timeout=90000)
        pg.get_by_text("Dumbbell", exact=True).wait_for(timeout=60000)
        pg.wait_for_timeout(5000)
        m["cards"] = {n: pg.evaluate(CARD_JS, [n, 100, 200]) for n in ("Bodyweight", "Dumbbell", "Barbell", "Kettlebell", "Band",
                                                                       "Plate", "Pull-up bar", "Bench")}
        shot(pg, "st_eq_none")
        tap_until(pg, *centre(m["cards"]["Bench"]), lambda: continue_enabled(pg))
        pg.wait_for_timeout(700)
        shot(pg, "st_eq_bench")
        pg.mouse.click(*centre(m["cards"]["Dumbbell"]))
        pg.mouse.move(2, 300)
        pg.wait_for_timeout(1200)
        shot(pg, "st_eq_both")
        muscles = to_muscles(pg, box(pg.get_by_role("button", name="Continue")))
        m["muscles"] = muscles
        shot(pg, "st_map_none")
        for name in ("CHEST", "BICEPS"):
            toggle_muscle(pg, muscles, name)
            shot(pg, "st_map_chest" if name == "CHEST" else "st_map_both")
        m["continue"] = box(pg.get_by_role("button", name="Continue"))
        to_exercises(pg)
        tags = {n: e for n, e in exercise_equipment(bodies)}
        for _ in range(40):                                        # shuffle out anything needing more than we ticked
            rows = pg.evaluate(ROWS_JS)
            bad = [r for r in rows if not (r["name"] in tags and tags[r["name"]] <= ALLOWED)]
            if not bad:
                break
            r = bad[0]
            print(f"shuffle {r['name']} {sorted(tags.get(r['name'], []))}", flush=True)
            before = len(bodies)
            pg.mouse.click(*centre(r["shuffle"]))
            pg.mouse.move(2, 300)
            for _ in range(20):
                pg.wait_for_timeout(500)
                if len(bodies) > before:
                    break
            pg.wait_for_timeout(1500)
            tags.update({n: e for n, e in exercise_equipment(bodies[before:])})
        rows = pg.evaluate(ROWS_JS)
        bad = [r["name"] for r in rows if not (r["name"] in tags and tags[r["name"]] <= ALLOWED)]
        print(f"attempt {attempt}: {len(rows)} moves, still needing something else: {bad}", flush=True)
        if len(rows) != 6 or bad:
            ctx.close()
            continue
        m["equipment"] = [[r["name"], sorted(tags[r["name"]])] for r in rows]
        m["rows"] = rows
        pg.wait_for_timeout(1500)
        shot(pg, "st_list")
        m["start"] = box(pg.get_by_role("button", name="Start Workout"))
        shot(pg, "st_list_start")
        pg.set_viewport_size({"width": 360, "height": 1300})       # the session reads 1.5x bigger on a narrower phone
        pg.wait_for_timeout(2500)
        tap_until(pg, *centre(box(pg.get_by_role("button", name="Start Workout"))),
                  lambda: pg.get_by_role("button", name="Finish Set").count() > 0)
        pg.wait_for_timeout(3000)
        inputs = pg.locator("input")
        fields = [i for i in range(inputs.count()) if (box(inputs.nth(i)) or [0, 0, 0])[2] > 30]
        for name, key, minh, minw in (("Exercise Progress", "progress", 90, 130), ("Total Volume", "volume", 90, 130), ("SET 1", "set", 150, 250)):
            m[key] = pg.evaluate(CARD_JS, [name, minh, minw])
        inputs.nth(fields[0]).fill("12")
        inputs.nth(fields[1]).fill("10")
        pg.wait_for_timeout(600)
        m["finish"] = box(pg.get_by_role("button", name="Finish Set"))
        shot(pg, "st_filled")
        tap_until(pg, *centre(m["finish"]), lambda: pg.get_by_role("button", name="Finish Set").count() == 0)
        pg.wait_for_timeout(2500)
        for name, key, minh, minw in (("Exercise Progress", "progress_done", 90, 130), ("Total Volume", "volume_done", 90, 130), ("Edit", "set_done", 200, 250)):
            m[key] = pg.evaluate(CARD_JS, [name, minh, minw])
        shot(pg, "st_done")
        pg.get_by_text("See instructions").first.click()
        pg.wait_for_timeout(4000)
        m["video_tab"] = box(pg.get_by_text("Video", exact=True).last)
        m["steps"] = box(pg.locator("ol").last) if pg.locator("ol").count() else box(pg.locator("ul").last)
        m["li"] = [box(pg.locator("ol li, ul li").nth(i)) for i in range(min(4, pg.locator("ol li, ul li").count()))]
        shot(pg, "st_instr")
        META["story"] = m
        ctx.close()
        return
    raise RuntimeError("no attempt gave six moves that need only a bench and dumbbells")


LINES_JS = """([card, wanted]) => { const c = card; const out = {};
  for (const w of wanted) {
    const e = [...document.querySelectorAll('*')].filter(x => x.childElementCount <= 1 && x.textContent.replace(/\\s+/g, ' ').trim().includes(w))
      .sort((a, b) => a.textContent.length - b.textContent.length)[0];
    if (!e) { out[w] = null; continue; }
    const r = e.getBoundingClientRect(); out[w] = [r.x - c[0], r.y + window.scrollY - c[1], r.width, r.height];
  }
  return out; }"""


def premium360(browser):
    """the Free and Premium cards on a 360 px wide phone at 4x, with the box of every line the Short shows (card-relative css)"""
    ctx = context(browser, height=2200, scale=4, width=360)
    pg = ctx.new_page()
    m = META.setdefault("premium360", {})
    pg.goto("https://workout.cool/en/premium", wait_until="domcontentloaded", timeout=90000)
    pg.get_by_text("No signup required", exact=False).first.wait_for(timeout=60000)
    pg.wait_for_timeout(5000)
    for key, anchor, wanted in (("free", "$0", ["FREE", "$0", "/forever", "No signup required"]),
                                ("pro", "Go Premium", ["PREMIUM", "No ads", "Unlimited history", "Progress tracking"])):
        card = pg.evaluate(CARD_JS, [anchor, 400, 250]) if anchor == "$0" else pg.evaluate(CARD_JS, [pg.get_by_text("Go Premium", exact=False).first.inner_text().strip(), 400, 250])
        if not card:
            card = pg.evaluate(CARD_JS, ["€0.00", 400, 250])
        x, y, w, h = card
        shot(pg, f"premium360_{key}", clip={"x": x, "y": y, "width": w, "height": h}, full_page=True)
        m[key] = {"card": card, "lines": pg.evaluate(LINES_JS, [card, wanted])}
    ctx.close()


def premium(browser):
    ctx = context(browser, 1600)
    pg = ctx.new_page()
    m = META.setdefault("premium", {})
    pg.goto("https://workout.cool/en/premium", wait_until="domcontentloaded", timeout=90000)
    pg.get_by_text("No signup required", exact=False).first.wait_for(timeout=60000)
    pg.wait_for_timeout(5000)
    m["free"] = pg.evaluate(CARD_JS, ["€0.00", 400, 300])
    m["pro"] = pg.evaluate(CARD_JS, ["Go Premium €7.90", 400, 300])
    for key in ("free", "pro"):
        x, y, w, h = m[key]
        shot(pg, f"premium_{key}", clip={"x": x, "y": y, "width": w, "height": h}, full_page=True)
    ctx.close()


def main():
    which = sys.argv[1:] or ["demo", "cta", "bw", "premium"]
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        try:
            for name in which:
                {"demo": demo, "cta": cta, "bw": bw, "premium": premium, "thumb": thumb, "demo360": demo360, "story": story,
                 "premium360": premium360}[name](browser)
                META_PATH.write_text(json.dumps(META, indent=1))
        finally:
            browser.close()
    print("done", which)


if __name__ == "__main__":
    main()
