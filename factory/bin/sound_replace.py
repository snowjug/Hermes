#!/usr/bin/env python3
"""sound_replace.py: re-sound the 10 scheduled pieces. For each PAIR (video + Short) the sparse version is uploaded as a NEW job at the same slot, read back in Studio, and only then the old
uploads are retired (Visibility PRIVATE, never deleted) and every stored id is moved (DAILY-ADDENDUM-sound.md section 3, RUNBOOK section 18).

  sound_replace.py init [--force]               build daily/replace.json: the 5 pairs, each piece matched to its ytauto job by the title of its own publish/metadata.json
  sound_replace.py status                       one line per piece
  sound_replace.py again PAIR                   a second replacement of a finished pair (the music re-mix of 22 Dec): the current uploads become the ones to replace, then `run PAIR`
  sound_replace.py restore PAIR                 undo the latest round without an upload: the earlier Private uploads are scheduled again (studio_reschedule --restore), then `run PAIR`
  sound_replace.py check PAIR                   no Studio: the artifacts and the preconditions of a pair (what `run` would need)
  sound_replace.py run PAIR [--dry-run]         do every step that is left for the pair, verified one by one; resumable (the journal says where it stopped)
  sound_replace.py rollback PAIR                the NEW uploads of a pair that cannot be completed go Private again (the old ones stay as they are)
  sound_replace.py reset                        forget the failure counter (after the cause is fixed)
  sound_replace.py report                       rewrite daily/SOUND-REMIX.md from the journal and the reports

Steps of a pair, in this order (the journal state of each piece: pending -> scheduled_new -> retired_old -> done):
  1 artifacts   out/resound/report.json ok, out/final.mp4 is the sparse file the report names, out/gates.json PASS with the `sound` gates, sparse sound_report.json, the video stream bit-identical
                to out/final.dense.mp4 (md5), the duration within 0.1 s (a second round names the file it replaces in the report as "old_file" and, with "music": true, also needs voice>music PASS)
  2 upload new  bin/upload_piece.py <episode> --at <the same slot> --replace-of <old job> [--video-url <the NEW video's URL> for the Short]; the video first, then the Short; each one read back in Studio
                (Scheduled at the exact slot). A job with the title that is not the old one is adopted instead of added a second time.
  3 retire old  only when BOTH new ones are Scheduled: `ytauto cancel` the two old jobs (the verifier must not "repair" a Private video), then bin/studio_retire.py for the old video and the old Short
  4 registries  the README Published row (only the ids of that row), the topic registry (topic_claim.py publish: the newest record wins), the run's STATUS.json urls
Rules: never a piece that is Public; a slot less than 3 h away is left alone; at most 8 replacement uploads in any 24 h; 2 failures in a row stop everything (reset after the cause is fixed); the file
daily/NO-REPLACE (or DAILY_NO_REPLACE=1) stops it; a captcha / sign-in / verification prompt (exit 4 of a Studio tool) writes daily/NO-REPLACE and leaves the originals; nothing is ever deleted in Studio.
State: daily/replace.json (atomic), log: daily/replace.log, owner lines: daily/SOUND-OWNER-TODO.md (the supervisor shows them in OWNER-TODO.md), the report: daily/SOUND-REMIX.md.
Environment (tests): DAILY_HOME, REPLACE_KIT, REPLACE_YT, README_MD, REPLACE_UPLOAD_CMD / REPLACE_SCHEDULE_CMD / REPLACE_RETIRE_CMD / REPLACE_YTAUTO (command lines that replace the real tools), REPLACE_NO_COMMIT=1.
Exit codes: 0 done, 1 a step failed (journal says which), 2 refused (switch, limits, preconditions), 3 bad usage / nothing to do.
"""
import argparse
import fcntl
import hashlib
import json
import os
import re
import shlex
import sqlite3
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

HOME = Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run"))
BIN = Path(__file__).resolve().parent
DAILY = HOME / "daily"
KIT = Path(os.environ.get("REPLACE_KIT") or (HOME / "Hermes/Motion_as_kit"))
YT = Path(os.environ.get("REPLACE_YT") or (HOME / "Hermes/yt-automation"))
README = Path(os.environ.get("README_MD") or (HOME / "Hermes/README.md"))
JOURNAL = DAILY / "replace.json"
LOGFILE = DAILY / "replace.log"
OWNER_FILE = DAILY / "SOUND-OWNER-TODO.md"
REMIX = DAILY / "SOUND-REMIX.md"
UTC = timezone.utc
IST = timezone(timedelta(hours=5, minutes=30))
MIN_LEAD_H = 3
MAX_PER_24H = 8
MAX_FAILS = 2
DURATION_TOL_S = 0.1
ID_RE = re.compile(r"([A-Za-z0-9_-]{11})$")

# pair -> (video episode, Short episode, the daily-factory run that built it (None: the first batch)); the order is the order of the pilot first
PAIRS = {
    "ladybird": ("2026-12-20-ladybird", "2026-12-20-ladybird-short", "r20261220-2230-1"),
    "meshtastic": ("2026-12-19-meshtastic", "2026-12-19-meshtastic-short", "r20261219-2319-1"),
    "stellarium": ("2026-12-19-stellarium", "2026-12-19-stellarium-short", "r20261219-2319-2"),
    "tabletop": ("2026-12-20-tabletopbeamer", "2026-12-20-tabletopbeamer-short", "r20261220-1110-1"),
    "cloudlab": ("2026-12-22-cloudlab", "2026-12-22-cloudlab-short", None),
}
if os.environ.get("REPLACE_PAIRS"):  # tests
    PAIRS = {k: tuple(v) for k, v in json.loads(os.environ["REPLACE_PAIRS"]).items()}
RETRY_SLEEP_S = float(os.environ.get("REPLACE_RETRY_SLEEP_S") or 60)  # while the robot is busy (tests: 0)
BUSY_TRIES = int(os.environ.get("REPLACE_BUSY_TRIES") or 120)  # times RETRY_SLEEP_S, about 2 h: outlasts another user of the robot's lock
# every tool it runs queues for the robot's lock for up to 10 min (inside the subprocess timeouts below) instead of skipping
os.environ.setdefault("YTAUTO_LOCK_WAIT_S", "600")


class Stop(Exception):
    """a step failed or a rule says stop: the text goes into the journal and the log"""

    def __init__(self, msg, code=1):
        super().__init__(msg)
        self.code = code


# ------------------------------------------------------------------ small helpers
def now():
    return datetime.now(UTC)


def iso(dt):
    return dt.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def parse_iso(s):
    return datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=UTC)


def log(msg):
    line = f"{iso(now())} {msg}"
    print(line, flush=True)
    DAILY.mkdir(parents=True, exist_ok=True)
    with open(LOGFILE, "a", encoding="utf-8") as f:
        f.write(line + "\n")


def read_json(path, default=None):
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def write_json_atomic(path, data):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=str(path.parent), prefix=".tmp-" + path.name)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
    os.replace(tmp, path)


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def run(cmd, timeout=1800, env=None, cwd=None):
    try:
        p = subprocess.run([str(c) for c in cmd], capture_output=True, text=True, timeout=timeout, cwd=str(cwd or YT), env={**os.environ, **(env or {})})
    except subprocess.TimeoutExpired as e:  # a hung browser: the caller decides (an uploaded job is adopted by the next run)
        return 124, f"timed out after {timeout} s: {' '.join(str(c) for c in cmd)[:200]} {(e.stdout or b'')[-200:] if isinstance(e.stdout, bytes) else (e.stdout or '')[-200:]}"
    return p.returncode, (p.stdout or "") + (p.stderr or "")


def last_json(text):
    for line in reversed(text.splitlines()):
        line = line.strip()
        if line.startswith("{") and line.endswith("}"):
            try:
                return json.loads(line)
            except ValueError:
                continue
    return {}


def video_id(url):
    m = ID_RE.search(url or "")
    return m.group(1) if m else None


def slot_ist(publish_at_utc):
    """the DB's publish_at (UTC, ISO) -> 'YYYY-MM-DD HH:MM' in IST"""
    dt = datetime.fromisoformat(publish_at_utc.replace("Z", "+00:00"))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=UTC)
    return dt.astimezone(IST).strftime("%Y-%m-%d %H:%M")


def slot_dt(slot):
    return datetime.strptime(slot, "%Y-%m-%d %H:%M").replace(tzinfo=IST)


def switched_off():
    return (DAILY / "NO-REPLACE").exists() or os.environ.get("DAILY_NO_REPLACE") == "1"


def cmd_of(env_name, default):
    return shlex.split(os.environ[env_name]) if os.environ.get(env_name) else default


def upload_cmd():
    return cmd_of("REPLACE_UPLOAD_CMD", [sys.executable, str(BIN / "upload_piece.py")])


def schedule_cmd():
    return cmd_of("REPLACE_SCHEDULE_CMD", ["xvfb-run", "-a", str(YT / ".venv/bin/python"), str(BIN / "studio_schedule.py")])


def retire_cmd():
    return cmd_of("REPLACE_RETIRE_CMD", ["xvfb-run", "-a", str(YT / ".venv/bin/python"), str(BIN / "studio_retire.py")])


def reschedule_cmd():
    return cmd_of("REPLACE_RESCHEDULE_CMD", ["xvfb-run", "-a", str(YT / ".venv/bin/python"), str(BIN / "studio_reschedule.py")])


def ytauto_cmd():
    return cmd_of("REPLACE_YTAUTO", [str(YT / ".venv/bin/ytauto")])


# ------------------------------------------------------------------ the journal
class Journal:
    """daily/replace.json under a lock; every change is written at once"""

    def __enter__(self):
        DAILY.mkdir(parents=True, exist_ok=True)
        self.lock = open(DAILY / ".replace.lock", "a+")
        fcntl.flock(self.lock, fcntl.LOCK_EX)
        self.data = read_json(JOURNAL) or {"version": 1, "created_utc": iso(now()), "pairs": {}, "pieces": {}, "uploads": [], "fails_in_a_row": 0}
        return self

    def __exit__(self, *exc):
        fcntl.flock(self.lock, fcntl.LOCK_UN)
        self.lock.close()

    def save(self):
        write_json_atomic(JOURNAL, self.data)

    def note(self, piece, state=None, **fields):
        p = self.data["pieces"][piece]
        if state:
            p["state"] = state
        for k, v in fields.items():
            if "." in k:
                a, b = k.split(".", 1)
                p.setdefault(a, {})[b] = v
            else:
                p[k] = v
        p.setdefault("history", []).append({"utc": iso(now()), "state": p["state"], "note": fields.get("note")})
        self.save()


def owner_line(text):
    OWNER_FILE.parent.mkdir(parents=True, exist_ok=True)
    old = OWNER_FILE.read_text(encoding="utf-8") if OWNER_FILE.exists() else ""
    if text not in old:
        with open(OWNER_FILE, "a", encoding="utf-8") as f:
            f.write(f"- {text}\n")


# ------------------------------------------------------------------ the ytauto DB (read only)
def db_jobs():
    con = sqlite3.connect(f"file:{YT / 'state.db'}?mode=ro", uri=True)
    con.row_factory = sqlite3.Row
    out = []
    for r in con.execute("select * from jobs"):
        h = json.loads(r["hints_json"] or "{}")
        md = read_json(YT / "work" / r["id"] / "metadata.json") or {}
        out.append({"id": r["id"], "status": r["status"], "publish_at": r["publish_at"], "url": r["video_url"], "verify": (h.get("_verify") or {}).get("state"), "title": md.get("title")})
    con.close()
    return out


def episode_title(ep):
    md = read_json(KIT / "episodes" / ep / "publish" / "metadata.json") or {}
    return md.get("title")


def restore_job(job_id, status="done"):
    """put a job that was cancelled for a retire that failed back, so that the verifier keeps watching the upload that is still scheduled"""
    con = sqlite3.connect(str(YT / "state.db"), timeout=30)
    try:
        con.execute("update jobs set status=? where id=?", (status, job_id))
        con.commit()
    finally:
        con.close()


# ------------------------------------------------------------------ init / status
def cmd_init(a):
    with Journal() as J:
        if J.data["pieces"] and not a.force:
            print("sound_replace: the journal already has pieces; init --force rebuilds it (it keeps the state of pieces that already moved)")
            return 3
        jobs = db_jobs()
        for pair, (vep, sep, run_id) in PAIRS.items():
            J.data["pairs"][pair] = {"video": vep, "short": sep, "run": run_id}
            for kind, ep in (("video", vep), ("short", sep)):
                title = episode_title(ep)
                if not title:
                    raise Stop(f"{ep}: no publish/metadata.json title", 2)
                hits = [j for j in jobs if j["title"] == title and j["status"] == "done"]
                if len(hits) != 1:
                    raise Stop(f"{ep}: {len(hits)} done jobs carry the title {title!r} (need exactly one): {[h['id'] for h in hits]}", 2)
                job = hits[0]
                if job["verify"] != "Scheduled":
                    raise Stop(f"{ep}: job {job['id']} is {job['verify']!r}, not Scheduled: a public piece is never touched", 2)
                old = {"job": job["id"], "video_id": video_id(job["url"]), "url": job["url"], "slot_ist": slot_ist(job["publish_at"]), "title": title}
                prev = J.data["pieces"].get(ep)
                if prev and prev.get("state") not in (None, "pending"):
                    continue  # --force never rewinds a piece that moved
                J.data["pieces"][ep] = {"pair": pair, "kind": kind, "state": "pending", "old": old, "new": {"job": None, "video_id": None, "url": None}, "history": []}
        J.save()
    log("init: journal built for " + ", ".join(PAIRS))
    return cmd_status(a)


def cmd_again(a):
    """a second replacement of a finished pair (the music re-mix of 22 Dec): its pieces go back to pending, the upload they have now is the one to replace; the history goes to "archive" """
    with Journal() as J:
        pr = J.data["pairs"].get(a.pair)
        if not pr:
            print("unknown pair")
            return 3
        jobs = {j["id"]: j for j in db_jobs()}
        fresh = {}
        for kind, ep in (("video", pr["video"]), ("short", pr["short"])):
            p = J.data["pieces"][ep]
            if p["state"] != "done":
                raise Stop(f"{ep}: not done yet ({p['state']}): nothing to replace a second time", 2)
            job = jobs.get(p["new"].get("job"))
            if not job or job["status"] != "done" or job["verify"] != "Scheduled" or not job["url"]:
                raise Stop(f"{ep}: job {p['new'].get('job')} is not a scheduled upload ({job and job['status']}, {job and job['verify']})", 2)
            old = {"job": job["id"], "video_id": video_id(job["url"]), "url": job["url"], "slot_ist": slot_ist(job["publish_at"]), "title": job["title"]}
            fresh[ep] = {"pair": a.pair, "kind": kind, "state": "pending", "round": p.get("round", 1) + 1, "old": old, "new": {"job": None, "video_id": None, "url": None}, "history": []}
        for ep, piece in fresh.items():
            J.data.setdefault("archive", []).append({"episode": ep, **J.data["pieces"][ep]})
            J.data["pieces"][ep] = piece
        J.save()
    log(f"again: {a.pair} is pending a second time (round {max(p['round'] for p in fresh.values())})")
    return 0


def cmd_restore(a):
    """undo the latest round of a finished pair WITHOUT an upload: the uploads of the round before (Private now) are scheduled again and the current ones
    retired by `run PAIR` (same slot, same checks); the history goes to "archive" """
    with Journal() as J:
        pr = J.data["pairs"].get(a.pair)
        if not pr:
            print("unknown pair")
            return 3
        jobs = {j["id"]: j for j in db_jobs()}
        fresh = {}
        for kind, ep in (("video", pr["video"]), ("short", pr["short"])):
            p = J.data["pieces"][ep]
            rnd = p.get("round", 1)
            prev = next((x for x in reversed(J.data.get("archive", [])) if x["episode"] == ep and x.get("round", 1) == rnd - 1), None)
            if p["state"] != "done" or not prev or not prev["new"].get("video_id"):
                raise Stop(f"{ep}: nothing to go back to (state {p['state']}, round {rnd})", 2)
            job, back = jobs.get(p["new"].get("job")), jobs.get(prev["new"].get("job"))
            if not job or job["status"] != "done" or job["verify"] != "Scheduled" or not job["url"]:
                raise Stop(f"{ep}: job {p['new'].get('job')} is not a scheduled upload ({job and job['status']}, {job and job['verify']})", 2)
            if not back or back["status"] != "cancelled" or video_id(back["url"] or "") != prev["new"]["video_id"]:
                raise Stop(f"{ep}: the earlier job {prev['new'].get('job')} is not a retired upload ({back and back['status']})", 2)
            old = {"job": job["id"], "video_id": video_id(job["url"]), "url": job["url"], "slot_ist": slot_ist(job["publish_at"]), "title": job["title"]}
            fresh[ep] = {"pair": a.pair, "kind": kind, "state": "pending", "restore": True, "round": rnd + 1, "old": old, "new": dict(prev["new"]), "history": []}
        for ep, piece in fresh.items():
            J.data.setdefault("archive", []).append({"episode": ep, **J.data["pieces"][ep]})
            J.data["pieces"][ep] = piece
        J.save()
    log(f"restore: {a.pair} goes back to the uploads of the round before: run `sound_replace.py run {a.pair}`")
    return 0


def cmd_status(a):
    j = read_json(JOURNAL)
    if not j:
        print("sound_replace: no journal (run init)")
        return 3
    print(f"{'pair':11s} {'kind':6s} {'state':19s} {'slot (IST)':17s} old job / id  ->  new job / id")
    for ep, p in j["pieces"].items():
        n = p["new"]
        print(f"{p['pair']:11s} {p['kind']:6s} {p['state']:19s} {p['old']['slot_ist']:17s} {p['old']['job']} {p['old']['video_id']}  ->  {n.get('job') or '-'} {n.get('video_id') or '-'}")
    recent = [t for t in j.get("uploads", []) if now() - parse_iso(t) < timedelta(hours=24)]
    print(f"uploads in the last 24 h: {len(recent)} of {MAX_PER_24H}; failures in a row: {j.get('fails_in_a_row', 0)} of {MAX_FAILS}; switch: {'OFF (NO-REPLACE)' if switched_off() else 'on'}")
    return 0


# ------------------------------------------------------------------ step 1: the artifacts
def ffmpeg_video_md5(path):
    rc, out = run(["ffmpeg", "-v", "error", "-i", path, "-map", "0:v", "-c", "copy", "-f", "md5", "-"], timeout=600)
    m = re.search(r"MD5=([0-9a-f]{32})", out)
    if rc or not m:
        raise Stop(f"cannot read the video stream of {path}: {out[-200:]}")
    return m.group(1)


def duration_of(path):
    rc, out = run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path], timeout=120)
    try:
        return float(out.strip().splitlines()[-1])
    except (ValueError, IndexError):
        raise Stop(f"cannot read the duration of {path}: {out[-200:]}")


def check_artifacts(ep):
    """the sparse file of an episode is what its report says, passed the gates and changed nothing but the effects; returns the facts for the journal"""
    d = KIT / "episodes" / ep
    out = d / "out"
    rep = read_json(out / "resound" / "report.json")
    if not rep or rep.get("ok") is not True:
        raise Stop(f"{ep}: out/resound/report.json is missing or not ok ({(rep or {}).get('why_not')})")
    final, dense = out / "final.mp4", out / str(rep.get("old_file") or "final.dense.mp4")  # the file it replaces
    for f in (final, dense):
        if not f.exists():
            raise Stop(f"{ep}: {f.name} is missing")
    if sha256(final) != (rep.get("new") or {}).get("final_sha256"):
        raise Stop(f"{ep}: out/final.mp4 is not the file the report describes (sha256)")
    if sha256(dense) != (rep.get("old") or {}).get("final_sha256"):
        raise Stop(f"{ep}: out/{dense.name} is not the shipped file the report describes (sha256)")
    gates = read_json(out / "gates.json") or {}
    snd = gates.get("sound") or {}
    if not gates.get("pass") or snd.get("sfx_density") != "PASS" or snd.get("voice>sfx") != "PASS":
        raise Stop(f"{ep}: out/gates.json does not say PASS with the sound gates ({gates.get('pass')}, {snd.get('sfx_density')}, {snd.get('voice>sfx')})")
    if rep.get("music") and snd.get("voice>music") != "PASS":
        raise Stop(f"{ep}: out/gates.json does not say voice>music PASS for a music re-mix ({snd.get('voice>music')})")
    if (out / "gates.json").stat().st_mtime + 1 < final.stat().st_mtime:
        raise Stop(f"{ep}: out/gates.json is older than out/final.mp4")
    if (read_json(out / "sound_report.json") or {}).get("profile") != "sparse":
        raise Stop(f"{ep}: out/sound_report.json is not the sparse profile's")
    if ffmpeg_video_md5(str(final)) != ffmpeg_video_md5(str(dense)):
        raise Stop(f"{ep}: the video stream of the new file differs from the one it replaces (only the sound may change)")
    dd = abs(duration_of(str(final)) - duration_of(str(dense)))
    if dd > DURATION_TOL_S:
        raise Stop(f"{ep}: the duration differs by {dd:.3f} s (limit {DURATION_TOL_S} s)")
    return {"final_sha256": sha256(final), "hits_before": (rep.get("old") or {}).get("hits_per_min"), "hits_after": (rep.get("new") or {}).get("hits_per_min"), "duration_delta_s": round(dd, 3)}


# ------------------------------------------------------------------ Studio reads
def studio_state(vid, slot, want="scheduled"):
    """read the Visibility card of a video (read-only, the robot's lock; retries while the robot is busy): returns the tool's JSON; ok only when the state names `want` and the slot matches"""
    for attempt in range(BUSY_TRIES):
        rc, out = run(schedule_cmd() + ["--expect", slot, "--", vid], timeout=900)
        j = last_json(out)
        if rc == 0 and j:
            break
        if ("the robot" in out.lower() and "running" in out.lower()) or "try again in a minute" in out.lower():  # busy, or the channel guard
            time.sleep(RETRY_SLEEP_S)
            continue
        if rc == 4 or re.search(r"captcha|verify it'?s you|sign.?in", out, re.I):
            raise Stop("Studio asks for a sign-in / verification: " + out[-200:], 4)
        break
    state = (j.get("state") or "").lower()
    ok = bool(j.get("ok")) and want in state and "public" not in state
    return ok, j


# ------------------------------------------------------------------ step 2: upload the new ones
def find_new_job(old_job, title):
    for j in db_jobs():
        if j["title"] == title and j["id"] != old_job and j["status"] not in ("cancelled", "failed"):
            return j
    return None


def xvfb():
    return shlex.split(os.environ["REPLACE_XVFB"]) if "REPLACE_XVFB" in os.environ else ["xvfb-run", "-a"]


def finish_new_job(J, ep):
    """a new job that has no video id yet (upload_piece found the robot busy or timed out): `ytauto upload` it (waiting while a tick runs), `ytauto verify` it, read its url"""
    p = J.data["pieces"][ep]
    job = p["new"]["job"]
    log(f"{ep}: the new job {job} has no video yet: uploading it")
    for attempt in range(BUSY_TRIES):
        rc, out = run(xvfb() + ytauto_cmd() + ["upload", job], timeout=3600)
        if rc != 0 and ("tick is running" in out or "try again in a minute" in out):
            time.sleep(RETRY_SLEEP_S)
            continue
        break
    run(xvfb() + ytauto_cmd() + ["verify", "--job", job], timeout=1800)
    rc, show = run(ytauto_cmd() + ["show", job], timeout=120)
    m_url = re.search(r"^url:\s*(\S+)", show, re.M)
    m_status = re.search(r"^status:\s*(\S+)", show, re.M)
    url = m_url.group(1) if m_url else None
    if not url or url == "-" or not m_status or m_status.group(1) != "done":
        raise Stop(f"{ep}: the new job {job} is not uploaded (status {m_status.group(1) if m_status else '?'}, url {url}): {out[-300:]}")
    J.note(ep, "uploaded_new", **{"new.url": url, "new.video_id": video_id(url), "note": "the job was uploaded by sound_replace"})


def upload_meta_file(ep):
    return KIT / "episodes" / ep / "publish/metadata.upload.json"


def keep_upload_meta(J, ep):
    """upload_piece rewrites a Short's publish/metadata.upload.json with the NEW video's URL, and studio_read compares the live Short with that file: keep the original until the pair is done"""
    p = J.data["pieces"][ep]
    if "meta_backup" not in p:
        f = upload_meta_file(ep)
        p["meta_backup"] = {"exists": f.exists(), "text": f.read_text(encoding="utf-8") if f.exists() else None}
        J.save()


def restore_upload_meta(J, ep):
    """the original Short stays scheduled (the new upload failed or was rolled back): its upload metadata goes back as it was"""
    b = J.data["pieces"][ep].pop("meta_backup", None)
    if b is None:
        return
    f = upload_meta_file(ep)
    if b["exists"]:
        f.write_text(b["text"], encoding="utf-8")
    else:
        f.unlink(missing_ok=True)
    J.save()
    log(f"{ep}: publish/metadata.upload.json is back as it was (the original Short stays scheduled)")


def do_restore(J, ep, dry):
    """a restore round: the "new" upload is an earlier one that is Private: schedule it again, no upload"""
    p = J.data["pieces"][ep]
    new, slot = p["new"], p["old"]["slot_ist"]
    log(f"{ep}: restore: {new['video_id']} (job {new['job']}) is scheduled again at {slot} IST")
    if dry:
        return
    ok, j = studio_state(new["video_id"], slot)
    if ok:  # an earlier run scheduled it and stopped before its note
        restore_job(new["job"])
    else:
        for attempt in range(BUSY_TRIES):
            rc, out = run(reschedule_cmd() + [new["job"], slot, "--restore"], timeout=1500)
            if "try again in a minute" in out.lower() or ("the robot" in out.lower() and "running" in out.lower()):
                time.sleep(RETRY_SLEEP_S)
                continue
            break
        r = last_json(out)
        if rc != 0 or not r.get("ok"):
            raise Stop(f"{ep}: studio_reschedule --restore failed (exit {rc}): {out[-400:]}")
        ok, j = studio_state(new["video_id"], slot)
    if not ok:
        raise Stop(f"{ep}: Studio does not read back Scheduled at {slot} for the restored upload {new['video_id']}: {j}")
    J.note(ep, "scheduled_new", note=f"restored: Studio reads back {j.get('state')} {j.get('date')} {j.get('time')}")


def do_upload(J, ep, new_video_url, dry):
    p = J.data["pieces"][ep]
    if p["state"] in ("scheduled_new", "retired_old", "registries_updated", "done"):
        return
    if p.get("restore"):
        return do_restore(J, ep, dry)
    old = p["old"]
    slot = old["slot_ist"]
    recent = [t for t in J.data.get("uploads", []) if now() - parse_iso(t) < timedelta(hours=24)]
    if len(recent) >= MAX_PER_24H and not (p["new"].get("job")):
        raise Stop(f"{len(recent)} replacement uploads in the last 24 h (limit {MAX_PER_24H}): wait", 2)
    adopted = find_new_job(old["job"], old["title"]) if not p["new"].get("job") else None
    if adopted:
        log(f"{ep}: adopting job {adopted['id']} ({adopted['url']}) that already carries the title")
        J.note(ep, "uploaded_new", **{"new.job": adopted["id"], "new.url": adopted["url"], "new.video_id": video_id(adopted["url"]), "note": "adopted a job with the title"})
    if not p["new"].get("job"):
        cmd = upload_cmd() + [ep, "--at", slot, "--replace-of", old["job"]]
        if p["kind"] == "short":
            if not new_video_url:
                raise Stop(f"{ep}: the Short needs the NEW video's URL and the video is not scheduled yet")
            cmd += ["--video-url", new_video_url]
        log(f"{ep}: upload: {' '.join(cmd)}")
        if dry:
            return
        if p["kind"] == "short":
            keep_upload_meta(J, ep)
        rc, out = run(cmd, timeout=6000)
        s = last_json(out)
        if s.get("job"):
            J.data.setdefault("uploads", []).append(iso(now()))  # a replacement upload counts once a job exists (limit: 8 in any 24 h)
            J.note(ep, "uploaded_new", **{"new.job": s["job"], "new.url": s.get("url"), "new.video_id": video_id(s.get("url")), "note": f"upload_piece exit {rc}"})
        if rc == 7 or rc == 8:
            restore_upload_meta(J, ep)
            raise Stop(f"{ep}: upload_piece refused (exit {rc}): {out[-300:]}", 2)
        if not s.get("job"):
            restore_upload_meta(J, ep)
            raise Stop(f"{ep}: upload_piece gave no job (exit {rc}): {out[-400:]}")
    if dry:
        return
    p = J.data["pieces"][ep]
    if p["new"].get("job") and not p["new"].get("video_id"):
        finish_new_job(J, ep)  # the job exists but has no video yet (the robot was busy, a timeout): upload it now
        p = J.data["pieces"][ep]
    new_id = p["new"].get("video_id")
    if not new_id:
        raise Stop(f"{ep}: the new job {p['new'].get('job')} has no video id yet: {p['new']}")
    ok, j = studio_state(new_id, slot)
    if not ok:
        raise Stop(f"{ep}: Studio does not read back Scheduled at {slot} for the new upload {new_id}: {j}")
    J.note(ep, "scheduled_new", **{"note": f"Studio read-back: {j.get('state')} {j.get('date')} {j.get('time')}"})
    log(f"{ep}: new upload {p['new']['job']} {new_id} is Scheduled at {slot} IST")


# ------------------------------------------------------------------ step 3: retire the old ones
def retire(J, pair, dry):
    pr = J.data["pairs"][pair]
    pieces = [pr["video"], pr["short"]]
    for ep in pieces:
        if J.data["pieces"][ep]["state"] not in ("scheduled_new", "retired_old", "registries_updated", "done"):
            raise Stop(f"{ep}: not scheduled_new yet: nothing is retired before BOTH new uploads are verified")
    for ep in pieces:  # the new ones are read back once more right before the old ones go
        p = J.data["pieces"][ep]
        if p["state"] == "scheduled_new":
            ok, j = studio_state(p["new"]["video_id"], p["old"]["slot_ist"])
            if not ok:
                raise Stop(f"{ep}: the new upload {p['new']['video_id']} no longer reads back Scheduled: {j}")
    for ep in pieces:
        p = J.data["pieces"][ep]
        if p["state"] != "scheduled_new":
            continue
        old = p["old"]
        log(f"{ep}: retire old {old['video_id']} (job {old['job']})")
        if dry:
            continue
        rc, out = run(ytauto_cmd() + ["cancel", old["job"]], timeout=300)  # the verifier ignores cancelled jobs: it must not "repair" a Private video
        if rc:
            raise Stop(f"{ep}: ytauto cancel {old['job']} failed: {out[-200:]}")
        J.note(ep, **{"old.cancelled_utc": iso(now()), "note": "old job cancelled in the DB"})
        for attempt in range(BUSY_TRIES):
            rc, out = run(retire_cmd() + ["--journal", str(JOURNAL), "--", old["video_id"]], timeout=1500)
            if rc == 75:
                time.sleep(RETRY_SLEEP_S)
                continue
            break
        r = last_json(out)
        if rc == 4:
            restore_job(old["job"])
            raise Stop(f"{ep}: Studio asks for a sign-in / verification while retiring: {out[-200:]}", 4)
        if rc != 0 or not r.get("ok"):
            restore_job(old["job"])  # the old upload is still scheduled: the verifier must keep watching it
            owner_line(f"{pair}: DUPLICATE RISK: the new upload {p['new']['video_id']} and the old {old['video_id']} are both scheduled at {old['slot_ist']} IST and the old one could not be set to Private "
                       f"({out.strip()[-120:]}). Set one of them to Private in Studio before that time.")
            raise Stop(f"{ep}: studio_retire exit {rc}: {out[-400:]}")
        J.note(ep, "retired_old", **{"old.retired_utc": iso(now()), "note": f"Private, read back after a reload: {r.get('after')}"})
        log(f"{ep}: old upload {old['video_id']} is Private")


def rollback(J, pair, dry):
    pr = J.data["pairs"][pair]
    for ep in (pr["video"], pr["short"]):
        p = J.data["pieces"][ep]
        if p["state"] in ("retired_old", "registries_updated", "done"):
            raise Stop(f"{ep}: the old upload is already retired: a rollback would leave nothing scheduled; finish the pair instead")
    for ep in (pr["short"], pr["video"]):
        p = J.data["pieces"][ep]
        if not p["new"].get("job") or p["state"] in ("pending", "rolled_back"):
            continue
        J.note(ep, "rollback", note="rolling the new upload back")
        if not p["new"].get("video_id"):
            job = next((j for j in db_jobs() if j["id"] == p["new"]["job"]), {})
            if job.get("url"):  # the tick uploaded it since
                J.note(ep, **{"new.url": job["url"], "new.video_id": video_id(job["url"]), "note": "the job has a video now"})
            elif job.get("status") == "uploading":
                raise Stop(f"{ep}: job {p['new']['job']} is being uploaded right now: run the rollback again in a few minutes")
        new_id = p["new"].get("video_id")
        log(f"{ep}: rollback: new upload {new_id} goes Private" if new_id else f"{ep}: rollback: job {p['new']['job']} has no video: cancelled so that the tick does not upload it")
        if dry:
            continue
        if new_id:
            rc, out = run(retire_cmd() + ["--journal", str(JOURNAL), "--", new_id], timeout=1500)
            r = last_json(out)
            if rc != 0 or not r.get("ok"):
                raise Stop(f"{ep}: the rollback of {new_id} failed (exit {rc}): {out[-300:]}")
        rc, out = run(ytauto_cmd() + ["cancel", p["new"]["job"]], timeout=300)
        if rc and not new_id:
            raise Stop(f"{ep}: ytauto cancel {p['new']['job']} failed: {out[-200:]}")
        J.note(ep, "rolled_back", note="new upload is Private, its job is cancelled; the original stays scheduled" if new_id else "new job cancelled before any upload; the original stays scheduled")
        if p["kind"] == "short":
            restore_upload_meta(J, ep)
        owner_line(f"{pair}: the sound re-mix of {ep} was rolled back; " + (f"the new upload {new_id} is Private (delete it in Studio when you like)" if new_id else "its new job was cancelled before any upload")
                   + f"; the ORIGINAL stays scheduled at {p['old']['slot_ist']} IST.")


def half_done_line(J, pair):
    """after a stop: a new upload beside an original that is still scheduled would publish twice; say how to finish or undo it before the slot"""
    pr = J.data["pairs"][pair]
    ps = [J.data["pieces"][ep] for ep in (pr["video"], pr["short"])]
    gone = ("retired_old", "registries_updated", "done")  # the original is Private: no duplicate
    live = [p for p in ps if p["new"].get("job") and p["state"] not in gone + ("rolled_back",)]
    if not live:
        return
    undo = "" if any(p["state"] in gone for p in ps) else f", or drop the new uploads with `python3 ~/hermes-run/bin/sound_replace.py rollback {pair}`"
    owner_line(f"{pair}: DUPLICATE RISK: the sound re-mix stopped half-way: a new upload exists beside the original scheduled for {' and '.join(p['old']['slot_ist'] for p in live)} IST. "
               f"Before then, finish it with `python3 ~/hermes-run/bin/sound_replace.py run {pair}`{undo}.")


# ------------------------------------------------------------------ step 4: the registries
def update_readme(J, pair):
    pr = J.data["pairs"][pair]
    v, s = J.data["pieces"][pr["video"]], J.data["pieces"][pr["short"]]
    pairs = [(v["old"]["video_id"], v["new"]["video_id"]), (s["old"]["video_id"], s["new"]["video_id"])]
    lockp = HOME / ".kit.lock"
    with open(lockp, "a+") as lf:
        fcntl.flock(lf, fcntl.LOCK_EX)
        lines = README.read_text(encoding="utf-8").split("\n")
        h = next(i for i, l in enumerate(lines) if l.startswith("## Published"))
        sep = next(i for i in range(h, len(lines)) if lines[i].startswith("|---"))
        rows = [i for i in range(sep + 1, min(len(lines), sep + 400)) if f"Motion_as_kit/episodes/{pr['video']}/" in lines[i]]
        if len(rows) != 1:
            raise Stop(f"README: {len(rows)} Published rows name the episode {pr['video']} (need exactly one)")
        row = lines[rows[0]]
        if all(new in row for _, new in pairs):
            return False
        for old, new in pairs:
            if row.count(old) != 1:
                raise Stop(f"README: the id {old} appears {row.count(old)} times in the row of {pr['video']} (need exactly one)")
            row = row.replace(old, new)
        lines[rows[0]] = row
        fd, tmp = tempfile.mkstemp(dir=str(README.parent), prefix=".readme.")
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write("\n".join(lines))
        os.replace(tmp, README)
    return True


def registries(J, pair, dry):
    pr = J.data["pairs"][pair]
    v, s = J.data["pieces"][pr["video"]], J.data["pieces"][pr["short"]]
    for ep in (pr["video"], pr["short"]):
        if J.data["pieces"][ep]["state"] not in ("retired_old", "registries_updated"):
            raise Stop(f"{ep}: the old upload is not retired yet: registries move after that")
    if v["state"] == "registries_updated" and s["state"] == "registries_updated":
        return
    log(f"{pair}: registries: README row, topic registry, run STATUS")
    if dry:
        return
    changed = update_readme(J, pair)
    back = v.get("restore")
    if back and upload_meta_file(pr["short"]).exists():  # the Short's upload metadata links the video that is scheduled again
        f = upload_meta_file(pr["short"])
        f.write_text(f.read_text(encoding="utf-8").replace(v["old"]["video_id"], v["new"]["video_id"]), encoding="utf-8")
    run_id = pr.get("run")
    new_v, new_s = f"https://youtu.be/{v['new']['video_id']}", f"https://youtube.com/shorts/{s['new']['video_id']}"
    if run_id:
        env = {"DAILY_HOME": str(HOME)}
        rc, out = run([sys.executable, str(BIN / "topic_claim.py"), "publish", "--run", run_id, "--video-url", new_v, "--short-url", new_s,
                       "--video-at", v["old"]["slot_ist"], "--short-at", s["old"]["slot_ist"]], timeout=120, env=env)
        if rc:
            raise Stop(f"topic_claim publish failed: {out[-300:]}")
        what = "the earlier upload is scheduled again" if back else "sound re-mix: the pair was re-uploaded sparse"
        rc, out = run([sys.executable, str(BIN / "pair_status.py"), "--run", run_id, f"urls.video={new_v}", f"urls.short={new_s}", "--log",
                       f"{what}; video {new_v}, Short {new_s} (old ids {v['old']['video_id']}, {s['old']['video_id']} are Private)"], timeout=120, env=env)
        if rc:
            raise Stop(f"pair_status failed: {out[-300:]}")
    if changed and not os.environ.get("REPLACE_NO_COMMIT"):
        env = {"GITLOCK_TRAILERS": "Copilot-Session: bfc24b9e-f4dd-4be3-99dd-9134873e0d9d"}
        message = f"README: {pair} back on the earlier upload (ids)" if back else f"README: {pair} re-uploaded with the sparse sound (new ids)"
        rc, out = run([sys.executable, str(BIN / "gitlock"), "commit", "-m", message, "--", "README.md"], timeout=120, env=env, cwd=README.parent)
        log(f"{pair}: README commit exit {rc} {out.strip()[-120:]}")
    for ep in (pr["video"], pr["short"]):
        J.note(ep, "registries_updated", note="README row, topic registry and run STATUS moved to the new ids")
    if back and OWNER_FILE.exists():  # the restored uploads must no longer be listed for deletion
        kept = [l for l in OWNER_FILE.read_text(encoding="utf-8").splitlines()
                if not ("delete the PRIVATE duplicates" in l and (v["new"]["video_id"] in l or s["new"]["video_id"] in l))]
        OWNER_FILE.write_text("\n".join(kept) + "\n", encoding="utf-8")
    owner_line(f"{pair}: delete the PRIVATE duplicates in Studio when you like (never public, never needed): {v['old']['video_id']} (video) and {s['old']['video_id']} (Short).")


# ------------------------------------------------------------------ the pair
def preconditions(J, pair):
    pr = J.data["pairs"][pair]
    for ep in (pr["video"], pr["short"]):
        p = J.data["pieces"][ep]
        if p["state"] in ("scheduled_new", "retired_old", "registries_updated", "done", "uploaded_new"):
            continue
        lead = (slot_dt(p["old"]["slot_ist"]) - now()).total_seconds() / 3600
        if lead < MIN_LEAD_H:
            J.note(ep, "skipped", note=f"slot {p['old']['slot_ist']} is {lead:.1f} h away (less than {MIN_LEAD_H} h): the original stays")
            raise Stop(f"{ep}: the slot is {lead:.1f} h away: too late, the original stays scheduled", 2)


def check_old_readbacks(J, pair):
    pr = J.data["pairs"][pair]
    for ep in (pr["video"], pr["short"]):
        p = J.data["pieces"][ep]
        if p["state"] != "pending":
            continue
        ok, j = studio_state(p["old"]["video_id"], p["old"]["slot_ist"])
        if not ok:
            raise Stop(f"{ep}: the old upload {p['old']['video_id']} does not read back Scheduled at {p['old']['slot_ist']}: {j}", 2)


def run_pair(pair, dry):
    if pair not in PAIRS:
        print(f"sound_replace: unknown pair {pair}; pairs: {', '.join(PAIRS)}")
        return 3
    if switched_off():
        print("sound_replace: switched off (daily/NO-REPLACE)")
        return 2
    if not dry and (DAILY / "POLICY-HOLD").exists():
        print("sound_replace: POLICY HOLD (daily/POLICY-HOLD): no replacement re-uploads until the owner lifts it")
        return 2
    with Journal() as J:
        if not J.data["pieces"]:
            print("sound_replace: no journal (run init)")
            return 3
        if J.data.get("fails_in_a_row", 0) >= MAX_FAILS:
            print(f"sound_replace: {MAX_FAILS} failures in a row: fix the cause and run `sound_replace.py reset`")
            return 2
        pr = J.data["pairs"][pair]
        try:
            preconditions(J, pair)
            recent = [t for t in J.data.get("uploads", []) if now() - parse_iso(t) < timedelta(hours=24)]
            need = len([ep for ep in (pr["video"], pr["short"]) if J.data["pieces"][ep]["state"] == "pending" and not J.data["pieces"][ep]["new"].get("job")])
            if need and len(recent) + need > MAX_PER_24H:  # never start a pair that cannot finish: two copies of a piece stay scheduled until the pair is done
                raise Stop(f"{pair}: {len(recent)} replacement uploads in the last 24 h and this pair needs {need} more (limit {MAX_PER_24H}): wait", 2)
            for ep in (pr["video"], pr["short"]):
                if J.data["pieces"][ep]["state"] == "pending" and not J.data["pieces"][ep].get("restore"):
                    try:
                        facts = check_artifacts(ep)
                    except Stop as e:
                        raise Stop(str(e), 2)  # not ready is not a failure: the counter is for steps that went wrong
                    J.note(ep, "pending", artifacts=facts, note="artifacts verified")
            if not dry:
                check_old_readbacks(J, pair)
            do_upload(J, pr["video"], None, dry)
            vnew = J.data["pieces"][pr["video"]]["new"]
            new_video_url = vnew.get("url") or (f"https://youtu.be/{vnew['video_id']}" if vnew.get("video_id") else None)
            do_upload(J, pr["short"], new_video_url or ("https://youtu.be/DRYRUNID000" if dry else None), dry)
            if dry:  # nothing was uploaded, so nothing can be retired or moved: say what would follow
                log(f"{pair}: DRY RUN: after both uploads read back Scheduled it would cancel the old jobs, retire {J.data['pieces'][pr['video']]['old']['video_id']} and "
                    f"{J.data['pieces'][pr['short']]['old']['video_id']} (Private) and move the README row, the topic registry and the run STATUS; nothing was changed")
                return 0
            retire(J, pair, dry)
            registries(J, pair, dry)
            if not dry:
                for ep in (pr["video"], pr["short"]):
                    J.data["pieces"][ep].pop("meta_backup", None)  # the new Short's upload metadata is the live one now
                    J.note(ep, "done", note="the earlier upload is scheduled again" if J.data["pieces"][ep].get("restore") else "re-sounded and replaced")
                J.data["fails_in_a_row"] = 0
                J.save()
                write_remix(J)
            log(f"{pair}: {'DRY RUN, nothing was changed' if dry else 'done'}")
            return 0
        except Stop as e:
            if not dry:
                J.data["fails_in_a_row"] = J.data.get("fails_in_a_row", 0) + (1 if e.code == 1 else 0)
                J.save()
            log(f"{pair}: STOP: {e}")
            if e.code == 4 and not dry:
                (DAILY / "NO-REPLACE").write_text(f"{iso(now())} {e}\n", encoding="utf-8")
                owner_line(f"Studio asked for a sign-in or verification while re-sounding {pair}: only you can do that. The originals stay scheduled. Remove ~/hermes-run/daily/NO-REPLACE afterwards to let the re-mix go on.")
            if e.code != 2 and not dry:
                half_done_line(J, pair)
            return e.code


def cmd_check(a):
    with Journal() as J:
        pr = J.data["pairs"].get(a.pair)
        if not pr:
            print("unknown pair")
            return 3
        rc = 0
        for ep in (pr["video"], pr["short"]):
            try:
                print(f"{ep}: OK {check_artifacts(ep)}")
            except Stop as e:
                print(f"{ep}: NOT READY: {e}")
                rc = 1
        try:
            preconditions(J, a.pair)
            print("slots: ok")
        except Stop as e:
            print(f"slots: {e}")
            rc = 2
        return rc


def cmd_rollback(a):
    with Journal() as J:
        try:
            rollback(J, a.pair, False)
            return 0
        except Stop as e:
            log(f"{a.pair}: rollback STOP: {e}")
            return e.code


def cmd_reset(a):
    with Journal() as J:
        J.data["fails_in_a_row"] = 0
        J.save()
    print("failure counter reset")
    return 0


def cmd_report(a):
    with Journal() as J:
        if not J.data["pieces"]:
            print("sound_replace: no journal (run init)")
            return 3
        write_remix(J)
    print(f"wrote {REMIX}")
    return 0


def write_remix(J):
    """daily/SOUND-REMIX.md: one row per piece, rewritten from the journal and the reports"""
    rows = ["# SOUND-REMIX: the 10 scheduled pieces re-sounded (owner order Mon 21 Dec 22:23 IST: too many effects)", "",
            "Only the effects changed (voice, music, picture, timing, title, description, thumbnail, captions and the slot are the same). A second round (owner, Tue 22 Dec 22:10: the music must never distract) re-mixes "
            "the music of a pair again; its earlier row is in daily/replace.json \"archive\". Public pieces were NOT touched (YouTube cannot swap the audio of a published video; "
            "a re-upload would lose its views and its URL). The old uploads are Private, never deleted: delete them in Studio when you like (SOUND-OWNER-TODO.md).", "",
            "| pair | piece | hits/min before -> after | effects under the voice (median / p10) before -> after | old id -> new id | slot (IST) | state |", "|---|---|---|---|---|---|---|"]
    f = lambda x: "-" if x is None else (f"{x:.1f}" if isinstance(x, (int, float)) else str(x))
    music = []  # the pieces whose music was re-mixed: how far it now sits under the voice
    for ep, p in J.data["pieces"].items():
        rep = read_json(KIT / "episodes" / ep / "out" / "resound" / "report.json") or {}
        o, n = rep.get("old") or {}, rep.get("new") or {}
        if p.get("restore"):  # the earlier mix is scheduled again: the report's "new" is what was undone
            o, n = n, o
        vo, vn = o.get("voice_over_sfx") or {}, n.get("voice_over_sfx") or {}
        kind = p["kind"] + (f" (round {p['round']}: the earlier version again)" if p.get("restore") else f" (round {p['round']}: quieter music)" if p.get("round", 1) > 1 else "")
        rows.append(f"| {p['pair']} | {kind} | {f(o.get('hits_per_min'))} -> {f(n.get('hits_per_min'))} | {f(vo.get('median'))} / {f(vo.get('p10'))} -> {f(vn.get('median'))} / {f(vn.get('p10'))} | "
                    f"{p['old']['video_id']} -> {p['new'].get('video_id') or '-'} | {p['old']['slot_ist']} | {p['state']} |")
        if o.get("voice_over_music") and n.get("voice_over_music"):
            m = lambda d: f"{f(d.get('median'))} / {f(d.get('p10'))} / {f(d.get('pause'))}"
            music.append(f"| {p['pair']} | {p['kind']} | {m(o['voice_over_music'])} -> {m(n['voice_over_music'])} |")
    if music:
        rows += ["", "Music under the voice in dB (median / 10th percentile / in pauses; more is quieter), re-mixed pieces:", "", "| pair | piece | before -> after |", "|---|---|---|", *music]
    REMIX.write_text("\n".join(rows) + "\n", encoding="utf-8")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("init"); p.add_argument("--force", action="store_true")
    sub.add_parser("status")
    p = sub.add_parser("again"); p.add_argument("pair")
    p = sub.add_parser("restore"); p.add_argument("pair")
    for name in ("check", "run", "rollback"):
        p = sub.add_parser(name); p.add_argument("pair")
        if name == "run":
            p.add_argument("--dry-run", action="store_true")
    sub.add_parser("reset")
    sub.add_parser("report")
    a = ap.parse_args(argv)
    try:
        if a.cmd == "run":
            return run_pair(a.pair, a.dry_run)
        return {"init": cmd_init, "status": cmd_status, "again": cmd_again, "restore": cmd_restore, "check": cmd_check, "rollback": cmd_rollback, "reset": cmd_reset, "report": cmd_report}[a.cmd](a)
    except Stop as e:
        log(f"STOP: {e}")
        return e.code


if __name__ == "__main__":
    sys.exit(main())
