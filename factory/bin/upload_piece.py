#!/usr/bin/env python3
"""upload_piece.py <episode-folder> --at "YYYY-MM-DD HH:MM" [--video-url URL] [--dry-run] [--hold] [--replace-of JOB]

The producer's one-stop upload of ONE finished piece (run it only for pieces that passed their gates):
  0. SOUND (RUNBOOK section 18): refuses an unheld upload (exit 7) until ~/hermes-run/daily/SOUND-READY exists; after that it refuses (exit 8) a piece whose out/gates.json is missing, older than
     out/final.mp4, or lacks PASS for the `sfx_density` and `voice>sfx` gates, or whose out/sound_report.json is not the sparse profile's. --dry-run and --hold only print a NOTE.
     QUALITY (owner, 1 Jan): it refuses (exit 10) without out/qa/heard.txt and out/qa/verdict.md (~/audit/video_qa.sh, ending in SHIP or FIX) newer than out/final.mp4.
  1. checks out/final.mp4, publish/metadata.json (and publish/thumbnail.jpg for a video); runs lint_publish.py and lint_format.py when they exist (FAIL aborts);
  2. for a Short: replaces the literal {{VIDEO_URL}} in the description with --video-url (written to publish/metadata.upload.json, the source metadata is untouched; a --dry-run writes it to the temp dir instead);
  3. refuses to add when a ytauto job with the same title already exists (never upload twice);
  4. `ytauto add <final.mp4> --metadata ... [--thumbnail ...] --altered-content --visibility public --at "<IST time>"` (+ --hold when asked);
  5. uploads NOW (`xvfb-run -a ytauto upload <job>`, headed Chrome under Xvfb, takes the robot's lock) instead of waiting for the 10-minute tick;
  6. `ytauto verify --job <job>` (Studio must say Scheduled with the intended time, or Public) and prints a JSON summary {job, url, state, at}.
Times are IST (config timezone Asia/Kolkata). Never queue a slot < 60 minutes away.
"""
import argparse, json, os, re, subprocess, sys, tempfile, time
from pathlib import Path

YT = Path.home() / "hermes-run/Hermes/yt-automation"
KIT = Path(os.environ.get("UPLOAD_KIT") or (Path.home() / "hermes-run/Hermes/Motion_as_kit"))  # UPLOAD_KIT: tests
CLI = os.environ.get("UPLOAD_CLI") or str(YT / ".venv/bin/ytauto")  # UPLOAD_CLI: tests
HOME = Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run"))
SOUND_READY = HOME / "daily/SOUND-READY"  # RUNBOOK section 18: no upload until the sparse sound profile and its gates exist
os.environ.setdefault("YTAUTO_LOCK_WAIT_S", "1800")  # ytauto upload queues for the robot's lock instead of giving up (other jobs hold it for long stretches)

def run(cmd, timeout=1800, check=False):
    p = subprocess.run(cmd, cwd=YT, capture_output=True, text=True, timeout=timeout)
    out = (p.stdout or "") + (p.stderr or "")
    if check and p.returncode:
        sys.exit(f"FAILED ({p.returncode}): {' '.join(cmd)}\n{out[-1500:]}")
    return p.returncode, out

ap = argparse.ArgumentParser()
ap.add_argument("episode"); ap.add_argument("--at", required=True); ap.add_argument("--video-url")
ap.add_argument("--dry-run", action="store_true"); ap.add_argument("--hold", action="store_true")
ap.add_argument("--replace-of", metavar="JOB", help="the ytauto job this upload REPLACES (the sound re-mix of a scheduled piece, bin/sound_replace.py): the one job allowed to carry the same title")
a = ap.parse_args()
APPROVED = HOME / "daily/OWNER-APPROVED-REPLACE"  # the owner's exceptions to daily/POLICY-HOLD: old video ids and their job ids, '#' comments
listed = {w for ln in (APPROVED.read_text(encoding="utf-8").splitlines() if APPROVED.is_file() else []) for w in ln.split("#", 1)[0].split()}
if a.replace_of and not a.dry_run and (HOME / "daily/POLICY-HOLD").exists() and a.replace_of not in listed:
    print("HOLD: daily/POLICY-HOLD: no replacement re-uploads until the owner lifts it (only the ids in daily/OWNER-APPROVED-REPLACE may be replaced)")
    sys.exit(9)

# the SOUND hold (RUNBOOK section 18): a ytauto job that is not held is uploaded by the 10-minute tick, so the add itself must wait
if not SOUND_READY.exists():
    hold_msg = (f"HOLD: {SOUND_READY} does not exist yet: the sparse sound profile and its gates (RUNBOOK section 18) are still being built. "
                "Do not upload: write `pair_status.py --log \"waiting for SOUND-READY\"`, keep working on everything else and re-check every 15 minutes; "
                "when the file exists, re-sound your pair with the profile, re-run bin/final_gate.sh and upload then.")
    if a.dry_run or a.hold:
        print("NOTE: " + hold_msg + " (a real, unheld upload is refused)")
    else:
        print(hold_msg, file=sys.stderr)
        sys.exit(7)

ep = KIT / "episodes" / a.episode.strip("/").split("/")[-1]
final = ep / "out/final.mp4"
meta = ep / "publish/metadata.json"
thumb = ep / "publish/thumbnail.jpg"
short = ep.name.endswith("-short")
for f in (final, meta):
    if not f.exists(): sys.exit(f"missing {f}")
if not short and not thumb.exists(): sys.exit(f"a video needs {thumb}")

def sound_gate_problem():
    """RUNBOOK section 18: after SOUND-READY a piece goes up only with the sound gates of ITS current mix (out/gates.json written after out/final.mp4, sfx_density and voice>sfx PASS, mixed with the sparse profile)."""
    g, rep = ep / "out/gates.json", ep / "out/sound_report.json"
    if not g.exists():
        return "out/gates.json is missing: run bin/final_gate.sh <episode> < /dev/null first (RUNBOOK section 9)"
    try:
        gj = json.loads(g.read_text(encoding="utf-8"))
    except ValueError:
        return "out/gates.json is unreadable: re-run bin/final_gate.sh"
    if g.stat().st_mtime + 1 < final.stat().st_mtime:
        return "out/gates.json is older than out/final.mp4: re-run bin/final_gate.sh on the file you upload"
    s = gj.get("sound")
    if not s:
        return "out/gates.json has no `sound` block (sfx_density, voice>sfx): re-run bin/final_gate.sh, its qa_audio.py now measures the sound (RUNBOOK section 18)"
    bad = [f"{k}={s.get(k)}" for k in ("sfx_density", "voice>sfx") if s.get(k) != "PASS"]
    if s.get("sfx_audible") == "FAIL":  # S8 (MISTAKES M30): a silent cue; a gates.json from before the check has no such key
        bad.append("sfx_audible=FAIL (a hit nobody can hear: see out/sound_report.json `audibility`)")
    music = s.get("voice>music")  # S9-S10 (RUNBOOK section 18): every new upload needs it; a replacement of an upload gated before the check is only refused when it says FAIL
    if music == "FAIL" or (not a.replace_of and music not in ("PASS", "SKIP")):
        bad.append(f"voice>music={music} (the music gate, RUNBOOK section 18: re-run bin/final_gate.sh; on a FAIL re-mix with analysis/sfx_mix.py, which levels and ducks the bed)")
    if s.get("drum_free") == "FAIL":  # daily/FEEDBACK-30DEC.md B: a new piece's bed has no percussion
        bad.append("drum_free=FAIL (the music must be drum-free: bin/music_pick.py picks a drum-free track)")
    if s.get("music_licence") == "FAIL":  # daily/FEEDBACK-1JAN.md 2: composed CC0 / CC BY music, no generated loops
        bad.append("music_licence=FAIL (the bed must be a composed CC0 / CC BY track: bin/music_pick.py)")
    if bad:
        return "the sound gates did not PASS (" + ", ".join(bad) + "): thin the cue sheet / re-mix with analysis/sfx_mix.py and re-run bin/final_gate.sh (RUNBOOK section 18)"
    if not rep.exists():
        return "out/sound_report.json is missing: the mix was not made by the sparse analysis/sfx_mix.py (RUNBOOK section 18)"
    try:
        profile = json.loads(rep.read_text(encoding="utf-8")).get("profile")
    except ValueError:
        profile = None
    if profile != "sparse":
        return f"out/sound_report.json says the profile was {profile!r}: SFX_PROFILE=dense is never for an upload (RUNBOOK section 18)"
    return None

if SOUND_READY.exists():
    problem = sound_gate_problem()
    if problem:
        if a.dry_run:
            print("NOTE: " + problem + " (a real upload is refused)")
        else:
            print("SOUND GATE: " + problem, file=sys.stderr)
            sys.exit(8)

def quality_gate_problem():
    """Owner, 1 Jan (~/story/QUALITY.md, RUNBOOK section 20): ~/audit/video_qa.sh has checked the very file that goes up (speech check and a fresh critic's verdict)."""
    for name in ("out/qa/heard.txt", "out/qa/verdict.md"):
        f = ep / name
        if not f.is_file() or not f.read_text(encoding="utf-8", errors="replace").strip():
            return f"{name} is missing or empty"
        if f.stat().st_mtime + 1 < final.stat().st_mtime:
            return f"{name} is older than out/final.mp4"
    if not re.search(r"\b(SHIP|FIX)\b", (ep / "out/qa/verdict.md").read_text(encoding="utf-8", errors="replace")):
        return "out/qa/verdict.md has no SHIP or FIX line (the critic did not finish)"
    return None

problem = quality_gate_problem()
if problem:
    problem += ": run ~/audit/video_qa.sh out/final.mp4 publish/captions.en.srt publish/metadata.json en on this file and fix what it finds (RUNBOOK section 20)"
    if a.dry_run:
        print("NOTE: " + problem + " (a real upload is refused)")
    else:
        print("QUALITY GATE: " + problem, file=sys.stderr)
        sys.exit(10)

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
    # a dry-run must not touch the piece: studio_read/slot_check compare a live Short with this file (the previous dry-run left a placeholder URL in a scheduled Short's)
    use = Path(tempfile.gettempdir()) / f"upload_piece_{ep.name}_metadata.upload.json" if a.dry_run else ep / "publish/metadata.upload.json"
    use.write_text(json.dumps(md, ensure_ascii=False, indent=2))
if "{{" in json.dumps(md): sys.exit("unfilled {{placeholder}} left in metadata")
title = md["title"]

rc, out = run([CLI, "status", "--all"])
rows = [ln.split() for ln in out.splitlines() if title in ln and re.match(r"^\d{8}-[0-9a-f]{6}\s", ln.strip())]
same_title = [r[0] for r in rows if not (len(r) > 1 and r[1] == "cancelled")]  # a replaced upload's earlier, cancelled job does not count for --replace-of
if title in out and not (a.replace_of and same_title and set(same_title) == {a.replace_of}):
    sys.exit(f"a ytauto job with this title already exists (never upload twice):\n{out[-800:]}")

cmd = [CLI, "add", str(final), "--metadata", str(use), "--altered-content", "--visibility", "public", "--at", a.at]
if not short or thumb.exists(): cmd += ["--thumbnail", str(thumb)]  # a Short's custom thumbnail (bin/short_thumb.py) is set once YouTube has processed it
if (ep / "publish/captions.en.srt").is_file(): cmd += ["--captions", str(ep / "publish/captions.en.srt")]  # API uploads add them
if a.replace_of: cmd += ["--replaces", a.replace_of]
if a.hold: cmd += ["--hold"]
print("ADD:", " ".join(cmd))
if a.dry_run: sys.exit(0)
if (Path.home() / "YOUTUBE-STOPPED").exists():
    print("STOP: ~/YOUTUBE-STOPPED: no YouTube uploads or Studio use; nothing was added. Do not retry, run ytauto login or remove the file.")
    sys.exit(9)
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
                   "--expect", a.at, "--", vid.group(1)], timeout=600)  # '--': a video id may start with '-' (MISTAKES M22)
    line = next((l for l in reversed(out.splitlines()) if l.startswith("{")), "")
    try:
        summary["studio_schedule"] = json.loads(line)
    except Exception:  # noqa: BLE001
        summary["studio_schedule"] = {"ok": False, "raw": out[-400:]}
print(json.dumps(summary))
ok = summary["status"] == "done" and summary.get("studio_schedule", {}).get("ok") is True
sys.exit(0 if ok else 2)
