"""make_meta.py: publish/ files of the long video and its Short (chapters come from data/lyrics.json, so run it after the voice)."""
import json
import pathlib
import sys

EP = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(EP))
import line_ids  # noqa: E402

SHORT = EP.parent / "2026-12-30-freewebsites-short"

TITLE = "7 Free Websites That Replace Apps You Pay For"
SHORT_TITLE = "Remove a Person From a Photo for Free (No Install)"
LINKS = [("Erase people from photos", "Photopea", "https://www.photopea.com"),
         ("Make a résumé", "OpenResume", "https://www.open-resume.com"),
         ("Send huge files", "Wormhole", "https://wormhole.app"),
         ("Shrink photos", "Squoosh", "https://squoosh.app"),
         ("Cut videos", "Online Video Cutter", "https://online-video-cutter.com"),
         ("Fix a recording", "AudioMass", "https://audiomass.co"),
         ("Sign and fix PDFs", "PDF24", "https://tools.pdf24.org")]
CHAPTER_IDS = ["p0", "r0", "w0", "s0", "v0", "a0", "f0"]
ENGINE_NAMES = {"chatterbox": "Chatterbox", "kokoro": "Kokoro", "ming": "Ming-3.0-tts", "zonos": "ZONOS"}


def engine():
    name = json.loads((EP / "episode.json").read_text())["voice"].get("engine", "chatterbox")
    return ENGINE_NAMES.get(name, name)


def mmss(t):
    return f"{int(t // 60)}:{int(t % 60):02d}"


def chapters(lines):
    pos = line_ids.positions(json.loads((EP / "script.json").read_text()))
    out = ["0:00 Watch this man disappear"]
    for (what, name, _), n in zip(LINKS, CHAPTER_IDS):
        out.append(f"{mmss(max(0.0, lines[pos[n]]['start'] - 0.15))} {what}: {name}")
    out.append(f"{mmss(lines[pos['c0']]['start'])} Recap: all seven")
    return out


def description(lines):
    parts = [
        "7 free websites that replace apps you pay for: erase people from photos, make a résumé, send huge files, shrink photos, cut videos, fix recordings and sign PDFs.",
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
        "https://resume.io/pricing (free plan downloads)",
        "https://support.google.com/mail/answer/6584 (Gmail attachment limit)",
        "https://wetransfer.com/help-center/subscriptions/plan-limits (WeTransfer free limit)",
        "https://online-video-cutter.com (free plan limits)",
        "",
        "Good to know: free has limits. Some of these sites show ads, Wormhole deletes files after 24 hours or 100 downloads, the "
        "video cutter's free plan saves at most 720p, 30 minutes, 500 MB and 5 files a day, and PDF24 and the cutter handle files on "
        "their own servers. Read each site's terms before you upload anything private.",
        "Prices are Adobe's US prices billed monthly on a yearly plan, as of December 2026: the Photography plan with desktop "
        "Photoshop $19.99 (Adobe also sells a US$7.99 web-and-mobile Photoshop plan), Acrobat Standard $14.99 (the free Acrobat Reader "
        "can sign but not merge files; Adobe also has a free web merge tool).",
        "",
        "Test files (CC0 or public domain, via Wikimedia Commons): man on the beach by Arnaud Mesureur, surfers by Austin Neill, "
        "juniper tree by the Bureau of Land Management, husky clip by Klaudya Teodora, waves clip by Benoît Prieur. The résumé, "
        "the school form and the voice memo are made up.",
        "",
        f"AI voice ({engine()}), AI music. Real screen recordings and screenshots of each website. Not affiliated with any of these "
        "services, Adobe, Google, WeTransfer or Resume.io.",
        "",
        "#FreeWebsites #FreeApps #TechTips",
    ]
    return "\n".join(parts)


def short_description():
    return "\n".join([
        "Remove a person from a photo for free, right in your web browser, with Photopea's Lasso and Content-Aware Fill.",
        "",
        "Full breakdown: {{VIDEO_URL}}",
        "",
        "The site says your photo never leaves your device. The free version shows ads. Easier on a laptop than on a phone.",
        "Website: https://www.photopea.com",
        "Source: https://www.photopea.com",
        "Photoshop's price in the video is for the desktop app (Adobe's Photography plan, US$19.99 a month, billed monthly on a yearly "
        "plan, adobe.com, December 2026). Adobe also sells a US$7.99 web-and-mobile plan.",
        "Photo: Arnaud Mesureur (CC0, Wikimedia Commons).",
        "",
        f"AI voice ({engine()}), AI music. A real screen recording of the website. Not affiliated with Photopea or Adobe.",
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
                     "remove person from photo", "free resume builder", "send large files free", "websites you should know", "free apps"]}
    write(EP / "publish/metadata.json", json.dumps(meta, ensure_ascii=False, indent=1))
    write(EP / "publish/pinned_comment.txt",
          "Which app are you still paying for that you'd love to replace?\n\nAll 7 links are in the description. Prices in the video are "
          "Adobe's US prices as of December 2026.")
    write(EP / "publish/hook.txt", "cold_open: a man on a beach photo gets a red outline and vanishes (Photopea, Content-Aware Fill)")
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
          "Who would you erase from your best photo?\n\nPhotopea is free in the browser: https://www.photopea.com")
    write(SHORT / "publish/date_hook.txt", "none")
    craft = {"hook": {"kind": "typed_headline", "at": 0.0, "text": "ERASE HIM FOR FREE"},
             "captions": {"keyword_pills": True},
             "cta": {"kind": "channel", "text": "the full list is on the channel"}}
    path = SHORT / "publish/format.json"
    old = json.loads(path.read_text()) if path.exists() else {}
    if old.get("short_craft", {}).get("measured"):
        craft["measured"] = old["short_craft"]["measured"]
    write(path, json.dumps({"format": "walkthrough", "short_craft": craft}, indent=1))
    print("short: title", len(SHORT_TITLE), "| written")


def main():
    write_short()
    if (EP / "data/lyrics.json").exists():
        write_long()


if __name__ == "__main__":
    main()
