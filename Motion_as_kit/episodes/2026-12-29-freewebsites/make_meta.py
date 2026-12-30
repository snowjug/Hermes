"""make_meta.py: publish/ files of the long video and its Short (chapters come from data/lyrics.json, so run it after the voice)."""
import json
import pathlib
import sys

EP = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(EP))
import line_ids  # noqa: E402

SHORT = EP.parent / "2026-12-29-freewebsites-short"

TITLE = "7 Free Websites That Replace Apps You Pay For"
SHORT_TITLE = "Remove a Person From a Photo for Free (No Install)"
LINKS = [("Edit photos", "Photopea", "https://www.photopea.com"),
         ("Make a résumé", "OpenResume", "https://www.open-resume.com"),
         ("Send huge files", "Wormhole", "https://wormhole.app"),
         ("Shrink photos", "Squoosh", "https://squoosh.app"),
         ("Cut videos", "Online Video Cutter", "https://online-video-cutter.com"),
         ("Fix sound", "AudioMass", "https://audiomass.co"),
         ("Join, sign and shrink PDFs", "PDF24", "https://tools.pdf24.org")]
CHAPTER_LINES = [6, 21, 34, 45, 57, 68, 82]  # first-draft line numbers, as in storyboard.py


def mmss(t):
    return f"{int(t // 60)}:{int(t % 60):02d}"


def chapters(lines):
    pos = line_ids.positions(json.loads((EP / "script.json").read_text()))
    out = ["0:00 Watch these surfers disappear"]
    for (what, name, _), n in zip(LINKS, CHAPTER_LINES):
        out.append(f"{mmss(max(0.0, lines[pos[n]]['start'] - 0.18))} {what}: {name}")
    out.append(f"{mmss(lines[pos[95]]['start'])} Recap: all seven")
    return out


def description(lines):
    parts = [
        "7 free websites that replace apps you pay for: edit photos, make a résumé, send huge files, shrink photos, cut videos, fix sound and sign PDFs.",
        "Nothing to install, and you don't need an account to start.",
        "",
        *chapters(lines),
        "",
        "The 7 websites:",
        *[line for i, (what, name, url) in enumerate(LINKS, 1) for line in (f"{i}. {what}: {name}", f"Website: {url}")],
        "",
        "Sources:",
        "https://www.adobe.com/creativecloud/photography/compare-plans.html (Photoshop price)",
        "https://www.adobe.com/acrobat/plans.html (Acrobat price)",
        "https://support.google.com/mail/answer/6584 (Gmail attachment limit)",
        "https://wetransfer.com/help-center/subscriptions/plan-limits (WeTransfer free limit)",
        "",
        "Good to know: free has limits. Some of these sites show ads, Wormhole deletes files after 24 hours, and PDF24 and the video "
        "cutter handle files on their own servers. Read each site's terms before you upload anything private.",
        "Prices in the video are Adobe's US prices billed monthly on a yearly plan, as of December 2026: the Photography plan with "
        "Photoshop for computers $19.99 (Adobe also sells a US$7.99 phone and web Photoshop plan), Acrobat Standard $14.99. "
        "WeTransfer's free limit (3 GB per 30 days) and Gmail's attachment limit (25 MB) are from their help pages.",
        "",
        "Test files (CC0 or public domain, via Wikimedia Commons): beach photo by Austin Neill, juniper tree by the Bureau of Land "
        "Management, surfer-in-a-wave photo by Ben Warren, husky clip by Klaudya Teodora, waves clip by Benoît Prieur. The résumé "
        "and the school form are made up.",
        "",
        "AI voice (Chatterbox), AI music. Real screen recordings and screenshots of each website. Not affiliated with any of these "
        "services, Adobe, Google or WeTransfer.",
        "",
        "#FreeWebsites #FreeApps #TechTips",
    ]
    return "\n".join(parts)


def short_description():
    return "\n".join([
        "Remove a person from a photo for free, right in your web browser, with Photopea's healing brush.",
        "",
        "Full breakdown: {{VIDEO_URL}}",
        "",
        "The site says your photo never leaves your computer. The free version shows ads. Easier on a laptop than on a phone.",
        "Website: https://www.photopea.com",
        "Source: https://www.photopea.com",
        "Photoshop's price in the video is Adobe's cheapest plan with Photoshop for computers (Photography, US$19.99 a month, billed "
        "monthly on a yearly plan, adobe.com, December 2026).",
        "Beach photo: Austin Neill (CC0, Wikimedia Commons).",
        "",
        "AI voice (Chatterbox), AI music. A real screen recording of the website. Not affiliated with Photopea or Adobe.",
        "",
        "#PhotoEditing #FreeApps #Shorts",
    ])


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text if text.endswith("\n") else text + "\n")


def write_long():
    lines = json.loads((EP / "data/lyrics.json").read_text())["lines"]
    meta = {"title": TITLE, "description": description(lines),
            "tags": ["free websites", "free alternatives to paid apps", "useful websites", "free photoshop alternative",
                     "free pdf editor", "free resume builder", "send large files free", "websites you should know", "free apps"]}
    write(EP / "publish/metadata.json", json.dumps(meta, ensure_ascii=False, indent=1))
    write(EP / "publish/pinned_comment.txt",
          "Which app are you still paying for that you'd love to replace?\n\nAll 7 links are in the description. Prices in the video are "
          "Adobe's US prices as of December 2026.")
    write(EP / "publish/hook.txt", "cold_open: surfers vanish from a beach photo as the healing brush paints them out")
    write(EP / "publish/date_hook.txt", "none")
    write(EP / "publish/format.json", json.dumps({"format": "walkthrough"}, indent=1))
    d = meta["description"]
    print("title", len(TITLE), "| description bytes", len(d.encode()), "|", " / ".join(chapters(lines)))


def write_short():
    short = {"title": SHORT_TITLE, "description": short_description(),
             "tags": ["remove person from photo", "remove people from photos free", "free photo editor", "photopea",
                      "erase people from pictures", "photo editing"]}
    write(SHORT / "publish/metadata.json", json.dumps(short, ensure_ascii=False, indent=1))
    write(SHORT / "publish/pinned_comment.txt",
          "What would you erase from your best photo?\n\nPhotopea is free in the browser: https://www.photopea.com")
    write(SHORT / "publish/date_hook.txt", "none")
    craft = {"hook": {"kind": "typed_headline", "at": 0.0, "text": "REMOVE PEOPLE FOR FREE"},
             "captions": {"keyword_pills": True},
             "cta": {"kind": "channel", "text": "the full list is on the channel"}}
    write(SHORT / "publish/format.json", json.dumps({"format": "walkthrough", "short_craft": craft}, indent=1))
    print("short: title", len(SHORT_TITLE), "| written")


def main():
    write_short()
    if (EP / "data/lyrics.json").exists():
        write_long()


if __name__ == "__main__":
    main()
