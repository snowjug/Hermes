#!/usr/bin/env python3
"""upload_piece.py <episode-folder> --at "YYYY-MM-DD HH:MM" [--video-url URL] [--dry-run] [--hold]

The producer's one-stop upload of ONE finished piece (run it only for pieces that passed their gates):
  1. checks out/final.mp4, publish/metadata.json (and publish/thumbnail.jpg for a video); runs lint_publish.py and lint_format.py when they exist (FAIL aborts);
  2. for a Short: replaces the literal {{VIDEO_URL}} in the description with --video-url (written to publish/metadata.upload.json, the source metadata is untouched);
  3. refuses to add when a ytauto job with the same title already exists (never upload twice);
  4. `ytauto add <final.mp4> --metadata ... [--thumbnail ...] --altered-content --visibility public --at "<IST time>"` (+ --hold when asked);
  5. uploads NOW (`xvfb-run -a ytauto upload <job>`, headed Chrome under Xvfb, takes the robot's lock) instead of waiting for the 10-minute tick;
  6. `ytauto verify --job <job>` (Studio must say Scheduled with the intended time, or Public) and prints a JSON summary {job, url, state, at}.
Times are IST (config timezone Asia/Kolkata). Never queue a slot < 60 minutes away.
"""
import argparse, json, os, re, subprocess, sys, time
from pathlib import Path

YT = Path.home() / "hermes-run/Hermes/yt-automation"
KIT = Path.home() / "hermes-run/Hermes/Motion_as_kit"
CLI = str(YT / ".venv/bin/ytauto")

def run(cmd, timeout=1800, check=False):
    p = subprocess.run(cmd, cwd=YT, capture_output=True, text=True, timeout=timeout)
    out = (p.stdout or "") + (p.stderr or "")
    if check and p.returncode:
        sys.exit(f"FAILED ({p.returncode}): {' '.join(cmd)}\n{out[-1500:]}")
    return p.returncode, out

ap = argparse.ArgumentParser()
ap.add_argument("episode"); ap.add_argument("--at", required=True); ap.add_argument("--video-url")
ap.add_argument("--dry-run", action="store_true"); ap.add_argument("--hold", action="store_true")
a = ap.parse_args()

ep = KIT / "episodes" / a.episode.strip("/").split("/")[-1]
final = ep / "out/final.mp4"
meta = ep / "publish/metadata.json"
thumb = ep / "publish/thumbnail.jpg"
short = ep.name.endswith("-short")
for f in (final, meta):
    if not f.exists(): sys.exit(f"missing {f}")
if not short and not thumb.exists(): sys.exit(f"a video needs {thumb}")

# 60-minute lead
import datetime as dt
at = dt.datetime.strptime(a.at, "%Y-%m-%d %H:%M")
now_ist = dt.datetime.now(dt.timezone(dt.timedelta(hours=5, minutes=30))).replace(tzinfo=None)
lead = (at - now_ist).total_seconds() / 60
print(f"slot {a.at} IST is {lead:.0f} min from now (IST now {now_ist:%Y-%m-%d %H:%M})")
if lead < 60: sys.exit("slot is less than 60 minutes away: choose a later slot")

lint = Path.home() / "hermes-run/bin/lint_publish.py"
if lint.exists():
    rc, out = run([sys.executable, str(lint), str(ep)])
    print(out[-2500:])
    if rc not in (0,):
        sys.exit("lint_publish FAILED: fix before uploading")

# the format gate (RUNBOOK section 16): a transformation piece must carry its before/after disclosure; uses $PAIR_RUNID to compare with the topic claim
lint_fmt = Path.home() / "hermes-run/bin/lint_format.py"
if lint_fmt.exists():
    rc, out = run([sys.executable, str(lint_fmt), str(ep)])
    print(out[-2500:])
    if rc != 0:
        sys.exit("lint_format FAILED: fix before uploading (RUNBOOK section 16)")

md = json.loads(meta.read_text())
desc = md.get("description", "")
use = meta
if "{{VIDEO_URL}}" in desc:
    if not a.video_url: sys.exit("the description has {{VIDEO_URL}}: pass --video-url <the video's watch URL>")
    md["description"] = desc.replace("{{VIDEO_URL}}", a.video_url)
    use = ep / "publish/metadata.upload.json"
    use.write_text(json.dumps(md, ensure_ascii=False, indent=2))
if "{{" in json.dumps(md): sys.exit("unfilled {{placeholder}} left in metadata")
title = md["title"]

rc, out = run([CLI, "status", "--all"])
if title in out:
    sys.exit(f"a ytauto job with this title already exists (never upload twice):\n{out[-800:]}")

cmd = [CLI, "add", str(final), "--metadata", str(use), "--altered-content", "--visibility", "public", "--at", a.at]
if not short: cmd += ["--thumbnail", str(thumb)]
if a.hold: cmd += ["--hold"]
print("ADD:", " ".join(cmd))
if a.dry_run: sys.exit(0)
rc, out = run(cmd, check=True)
print(out[-800:])
m = re.search(r"\b(\d{8}-[0-9a-f]{6})\b", out)
if not m: sys.exit("could not find the job id in the add output")
job = m.group(1)
print("job", job)
if a.hold: sys.exit(0)

# upload now (headed Chrome under Xvfb); retry-able errors surface in the output and the job history
rc, out = run(["xvfb-run", "-a", CLI, "upload", job], timeout=3600)
print(out[-1500:])
time.sleep(5)
rc, out = run(["xvfb-run", "-a", CLI, "verify", "--job", job], timeout=1800)
print(out[-1500:])
rc, show = run([CLI, "show", job])
url = (re.search(r"^url:\s*(\S+)", show, re.M) or [None, ""])[1]
state = re.search(r"^status:\s*(\S+)", show, re.M)
summary = {"job": job, "url": url, "status": state.group(1) if state else "?", "episode": ep.name, "at": a.at}

# gate 7, stricter than the verifier: Studio's own Visibility card must say Scheduled with the intended date AND time
# (the Content list shows only the date). Read-only; takes the robot's lock.
vid = re.search(r"([A-Za-z0-9_-]{11})$", url or "")
if vid:
    rc, out = run(["xvfb-run", "-a", str(YT / ".venv/bin/python"), str(Path(__file__).with_name("studio_schedule.py")),
                   vid.group(1), "--expect", a.at], timeout=600)
    line = next((l for l in reversed(out.splitlines()) if l.startswith("{")), "")
    try:
        summary["studio_schedule"] = json.loads(line)
    except Exception:  # noqa: BLE001
        summary["studio_schedule"] = {"ok": False, "raw": out[-400:]}
print(json.dumps(summary))
ok = summary["status"] == "done" and summary.get("studio_schedule", {}).get("ok") is True
sys.exit(0 if ok else 2)
