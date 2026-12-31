"""make_meta.py: publish/ files of the long video and its cut Short (chapters and result_at come from data/lyrics.json,
so run it after the voice; before that only the Short's fixed files are written)."""
import json
import pathlib

EP = pathlib.Path(__file__).resolve().parent
SHORT = EP.parent / "2026-12-31-chrometricks-short"

TITLE = "9 Chrome Features You'll Wish You Knew Sooner"
SHORT_TITLE = "Copy Text From a Photo in Chrome (Free)"
CHAPTERS = [(None, "Nine tricks hiding in Chrome"), ("a1", "1. Reopen a closed tab (Ctrl+Shift+T)"),
            ("b1", "2. Read a page without the clutter (reading mode)"), ("c1", "3. Stop website alerts"),
            ("d1", "4. Send a link to one sentence"), ("e1", "5. Answers in the address bar"),
            ("f1", "6. Two pages side by side (split view)"), ("g1", "7. Search your tabs (Ctrl+Shift+A)"),
            ("i1", "8. Put idle tabs to sleep (Memory Saver)"), ("j1", "9. Copy text from a photo (Google Lens)")]
ENGINES = {"chatterbox": "Chatterbox", "kokoro": "Kokoro"}


def engine():
    name = json.loads((EP / "episode.json").read_text())["voice"].get("engine", "chatterbox")
    return ENGINES.get(name, name)


def mmss(t):
    return f"{int(t // 60)}:{int(t % 60):02d}"


def chapters():
    script = json.loads((EP / "script.json").read_text())["lines"]
    pos = {l["id"]: k for k, l in enumerate(script)}
    lines = json.loads((EP / "data/lyrics.json").read_text())["lines"]
    return [f"{mmss(0 if i is None else max(0.0, lines[pos[i]]['start'] - 0.15))} {name}" for i, name in CHAPTERS]


def description():
    return "\n".join([
        "9 Google Chrome features that save time: bring back a closed tab, read without the clutter, stop annoying alerts, "
        "send a link to the exact sentence, get answers in the address bar, put two pages side by side, search your tabs, "
        "let idle tabs sleep and copy text straight out of a photo. For Chrome on a computer (Windows or Mac).",
        "",
        *chapters(),
        "",
        "Which one was new to you? Tell me in the comments.",
        "",
        "Shortcuts (Mac in brackets):",
        "Reopen a closed tab: Ctrl+Shift+T (Cmd+Shift+T)",
        "Reading mode: Alt+Shift+R (Cmd+Option+R)",
        "Split view: Shift+Alt+N (Cmd+Option+N)",
        "Search tabs: Ctrl+Shift+A (Cmd+Shift+A)",
        "Find on a page: Ctrl+F (Cmd+F)",
        "Chrome's task manager on Windows: Shift+Esc",
        "",
        "Sources:",
        "https://support.google.com/chrome/answer/157179 (shortcuts)",
        "https://support.google.com/chrome/answer/14218344 (reading mode)",
        "https://support.google.com/chrome/answer/3220216 (notifications)",
        "https://support.google.com/chrome/answer/10256233 (link to highlight)",
        "https://support.google.com/chrome/answer/16971124 (split view)",
        "https://support.google.com/chrome/answer/2391819 (tabs)",
        "https://support.google.com/chrome/answer/12929150 (Memory Saver)",
        "https://support.google.com/chrome/answer/15086890 (Google Lens)",
        "Website: https://www.google.com/chrome/",
        "",
        "Good to know: some features depend on your version of Chrome, your search engine and the page. Reading mode and "
        "kept form text do not work everywhere. Google Lens sends the page (a screenshot, its address and contents) to Google, "
        "so keep private things off it and check any numbers it copies.",
        "",
        "On screen: real screen recordings of Google Chrome 159. Photo of the cafe's opening hours: \"Business hours sign of "
        "Kitokito 2023-06-04\", CC0, Wikimedia Commons. Wikipedia pages: CC BY-SA 4.0. GOV.UK pages: Open Government Licence v3.0. "
        "Other sites shown as examples: allrecipes.com, theguardian.com, nasa.gov, rapidtables.com; the test alert is from "
        "tests.peter.sh.",
        "",
        f"AI voice ({engine()}), AI music. Not affiliated with Google or any site shown. Google Chrome and Google Lens are "
        "trademarks of Google LLC.",
        "",
        "#Chrome #TechTips #ChromeTips",
    ])


def short_description():
    return "\n".join([
        "Copy the text out of a photo with Google Lens in Chrome: open the photo, right-click it, choose Search this image "
        "with Google Lens, drag a box and click Copy text.",
        "",
        "Full breakdown: {{VIDEO_URL}}",
        "",
        "The catch: Google gets that page (a screenshot of it too), so keep private documents off it, and check the numbers. It needs "
        "Google as your search engine and Chrome on a computer.",
        "Source: https://support.google.com/chrome/answer/15086890",
        "Website: https://www.google.com/chrome/",
        "Photo: \"Business hours sign of Kitokito 2023-06-04\", CC0, Wikimedia Commons. Notepad: rapidtables.com.",
        "",
        f"AI voice ({engine()}), AI music. A real screen recording. Not affiliated with Google.",
        "",
        "#Chrome #TechTips #ChromeTips #Shorts",
    ])


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text if text.endswith("\n") else text + "\n")


def write_short():
    short = {"title": SHORT_TITLE, "description": short_description(),
             "tags": ["copy text from image", "google lens chrome", "extract text from photo", "chrome tips", "image to text",
                      "chrome features"]}
    write(SHORT / "publish/metadata.json", json.dumps(short, ensure_ascii=False, indent=1))
    write(SHORT / "publish/pinned_comment.txt",
          "What would you copy out of a photo first: a menu, a poster or a whiteboard?\n\nOpen the photo in Chrome, "
          "right-click it, then Search this image with Google Lens.")
    write(SHORT / "publish/date_hook.txt", "none")
    craft = {"hook": {"kind": "typed_headline", "at": 0.0, "text": "PHOTO TO TEXT, NO TYPING"},
             "captions": {"keyword_pills": True},
             "cta": {"kind": "channel", "text": "full list on the channel"}}
    path = SHORT / "publish/format.json"
    old = json.loads(path.read_text()) if path.exists() else {}
    if old.get("short_craft", {}).get("measured"):
        craft["measured"] = old["short_craft"]["measured"]
    lyr = SHORT / "data/lyrics.json"
    if lyr.exists():
        lines = json.loads(lyr.read_text())["lines"]
        paste = next(w for w in lines[5]["words"] if w["w"].strip(".").lower() == "paste")["start"] - 0.08
        craft["result_at"] = round(paste, 3)
        print(f"short: result_at {paste:.3f}; voice gap before it {lines[4]['end']:.3f}-{lines[5]['start']:.3f}")
    write(path, json.dumps({"format": "walkthrough", "short_craft": craft}, indent=1))
    print("short: title", len(SHORT_TITLE), "| written")


def write_long():
    meta = {"title": TITLE, "description": description(),
            "tags": ["chrome features", "chrome tips and tricks", "hidden chrome features", "reopen closed tab",
                     "chrome reading mode", "stop chrome notifications", "split screen chrome", "copy text from image",
                     "chrome memory saver", "search tabs chrome"]}
    write(EP / "publish/metadata.json", json.dumps(meta, ensure_ascii=False, indent=1))
    write(EP / "publish/pinned_comment.txt",
          "Which one was new to you?\n\nShortcuts (Mac in brackets): reopen a tab Ctrl+Shift+T (Cmd+Shift+T), search tabs "
          "Ctrl+Shift+A (Cmd+Shift+A), split view Shift+Alt+N (Cmd+Option+N).")
    write(EP / "publish/hook.txt", "cold_open: \"Don't type it. Copy it.\" over Chrome copying a cafe sign's hours, then the pasted text")
    write(EP / "publish/date_hook.txt", "none")
    write(EP / "publish/format.json", json.dumps({"format": "walkthrough"}, indent=1))
    print("title", len(TITLE), "| description bytes", len(meta["description"].encode()), "|", " / ".join(chapters()))


def main():
    write_short()
    if (EP / "data/lyrics.json").exists():
        write_long()


if __name__ == "__main__":
    main()
