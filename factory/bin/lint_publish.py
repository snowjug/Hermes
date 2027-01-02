#!/usr/bin/env python3
"""lint_publish.py <episode-folder> [--json FILE]

The FILE and METADATA gates of BRIEF2 section 8 (gates 5 and 6) for one finished piece, as PASS / FAIL lines plus a last JSON line.
<episode-folder> is a path, or an id under Motion_as_kit/episodes/. Exit 0 = no FAIL (WARN and TO-FILL do not fail), 1 = at least one FAIL, 2 = no such folder.

    ~/hermes-run/venv-media/bin/python ~/hermes-run/bin/lint_publish.py Hermes/Motion_as_kit/episodes/2026-12-19-deskdive
    ... lint_publish.py 2026-12-19-deskdive-short --json out/gate_logs/lint.json

FILE (out/final.mp4, via ffprobe)   exists; h264 video + aac audio; 30 fps (constant); 1920x1080 = video (70-110 s) or 1080x1920 = Short (25-40 s; 60-100 s when episode.json has "dilemma": true);
    audio and video durations within 0.1 s; size < 500 MB; yuv420p; colour tags bt709 (primaries, transfer, matrix) and tv range (WARN).
NEW FORMAT (short_craft.new_format: episode.json "fmt": "long", a folder dated 30 Dec or later, or a run started after 29 Dec ~21:00; daily/NEW-FORMAT.md): a video is 510-660 s and < 1000 MB,
    every title <= 60 chars, no tool-name-first rule, and "screen recordings" / "screenshots" count as the illustration disclosure.
METADATA (publish/metadata.json)    title <= 70 chars, not "POV:", the TOOL'S NAME within the first 4 words (FAIL when a claim or --name says what the name is: --name N (repeatable, akas too),
    --run RUNID or $PAIR_RUNID reads the claim in daily/topics.jsonl; only a WARN when the name is merely guessed from the folder), no < or > in the title or the description (FAIL: ytauto deletes them
    silently), no ALL CAPS (WARN), a "Tool: ..." title for videos (WARN); description <= 5000 chars and <= 4,900 UTF-8 bytes;
    chapters in a video (first 0:00, >= 3, ascending, >= 10 s apart, the last one before the end, WARN when the last chapter is shorter than 10 s);
    hashtags at the END (the last line is hashtags only; WARN when not exactly 3, or a Short without #Shorts); tags total <= 500 chars (WARN outside 6-10);
    a Short's "Full breakdown:" with a youtu.be / youtube.com URL (PASS) or the literal {{VIDEO_URL}} (TO-FILL, not a FAIL; fill it before the upload);
    a Short of its own (episode.json "standalone": true) has no "Full breakdown:" line;
    any {{...}} in a VIDEO's metadata, any {token} anywhere = FAIL; the disclosure line (AI voice + AI music + illustration / animated in code + Not affiliated);
    a source link ("Source: <url>" or a "Sources" list); "Website:" (WARN); "best / fastest / safest"-type claims in our own voice (WARN, with the snippet).
FILES   videos: publish/thumbnail.jpg = a JPEG of exactly 1280x720 under 2 MB; both: publish/captions.en.srt parses and its cues cover the speech
    (first cue within 3 s of the start, the last one ending within 5 s of the end and not after it; WARN on a low caption density or a very long cue).
The last line is JSON: {"pass", "kind", "fails", "warns", "to_fill", "duration_v", "duration_a", "size_mb", "width", "height"} (also written to --json).
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from fractions import Fraction
from pathlib import Path

sys.path.append(str(Path.home() / "hermes-run/bin"))  # short_craft.py sits next to this script (a test copy elsewhere finds the live one)
import short_craft  # noqa: E402

HOME = Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run"))
KIT = Path.home() / "hermes-run" / "Hermes" / "Motion_as_kit"
LIMITS = {"video": (70.0, 110.0), "short": (25.0, 40.0)}
DILEMMA_S = (60.0, 100.0)  # a "would you fall for this?" Short (episode.json "dilemma": true; daily/PLAN-DILEMMA.md, test until 14 Jan)
MAX_MB, MAX_MB_LONG = 500.0, 1000.0
TITLE_MAX, DESC_MAX, TAGS_MAX = 70, 5000, 500
DESC_BYTES_MAX = 4900  # ytauto.metadata.DESCRIPTION_MAX_BYTES: `ytauto add` silently cuts a longer description (the DeskDive video lost its closing line and hashtags that way)
CLAIMS = re.compile(r"\b(best|fastest|safest|greatest|ultimate|unbeatable|most secure|number one|no\.\s?1|#1)\b", re.I)
ATTRIB = re.compile(r"\b(says|said|claims?|calls?\s+(?:itself|it)|according to|README|project'?s|their own|its own)\b|[\"\u201c\u201d]", re.I)
HASHTAG = re.compile(r"(?<![\w#&/])#([A-Za-z][A-Za-z0-9_]*)")
URL = re.compile(r"https?://[^\s<>\")\]]+")


class Report:
    def __init__(self) -> None:
        self.fails: list[str] = []
        self.warns: list[str] = []
        self.to_fill: list[str] = []

    def say(self, status: str, name: str, text: str) -> None:
        print(f"{status:<7} {name:<14} {text}", flush=True)
        item = f"{name}: {text}"
        if status == "FAIL":
            self.fails.append(item)
        elif status == "WARN":
            self.warns.append(item)
        elif status == "TO-FILL":
            self.to_fill.append(item)

    def ok(self, name: str, text: str) -> None:
        self.say("PASS", name, text)

    def check(self, cond: bool, name: str, good: str, bad: str) -> bool:
        self.say("PASS" if cond else "FAIL", name, good if cond else bad)
        return bool(cond)

    def warn(self, name: str, text: str) -> None:
        self.say("WARN", name, text)

    def skip(self, name: str, text: str) -> None:
        self.say("SKIP", name, text)


def resolve(arg: str) -> Path | None:
    p = Path(arg).expanduser()
    if p.is_dir():
        return p.resolve()
    q = KIT / "episodes" / arg
    return q.resolve() if q.is_dir() else None


def frac(s) -> float | None:
    try:
        return float(Fraction(str(s)))
    except (ValueError, ZeroDivisionError):
        return None


def ffprobe(path: Path) -> dict | None:
    p = subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)], capture_output=True, text=True)
    return json.loads(p.stdout) if p.returncode == 0 and p.stdout.strip() else None


def guess_kind(ep: Path) -> str:
    try:
        if json.loads((ep / "episode.json").read_text(encoding="utf-8")).get("fmt") == "short":
            return "short"
    except (OSError, ValueError):
        pass
    return "short" if ep.name.endswith("-short") else "video"


def standalone(ep: Path) -> bool:
    """a Short of its own, with no video to link: episode.json "standalone": true"""
    try:
        return bool(json.loads((ep / "episode.json").read_text(encoding="utf-8")).get("standalone"))
    except (OSError, ValueError):
        return False


def dilemma(ep: Path) -> bool:
    try:
        return bool(json.loads((ep / "episode.json").read_text(encoding="utf-8")).get("dilemma"))
    except (OSError, ValueError):
        return False


# ------------------------------------------------------------------ the file
def check_file(r: Report, ep: Path, new: bool = False) -> dict:
    f = ep / "out" / "final.mp4"
    facts: dict = dict(kind=None, duration_v=None, duration_a=None, size_mb=None, width=None, height=None)
    if not f.is_file():
        r.say("FAIL", "final.mp4", f"missing: {f}")
        return facts
    size = f.stat().st_size
    facts["size_mb"] = round(size / 1e6, 1)
    r.ok("final.mp4", f"exists, {size / 1e6:.1f} MB")
    info = ffprobe(f)
    if not info:
        r.say("FAIL", "ffprobe", "cannot read the file (truncated or not a media file)")
        return facts
    streams, fmt = info.get("streams", []), info.get("format", {})
    v = next((s for s in streams if s.get("codec_type") == "video" and not s.get("disposition", {}).get("attached_pic")), None)
    a = next((s for s in streams if s.get("codec_type") == "audio"), None)
    limit = MAX_MB_LONG if new else MAX_MB
    r.check(size < limit * 1e6, "size", f"{size / 1e6:.1f} MB (limit {limit:g} MB)", f"{size / 1e6:.1f} MB is not under {limit:g} MB")
    if not v or not a:
        r.say("FAIL", "streams", f"needs one video and one audio stream, found video={bool(v)} audio={bool(a)}")
        return facts
    extra = [s.get("codec_type") for s in streams if s not in (v, a)]
    if extra:
        r.warn("streams", f"extra streams: {', '.join(map(str, extra))}")
    r.check(v.get("codec_name") == "h264" and a.get("codec_name") == "aac", "codecs",
            f"h264 ({v.get('profile', '?')}) + aac ({a.get('sample_rate')} Hz, {a.get('channels')} ch)",
            f"video is {v.get('codec_name')}, audio is {a.get('codec_name')} (need h264 + aac)")
    rfr, afr = frac(v.get("r_frame_rate")), frac(v.get("avg_frame_rate"))
    r.check(rfr is not None and afr is not None and abs(rfr - 30) < 0.01 and abs(afr - 30) < 0.01, "fps",
            f"{afr:g} fps, constant" if afr else "30 fps",
            f"r_frame_rate {v.get('r_frame_rate')}, avg_frame_rate {v.get('avg_frame_rate')} (need constant 30/1)")
    w, h = int(v.get("width", 0)), int(v.get("height", 0))
    facts.update(width=w, height=h)
    kind = "video" if (w, h) == (1920, 1080) else ("short" if (w, h) == (1080, 1920) else None)
    r.check(kind is not None, "resolution", f"{w}x{h} = a {kind}" if kind else "", f"{w}x{h} (need 1920x1080 for a video or 1080x1920 for a Short)")
    facts["kind"] = kind or guess_kind(ep)

    def seconds(s):
        try:
            return float(s["duration"])
        except (KeyError, TypeError, ValueError):
            return float(fmt.get("duration") or 0)

    dv, da = seconds(v), seconds(a)
    facts.update(duration_v=round(dv, 3), duration_a=round(da, 3))
    lo, hi = short_craft.LONG_S if new and facts["kind"] == "video" else LIMITS[facts["kind"]]
    if facts["kind"] == "short" and dilemma(ep):
        lo, hi = DILEMMA_S
    r.check(lo <= dv <= hi, "duration", f"{dv:.2f} s ({facts['kind']}: {lo:g}-{hi:g} s)", f"{dv:.2f} s is outside {lo:g}-{hi:g} s for a {facts['kind']}")
    r.check(abs(dv - da) <= 0.1, "av sync", f"video {dv:.3f} s, audio {da:.3f} s (difference {abs(dv - da):.3f} s)",
            f"video {dv:.3f} s vs audio {da:.3f} s differ by {abs(dv - da):.3f} s (limit 0.1 s); mux without -shortest and trim both to one length")
    r.check(v.get("pix_fmt") == "yuv420p", "pixel format", "yuv420p", f"{v.get('pix_fmt')} (need yuv420p)")
    tags = {k: v.get(k, "unknown") for k in ("color_primaries", "color_transfer", "color_space")}
    bad = [f"{k}={val}" for k, val in tags.items() if val != "bt709"]
    r.check(not bad, "colour tags", "primaries, transfer and matrix are bt709",
            "not bt709: " + ", ".join(bad) + "  (fix without re-encoding: ffmpeg -i final.mp4 -c copy -bsf:v h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1 fixed.mp4)")
    if v.get("color_range") not in ("tv", "limited"):
        r.warn("colour range", f"{v.get('color_range', 'unknown')} (expected tv / limited)")
    if a.get("sample_rate") not in ("48000", "44100"):
        r.warn("audio", f"sample rate {a.get('sample_rate')} Hz (48000 expected)")
    return facts


# ------------------------------------------------------------------ the metadata
def parse_chapters(desc: str) -> list[tuple[int, str]]:
    out = []
    for m in re.finditer(r"^[ \t]*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})[ \t]+(\S.*?)[ \t]*$", desc, re.M):
        out.append((int(m.group(1) or 0) * 3600 + int(m.group(2)) * 60 + int(m.group(3)), m.group(4)))
    return out


def mmss(t: float) -> str:
    return f"{int(t // 60)}:{int(t % 60):02d}"


def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())


def claim_names(run: str) -> list[str]:
    """the normalised names (the claim's name and every --aka) of the live topic claim of a run, from daily/topics.jsonl; [] when it has none"""
    names: list[str] = []
    try:
        lines = (HOME / "daily" / "topics.jsonl").read_text(encoding="utf-8").splitlines()
    except OSError:
        return names
    for line in lines:
        try:
            d = json.loads(line)
        except ValueError:
            continue
        if d.get("run") != run:
            continue
        if d.get("op") == "claim":
            names = sorted({norm(d.get("name")), *(norm(n) for n in d.get("names") or [])} - {""})
        elif d.get("op") == "release":
            names = []
    return names


def expected_names(ep: Path, given: list[str], run: str | None) -> tuple[list[str], str]:
    """(normalised names the title must contain, where they came from): --name (given), the topic claim of --run / $PAIR_RUNID (claim <run>), else a guess from the episode folder (folder)"""
    names = sorted({norm(n) for n in given} - {""})
    if names:
        return names, "given"
    run = run or os.environ.get("PAIR_RUNID")
    if run:
        names = claim_names(run)
        if names:
            return names, f"claim {run}"
    slug = norm(re.sub(r"-short$", "", re.sub(r"^\d{4}-\d{2}-\d{2}-", "", ep.name)))
    return ([slug] if slug else []), "folder"


def check_meta(r: Report, ep: Path, facts: dict, names: tuple | None = None, new: bool = False) -> None:
    mf = ep / "publish" / "metadata.json"
    if not mf.is_file():
        r.say("FAIL", "metadata.json", f"missing: {mf}")
        return
    try:
        meta = json.loads(mf.read_text(encoding="utf-8"))
    except ValueError as e:
        r.say("FAIL", "metadata.json", f"not valid JSON: {e}")
        return
    kind = facts["kind"] or guess_kind(ep)
    dur = facts["duration_v"]
    title, desc, tags = meta.get("title"), meta.get("description"), meta.get("tags", [])
    if isinstance(tags, str):
        tags = [t.strip() for t in tags.split(",") if t.strip()]
    if not isinstance(title, str) or not title.strip():
        r.say("FAIL", "title", "missing")
        title = ""
    if not isinstance(desc, str) or not desc.strip():
        r.say("FAIL", "description", "missing")
        desc = ""
    desc = desc.replace("\r\n", "\n")
    title = title.strip()

    # placeholders
    texts = [title, desc] + [t for t in tags if isinstance(t, str)]
    braces = sorted({m for s in texts for m in re.findall(r"\{\{[^}]*\}\}|\{[A-Za-z_]+\}", s)})
    if kind == "video":
        r.check(not braces, "placeholders", "none", "unfilled placeholder(s) in a video's metadata: " + ", ".join(braces))
    else:
        other = [b for b in braces if b != "{{VIDEO_URL}}"]
        r.check(not other, "placeholders", "none besides {{VIDEO_URL}}", "unfilled placeholder(s): " + ", ".join(other))

    # title
    if title:
        title_max = short_craft.LONG_TITLE_MAX if new else TITLE_MAX
        r.check(len(title) <= title_max, "title", f"{len(title)} chars: {title}", f"{len(title)} chars (limit {title_max}): {title}")
        pov = re.match(r"\s*pov\b\s*[:\-\u2013\u2014]?", title, re.I)
        if pov and ":" in title[:6]:
            r.say("FAIL", "title POV", "starts with \"POV:\" (every POV Short flopped)")
        elif pov:
            r.warn("title POV", "starts with \"POV\"")
        else:
            r.ok("title POV", "does not start with \"POV:\"")
        letters = [c for c in title if c.isalpha()]
        if len(letters) >= 8 and sum(c.isupper() for c in letters) / len(letters) > 0.6:
            r.warn("title caps", "mostly upper case")
        # NEW-FORMAT titles say the benefit in plain words, so the two name-first rules below are only for the older developer-tool pieces
        if kind == "video" and ":" not in title and not new:
            r.warn("title shape", "a video title is '<Tool>: <payoff>' (search phrase first)")
        # the tool's name within the first 4 words (people type the name: PLAYBOOK TIT-2, MISTAKES M4); a claim or --name makes it a FAIL, a guess from the folder name only a WARN
        if names and names[0] and not new:
            first4 = title.split()[:4]
            joined, words = norm(" ".join(first4)), {norm(w) for w in first4}
            if any((n in joined) if len(n) >= 3 else (n in words) for n in names[0]):
                r.ok("title name", f"the tool's name is within the first 4 words: {' '.join(first4)}")
            else:
                shown = ", ".join(sorted(names[0]))
                msg = f"the title must contain the tool's name ({shown}; source: {names[1]}) within its first 4 words, people search the name: \"{' '.join(first4)}\""
                if names[1] == "folder":
                    r.warn("title name", msg + " (the name was guessed from the folder: pass --name or --run)")
                else:
                    r.say("FAIL", "title name", msg)

    # ytauto's _clean silently deletes every < and > from the title, the description and the tags: the text would change meaning (MISTAKES M12)
    for label, s in (("title", title), ("description", desc)):
        if "<" in s or ">" in s:
            r.say("FAIL", f"{label} <>", "contains < or >: ytauto deletes them silently and the sentence changes meaning (write 'less than' / 'greater than' / 'to')")
    pc = ep / "publish" / "pinned_comment.txt"
    if pc.is_file() and re.search(r"[<>]", pc.read_text(encoding="utf-8", errors="ignore")):
        r.warn("pinned comment <>", "contains < or >: write it without them")

    # description
    if desc:
        nbytes = len(desc.encode("utf-8"))
        ok = len(desc) <= DESC_MAX
        r.check(ok, "description", f"{len(desc)} chars (limit {DESC_MAX})", f"{len(desc)} chars (limit {DESC_MAX})")
        if ok and nbytes > DESC_BYTES_MAX:
            r.say("FAIL", "description", f"{nbytes} UTF-8 bytes: ytauto cuts everything over {DESC_BYTES_MAX} bytes, so the closing hashtags would be lost; shorten the text")
        elif ok and nbytes > DESC_MAX:
            r.warn("description", f"{nbytes} UTF-8 bytes (the Data API counts bytes: limit {DESC_MAX})")
        if kind == "video" and ":" in title:
            tool = title.split(":")[0].strip().lower()
            if tool and tool not in desc[:300].lower():
                r.warn("description", f"the first lines do not mention '{title.split(':')[0].strip()}'")

        # chapters (videos)
        if kind == "video":
            ch = parse_chapters(desc)
            if not ch:
                r.say("FAIL", "chapters", "none found (lines like '0:00 Title' at the start of a line)")
            else:
                times = [t for t, _ in ch]
                probs = []
                if times[0] != 0:
                    probs.append(f"the first is at {mmss(times[0])}, not 0:00")
                if len(ch) < 3:
                    probs.append(f"only {len(ch)} (need at least 3)")
                if any(b <= a for a, b in zip(times, times[1:])):
                    probs.append("not ascending")
                elif any(b - a < 10 for a, b in zip(times, times[1:])):
                    short = [f"{mmss(a)}->{mmss(b)}" for a, b in zip(times, times[1:]) if b - a < 10]
                    probs.append("closer than 10 s: " + ", ".join(short))
                if dur and times[-1] >= dur:
                    probs.append(f"the last ({mmss(times[-1])}) is not before the end ({mmss(dur)})")
                r.check(not probs, "chapters", f"{len(ch)} chapters, {mmss(times[0])} ... {mmss(times[-1])}", "; ".join(probs))
                if dur and not probs and dur - times[-1] < 10:
                    r.warn("chapters", f"the last chapter is only {dur - times[-1]:.1f} s long (YouTube wants 10 s)")

        # hashtags at the end
        lines = [ln for ln in desc.split("\n") if ln.strip()]
        last = lines[-1] if lines else ""
        tags_end = re.fullmatch(r"(?:\s*#[A-Za-z][A-Za-z0-9_]*)+\s*", last) is not None
        all_tags = HASHTAG.findall(desc)
        if not all_tags:
            r.say("FAIL", "hashtags", "none (end the description with a line of three hashtags)")
        else:
            r.check(tags_end, "hashtags", f"at the end: {' '.join('#' + t for t in all_tags)}", "the last line of the description must be the hashtags only")
            body = HASHTAG.findall("\n".join(lines[:-1])) if tags_end else all_tags
            if tags_end and body:
                r.warn("hashtags", "also in the body: " + " ".join("#" + t for t in body))
            n_end = len(HASHTAG.findall(last))
            want = 3 + (1 if kind == "short" else 0)
            if tags_end and n_end > want:
                r.warn("hashtags", f"{n_end} at the end (3 recommended, plus #Shorts on a Short)")
            elif tags_end and n_end < 3:
                r.warn("hashtags", f"{n_end} at the end (3 recommended)")
            if kind == "short" and not any(t.lower() == "shorts" for t in all_tags):
                r.warn("hashtags", "a Short should carry #Shorts")

        # a Short links to its video
        if kind == "short" and standalone(ep):
            r.check("Full breakdown:" not in desc and "{{VIDEO_URL}}" not in desc, "full breakdown", "a Short of its own: no video to link",
                    "a standalone Short has no video: remove the 'Full breakdown:' line")
        elif kind == "short":
            m = re.search(r"Full breakdown:[ \t]*(\S*)", desc)
            if not m:
                r.say("FAIL", "full breakdown", "the description has no 'Full breakdown: <video url>'")
            else:
                link = m.group(1)
                if "{{VIDEO_URL}}" in link:
                    r.say("TO-FILL", "full breakdown", "placeholder {{VIDEO_URL}}: put the video's youtu.be URL in once it is live")
                elif re.match(r"https?://(?:www\.|m\.)?(?:youtu\.be/|youtube\.com/)\S+", link):
                    r.ok("full breakdown", link)
                else:
                    r.say("FAIL", "full breakdown", f"'{link or '(nothing)'}' is not a youtu.be / youtube.com URL or {{{{VIDEO_URL}}}}")
                paras = [p for p in re.split(r"\n\s*\n", desc.strip()) if p.strip()]
                if len(paras) < 2 or not paras[1].lstrip().startswith("Full breakdown:"):
                    r.warn("full breakdown", "it should start the second paragraph")

        # disclosure
        need = {
            "AI voice": r"\bAI[\s-]*(?:generated[\s-]*)?(?:voice|narration|voice-?over)\b|\b(?:voice|narration)\b[^.\n]{0,30}\bAI\b",
            "music credit or AI music": r"\bAI[\s-]*(?:generated[\s-]*)?music\b|\bmusic\b[^.\n]{0,25}\bAI[\s-]*generated\b|(?m:^Music:[^\n]*\b(?:CC[\s-]?BY|CC0)\b)",
            # NEW-FORMAT pieces show real screen recordings and screenshots: saying so is the disclosure
            "illustration / animated in code": r"illustrat|animated in code" + (r"|screen[\s-]?record|screenshot" if new else ""),
            "Not affiliated": r"not\s+affiliated",
        }
        missing = [k for k, pat in need.items() if not re.search(pat, desc, re.I)]
        r.check(not missing, "disclosure", "AI voice, AI music or a credited CC track, illustration / animated in code, Not affiliated", "missing: " + ", ".join(missing))

        # a CC BY track (bin/music_pick.py) must be credited
        try:
            music = json.loads((ep / "audio" / "music_meta.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            music = {}
        if "licenses/by/" in str(music.get("license", "")):
            uncredited = [t for t in music.get("titles") or [] if t not in desc]
            r.check("CC BY" in desc and not uncredited, "music credit", "the CC BY music is credited",
                    "the description lacks the CC BY credit line" + (f" for {', '.join(uncredited)}" if uncredited else "") + " (bin/music_pick.py prints it)")

        # source and website
        src = re.search(r"^[ \t]*Source:[ \t]*(https?://\S+)", desc, re.M | re.I) or re.search(r"^[ \t]*Sources?[ \t]*:?[ \t]*\n[ \t]*(https?://\S+)", desc, re.M | re.I)
        if src:
            r.ok("source link", src.group(1))
        elif URL.search(desc):
            r.warn("source link", "no 'Source: <url>' line (a URL is present)")
        else:
            r.say("FAIL", "source link", "no 'Source: <url>' line and no URL at all")
        if not re.search(r"^[ \t]*Website:[ \t]*https?://\S+", desc, re.M | re.I):
            r.warn("website", "no 'Website: <url>' line")

    # claims in our own voice
    for label, s in (("title", title), ("description", desc)):
        for m in CLAIMS.finditer(s):
            a, b = max(0, m.start() - 28), min(len(s), m.end() + 28)
            sent_a = s.rfind("\n", 0, m.start()) + 1
            sent_b = s.find("\n", m.end())
            line = s[sent_a: sent_b if sent_b >= 0 else len(s)]
            note = " (looks attributed: check)" if ATTRIB.search(line) else ""
            snippet = re.sub(r"\s+", " ", s[a:b]).strip()
            r.warn("claims", f"'{m.group(0)}' in the {label}: ...{snippet}...{note}")

    # tags
    clean = [t for t in tags if isinstance(t, str) and t.strip()]
    total = sum(len(t) + (2 if " " in t else 0) for t in clean) + max(0, len(clean) - 1)
    if not clean:
        r.warn("tags", "none")
    else:
        r.check(total <= TAGS_MAX, "tags", f"{len(clean)} tags, {total} chars (limit {TAGS_MAX}, commas and quotes counted)", f"{total} chars (limit {TAGS_MAX}, commas and quotes counted)")
        r.check(len(clean) <= 15, "tag count", f"{len(clean)} tags", f"{len(clean)} tags: at most 15, only what people type (NEW-FORMAT, ~/growth/SEO.md)")
        if len(clean) < 6:
            r.warn("tags", f"{len(clean)} tags (6-15 recommended)")
        if any("<" in t or ">" in t for t in clean):
            r.say("FAIL", "tags", "a tag contains < or >")
    return


# ------------------------------------------------------------------ thumbnail and captions
def check_thumb(r: Report, ep: Path, kind: str) -> None:
    f = ep / "publish" / "thumbnail.jpg"
    if kind != "video":
        r.skip("thumbnail", "not needed for a Short")
        return
    if not f.is_file():
        r.say("FAIL", "thumbnail", f"missing: {f}")
        return
    info = ffprobe(f)
    s = (info or {}).get("streams", [{}])[0]
    size = f.stat().st_size
    w, h = s.get("width"), s.get("height")
    r.check(s.get("codec_name") == "mjpeg", "thumbnail", "JPEG", f"not a JPEG ({s.get('codec_name')})")
    r.check((w, h) == (1280, 720), "thumbnail size", "1280x720", f"{w}x{h} (need 1280x720)")
    r.check(size < 2_000_000, "thumbnail bytes", f"{size / 1e6:.2f} MB (limit 2 MB)", f"{size / 1e6:.2f} MB (limit 2 MB)")


def check_learning_record(r: Report, ep: Path, kind: str) -> None:
    """What bin/retro.py needs in order to learn from the numbers: the exact words on a video's thumbnail (publish/thumb_text.txt) and every piece's hook (publish/hook.txt, or a Short's short_craft hook in
    publish/format.json). A missing record is only a WARN: the piece's retro then says 'not recorded' (MISTAKES M18, RUNBOOK section 5)."""
    pub = ep / "publish"

    def text(name):
        try:
            return (pub / name).read_text(encoding="utf-8").strip()
        except OSError:
            return ""

    if kind == "video":
        if text("thumb_text.txt"):
            r.ok("thumb text", "publish/thumb_text.txt")
        else:
            r.warn("thumb text", "publish/thumb_text.txt is missing or empty: write the exact words on the chosen thumbnail (one line); the retro says 'not recorded' without it (RUNBOOK section 5)")
    try:
        craft = (((json.loads((pub / "format.json").read_text(encoding="utf-8")) or {}).get("short_craft") or {}).get("hook") or {})
    except (OSError, ValueError, AttributeError):
        craft = {}
    if text("hook.txt") or (kind == "short" and craft.get("kind")):
        r.ok("hook record", "publish/hook.txt" if text("hook.txt") else "short_craft hook in publish/format.json")
    else:
        r.warn("hook record", "publish/hook.txt is missing or empty: write one line '<typed_headline|moving_number|question|cold_open>: <the words or the picture>' (RUNBOOK section 5)")
    if text("date_hook.txt"):
        r.ok("date hook", "publish/date_hook.txt")
    else:
        r.warn("date hook", "publish/date_hook.txt is missing or empty: one line 'news: <what happened, date>', 'anniversary: <what, date>' or 'none' (RUNBOOK section 5)")


DATED = re.compile(r"\b(today|tonight|tomorrow|this week|this morning)\b", re.I)


def check_dated_words(r: Report, ep: Path) -> None:
    """A video stays up: "today" is false once the day passes (MISTAKES M141: a Short's hook read 25 DEC: LIVE TODAY). A WARN on the title, thumbnail words, hook and spoken lines."""
    def read(rel):
        try:
            return (ep / rel).read_text(encoding="utf-8")
        except OSError:
            return ""

    places = {"thumbnail words": read("publish/thumb_text.txt"), "hook": read("publish/hook.txt")}
    try:
        places["title"] = str(json.loads(read("publish/metadata.json")).get("title", ""))
        places["spoken lines"] = " ".join(str(line.get("text", "")) for line in json.loads(read("script.json")).get("lines", []))
    except (ValueError, AttributeError, TypeError):
        pass
    found = [f"'{w}' in the {where}" for where, s in places.items() for w in sorted({m.lower() for m in DATED.findall(s)})]
    if found:
        r.warn("dated words", ", ".join(found) + ": false once the day passes; name the date or the event instead")
    else:
        r.ok("dated words", "none")


def check_pinned_comment(r: Report, ep: Path) -> None:
    """The factory posts and pins publish/pinned_comment.txt itself (bin/studio_chores.py). It leaves a comment to the owner when the file is missing, over the limit, or holds an @mention
    (YouTube would turn it into one): only a WARN, so the builder can still upload, but it says why the chore will not run (RUNBOOK section 10)."""
    try:
        text = (ep / "publish" / "pinned_comment.txt").read_text(encoding="utf-8").strip()
    except OSError:
        text = ""
    if not text:
        r.warn("pinned comment", "publish/pinned_comment.txt is missing or empty: the factory has nothing to post and pin after the slot (RUNBOOK section 10)")
    elif re.search(r"@\w", text):
        r.warn("pinned comment", "publish/pinned_comment.txt contains an @mention: the factory will NOT post it (YouTube turns @name into a mention); write the handle without the @ (RUNBOOK section 10)")
    elif len(text) > 9500:
        r.warn("pinned comment", f"publish/pinned_comment.txt is {len(text)} characters: the factory posts at most 9,500 (RUNBOOK section 10)")
    else:
        r.ok("pinned comment", f"publish/pinned_comment.txt ({len(text)} characters, no @)")


def srt_time(h, m, s, ms) -> float:
    return int(h) * 3600 + int(m) * 60 + int(s) + int(ms) / 1000.0


def check_srt(r: Report, ep: Path, dur: float | None) -> None:
    f = ep / "publish" / "captions.en.srt"
    if not f.is_file():
        r.say("FAIL", "captions", f"missing: {f}")
        return
    text = f.read_text(encoding="utf-8", errors="replace").replace("\r\n", "\n")
    cues = []
    for m in re.finditer(r"(\d+):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d+):(\d{2}):(\d{2})[,.](\d{3})[^\n]*\n((?:[^\n]+\n?)+)", text):
        g = m.groups()
        cues.append((srt_time(*g[:4]), srt_time(*g[4:8]), g[8].strip()))
    if not cues:
        r.say("FAIL", "captions", "no cues found in captions.en.srt")
        return
    probs = []
    if any(b <= a for a, b, _ in cues):
        probs.append("a cue ends before it starts")
    if any(c2[0] < c1[0] for c1, c2 in zip(cues, cues[1:])):
        probs.append("cues out of order")
    if any(not t for _, _, t in cues):
        probs.append("an empty cue")
    first, last = cues[0][0], max(c[1] for c in cues)
    covered = sum(b - a for a, b, _ in cues)
    if first > 3.0:
        probs.append(f"the first cue starts at {first:.1f} s (within 3 s expected)")
    if dur:
        if last > dur + 0.5:
            probs.append(f"the last cue ends at {last:.1f} s, after the video ({dur:.1f} s)")
        if last < dur - 5.0:
            probs.append(f"the last cue ends at {last:.1f} s, {dur - last:.1f} s before the end ({dur:.1f} s)")
    r.check(not probs, "captions", f"{len(cues)} cues, {first:.1f} - {last:.1f} s" + (f" of {dur:.1f} s" if dur else ""), "; ".join(probs))
    if dur and covered / dur < 0.4:
        r.warn("captions", f"cues cover only {100 * covered / dur:.0f}% of the video (speech is usually 60-80%)")
    longest = max(b - a for a, b, _ in cues)
    if longest > 8.0:
        r.warn("captions", f"a cue lasts {longest:.1f} s (split long cues)")


# ------------------------------------------------------------------ main
def main() -> int:
    ap = argparse.ArgumentParser(description="file and metadata gates for a finished piece")
    ap.add_argument("episode", help="episode folder (path, or an id under Motion_as_kit/episodes)")
    ap.add_argument("--json", help="also write the summary JSON here")
    ap.add_argument("--name", action="append", default=[], help="the tool's name (repeatable, also an aka) that the title must contain within its first 4 words")
    ap.add_argument("--run", help="the pair-builder run whose topic claim names the tool (default $PAIR_RUNID)")
    args = ap.parse_args()
    ep = resolve(args.episode)
    if ep is None:
        print(f"lint_publish: no such episode folder: {args.episode}", file=sys.stderr)
        return 2
    r = Report()
    new = short_craft.new_format(ep, args.run)
    print(f"lint_publish {ep}" + ("  (NEW FORMAT limits)" if new else ""))
    facts = check_file(r, ep, new)
    check_meta(r, ep, facts, expected_names(ep, args.name, args.run), new)
    check_thumb(r, ep, facts["kind"] or guess_kind(ep))
    check_learning_record(r, ep, facts["kind"] or guess_kind(ep))
    check_dated_words(r, ep)
    check_pinned_comment(r, ep)
    check_srt(r, ep, facts["duration_v"])
    ok = not r.fails
    print(("RESULT PASS" if ok else "RESULT FAIL") + f": {len(r.fails)} fail(s), {len(r.warns)} warning(s), {len(r.to_fill)} to fill")
    summary = dict(facts, **{"pass": ok, "fails": r.fails, "warns": r.warns, "to_fill": r.to_fill})
    summary["kind"] = facts["kind"] or guess_kind(ep)
    print(json.dumps(summary, separators=(",", ":")))
    if args.json:
        Path(args.json).parent.mkdir(parents=True, exist_ok=True)
        Path(args.json).write_text(json.dumps(summary, indent=1), encoding="utf-8")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
