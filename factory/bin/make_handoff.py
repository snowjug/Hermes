#!/usr/bin/env python3
"""make_handoff.py -> prints the BATCH-HANDOFF.md table of the 8 pieces (ASCII only), built from disk and ytauto.

Columns: folder, style (theme), title, voice, duration, ytauto job, YouTube URL, scheduled IST, gates, known issues.
The narrative sections of BATCH-HANDOFF.md are written by hand; this only keeps the facts honest.
"""
import json, re, subprocess, sys, unicodedata
from pathlib import Path

HOME = Path.home() / "hermes-run"
KIT = HOME / "Hermes/Motion_as_kit"
YT = HOME / "Hermes/yt-automation"
CLI = str(YT / ".venv/bin/ytauto")

PIECES = [  # (episode, tool folder under batch/, status file)
    ("2026-12-19-deskdive", "deskdive", "status.json"),
    ("2026-12-19-deskdive-short", "deskdive", "short-status.json"),
    ("2026-12-20-argus", "argus", "status.json"),
    ("2026-12-20-argus-short", "argus", "short-status.json"),
    ("2026-12-21-liquidglass", "liquidglass", "status.json"),
    ("2026-12-21-liquidglass-short", "liquidglass", "short-status.json"),
    ("2026-12-22-cloudlab", "cloudlab", "status.json"),
    ("2026-12-22-cloudlab-short", "cloudlab", "short-status.json"),
]
KNOWN = json.loads((HOME / "batch/handoff_known_issues.json").read_text()) if (HOME / "batch/handoff_known_issues.json").exists() else {}
VOICES = json.loads((HOME / "batch/handoff_voices.json").read_text()) if (HOME / "batch/handoff_voices.json").exists() else {}


def ascii_(s: str) -> str:
    s = (s or "").replace("\u2013", "-").replace("\u2014", "-").replace("\u2019", "'").replace("\u2018", "'")
    s = s.replace("\u201c", '"').replace("\u201d", '"').replace("\u00b7", "-").replace("\u2022", "-").replace("\u00d7", "x")
    return unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()


def jobs() -> dict:
    out = subprocess.run([CLI, "status", "--all"], cwd=YT, capture_output=True, text=True).stdout
    res = {}
    for m in re.finditer(r"^(\d{8}-[0-9a-f]{6})\s+(\S+)\s+(.+?)\s{2,}(.+)$", out, re.M):
        res[m.group(4).strip()] = {"job": m.group(1), "status": m.group(2), "at": m.group(3).strip()}
    for title, j in res.items():
        show = subprocess.run([CLI, "show", j["job"]], cwd=YT, capture_output=True, text=True).stdout
        u = re.search(r"^url:\s*(\S+)", show, re.M)
        j["url"] = u.group(1) if u else "-"
    return res


def table() -> str:
    J = jobs()
    rows = []
    for ep, tool, sf in PIECES:
        d = KIT / "episodes" / ep
        meta = json.loads((d / "publish/metadata.json").read_text()) if (d / "publish/metadata.json").exists() else {}
        title = meta.get("title", "?")
        theme = json.loads((d / "episode.json").read_text()).get("theme", "?")
        st = {}
        try:
            st = json.loads((HOME / f"batch/{tool}/{sf}").read_text())
        except Exception:
            pass
        voice = VOICES.get(ep) or re.sub(r"\s+", " ", str(st.get("voice") or "?"))[:60]
        dur = "?"
        g = {}
        if (d / "out/final.mp4").exists():
            p = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(d / "out/final.mp4")],
                               capture_output=True, text=True)
            try:
                dur = f"{float(p.stdout.strip()):.1f} s"
            except ValueError:
                pass
        if (d / "out/gates.json").exists():
            g = json.loads((d / "out/gates.json").read_text())
        gates = (f"{g.get('lufs')} LUFS, TP {g.get('true_peak')}, Whisper {g.get('whisper')}, "
                 f"{'PASS' if g.get('pass') else 'NOT PASSED'}") if g else "-"
        j = J.get(title, {})
        rows.append([ep, theme, title, voice, dur, j.get("job", "-"), j.get("url", "-"),
                     (j.get("at") or "-") + (f" ({j['status']})" if j else ""), gates, KNOWN.get(ep, "")])
    hdr = ["Folder (Motion_as_kit/episodes/)", "Style", "Title", "Voice", "Duration", "ytauto job", "YouTube URL",
           "Scheduled (IST) and job state", "Gates (final.mp4)", "Known issues"]
    out = ["| " + " | ".join(hdr) + " |", "|" + "|".join(["---"] * len(hdr)) + "|"]
    for r in rows:
        out.append("| " + " | ".join(ascii_(str(c)).replace("|", "/") for c in r) + " |")
    return "\n".join(out)


def pinned() -> str:
    out = []
    for ep, _tool, _sf in PIECES:
        f = KIT / "episodes" / ep / "publish/pinned_comment.txt"
        if f.exists():
            out.append(f"### {ep}\n\n" + "\n".join("    " + ln for ln in ascii_(f.read_text()).strip().splitlines()) + "\n")
    return "\n".join(out)


def full() -> str:
    """BATCH-HANDOFF.md = hand-written head + generated table + generated pinned comments + static sections + hand-written tail."""
    head = (HOME / "batch/HANDOFF_head.md").read_text()
    static = (HOME / "batch/HANDOFF_static.md").read_text().split("\n", 1)[1]
    tail = (HOME / "batch/HANDOFF_tail.md").read_text()
    doc = (head.rstrip() + "\n\n## The 8 pieces\n\n" + table() + "\n\n## Pinned comments (optional, the robot cannot post comments)\n\n"
           "Open the video's public watch page, post the text as a comment, then the three dots next to your comment > Pin. Dated facts: re-read the repo first.\n\n" + pinned() + "\n" + static.rstrip() + "\n\n" + tail.strip() + "\n")
    return ascii_(doc)


def main():
    if "--full" in sys.argv:
        out = HOME / "BATCH-HANDOFF.md"
        out.write_text(full())
        print(f"wrote {out} ({out.stat().st_size} bytes)")
    else:
        print(table())


if __name__ == "__main__":
    main()
