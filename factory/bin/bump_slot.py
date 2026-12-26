#!/usr/bin/env python3
"""bump_slot.py: a BREAKING pair may take the earliest pair slot it can make, even when a not-yet-public EVERGREEN pair holds it
(DAILY-ADDENDUM-trend-formats.md section 6). Stdlib only; the Studio work is done by studio_reschedule.py and studio_schedule.py.

  bump_slot.py plan  --run RUNID [--now "YYYY-MM-DD HH:MM"] [--min-lead-min 150]    JSON, no side effects
  bump_slot.py apply --run RUNID [--now ...] [--min-lead-min 150] [--expect "YYYY-MM-DD HH:MM"] [--dry-run]

plan   prints {"bump": true, "target": {the slot the breaking pair would take}, "without_bump": {the first free pair}, "gain_hours", "displaced": {...},
       "new_slot": {...}, "steps": [ordered moves]} or {"bump": false, "reason": ...}. "no bump" when: NO-BUMP or POLICY-HOLD exists, the run is not in the breaking lane, the earliest
       slot is free, no pair before the first free one may be bumped, or the gain is under 12 h.
       A pair may be bumped only when BOTH its jobs are uploaded and Scheduled (status done), its video slot is >= 3 h away, it is not public, and its lane is evergreen
       (a trend or breaking pair is never bumped; a pair that is in no claim counts as evergreen). At most ONE pair is displaced and it goes to the first FREE pair slot after
       the last taken one, so nobody else moves (no cascade).
apply  re-plans (the plan printed by apply is the plan it executes; --expect refuses when the target is not the one `plan` showed), then
         0. preflight: Studio must show both displaced jobs Scheduled at their current slots (nothing is touched when it does not);
         1. reserves the target for RUNID and the new slot for the displaced pair (next_pair_slots reservations, 4 h);
         2. moves later = Short first, then video (a Short never precedes its video); each move is studio_reschedule.py <job> "<slot>" (Studio AND the job record)
            followed by an independent studio_schedule.py <video-id> --expect "<slot>";
         3. on any failure it moves back whatever may have moved (video first, then Short), verifies that, drops the reservations and records it; the displaced pair is left exactly
            where it was and the breaking pair takes the first free slot with next_pair_slots.py --claim as usual (exit 1; exit 3 = the rollback itself failed: OWNER ACTION written).
       Afterwards the builder runs `next_pair_slots.py --claim RUNID` (it returns the reserved target) and uploads there.
       Every bump goes to supervisor.log (events bump_applied / bump_failed / bump_rollback_failed), the breaking run's LOG.md (with an "OWNER ACTION: FYI ..." line that the supervisor
       copies to OWNER-TODO.md) and the displaced run's STATUS.json slots, LOG.md and topic record.
Kill switch: the file ~/hermes-run/daily/NO-BUMP. Exit codes: 0 ok / nothing to do, 1 failed and rolled back, 2 usage or refusal, 3 rollback failed.
Environment (tests): DAILY_HOME, YTAUTO_DB (the jobs database), BUMP_RESCHEDULE_CMD / BUMP_VERIFY_CMD (command prefixes that replace the real Studio scripts; the arguments are
appended), BUMP_BUSY_RETRIES / BUMP_BUSY_SLEEP (the robot lock is busy: wait and retry), BUMP_CMD_TIMEOUT, BUMP_VERIFY_RETRIES.
"""
from __future__ import annotations

import argparse
import fcntl
import json
import os
import re
import shlex
import sqlite3
import subprocess
import sys
import time
from datetime import datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import next_pair_slots as nps  # noqa: E402
import topic_claim as tc  # noqa: E402

IST, UTC = nps.IST, nps.UTC
MIN_GAIN_H = 12.0
MIN_AWAY = timedelta(hours=3)
BIN = Path(__file__).resolve().parent
BUSY = re.compile(r"robot \(tick or verifier\) is running|AlreadyRunning", re.I)


def home() -> Path:
    return nps.home()


def daily() -> Path:
    return home() / "daily"


def utcnow() -> datetime:
    return datetime.now(UTC)


# ---------------------------------------------------------------------------------------------------------------- data

def video_id(url) -> str | None:
    m = re.search(r"(?:youtu\.be/|/shorts/|[?&]v=)([A-Za-z0-9_-]{11})", url or "")
    return m.group(1) if m else None


def read_json(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def load_jobs() -> list[dict]:
    db = nps.db_path()
    if not db.exists():
        raise RuntimeError(f"no job database at {db}")
    last = None
    for attempt in range(4):
        try:
            con = sqlite3.connect(f"file:{db}?mode=ro", uri=True, timeout=10)
            try:
                rows = con.execute("SELECT id, status, publish_at, video_url FROM jobs WHERE publish_at IS NOT NULL AND status NOT IN ('failed', 'cancelled')").fetchall()
            finally:
                con.close()
            jobs = []
            for jid, status, pa, url in rows:
                try:
                    at = datetime.fromisoformat(pa.replace("Z", "+00:00")).astimezone(UTC)
                except ValueError:
                    continue
                jobs.append({"id": jid, "status": status, "at": at, "url": url or "", "vid": video_id(url), "short": "/shorts/" in (url or "")})
            return jobs
        except sqlite3.Error as exc:
            last = exc
            time.sleep(0.5 * (attempt + 1))
    raise RuntimeError(f"cannot read {db}: {last}")


def registry() -> tuple[dict, dict]:
    """(youtube id -> {run, name, lane}, run id -> lane) from the claims of topics.jsonl and the urls in the runs' STATUS.json"""
    by_vid, lanes = {}, {}
    for t in tc.topics(tc.load_entries()):
        if t.get("kind") != "claim" or t.get("released"):
            continue
        run, lane = t.get("run"), tc.lane_of(t)
        lanes[run] = lane
        ids = {video_id((t.get("published") or {}).get(k)) for k in ("video_url", "short_url")}
        urls = (read_json(daily() / "runs" / str(run) / "STATUS.json").get("urls") or {})
        ids |= {video_id(urls.get(k)) for k in ("video", "short")}
        for i in ids - {None}:
            by_vid[i] = {"run": run, "name": t.get("name"), "lane": lane}
    return by_vid, lanes


def is_breaking(run: str, lanes: dict) -> bool:
    return lanes.get(run) == "breaking" or read_json(daily() / "runs" / run / "meta.json").get("lane") == "breaking"


def pair_dict(day, pair, v, s) -> dict:
    return {"day": day.isoformat() if hasattr(day, "isoformat") else str(day), "pair": pair, "video_at": nps.fmt_ist(v), "short_at": nps.fmt_ist(s)}


# ---------------------------------------------------------------------------------------------------------------- plan

def bumpable(v, s, now, jobs, reg) -> tuple[bool, str, dict]:
    """May the pair at these slots be displaced? -> (ok, why not / description, info)"""
    nv = [j for j in jobs if nps._near(j["at"], v)]
    ns = [j for j in jobs if nps._near(j["at"], s)]
    if len(nv) != 1 or len(ns) != 1:
        return False, f"unexpected pair shape ({len(nv)} job(s) at the video slot, {len(ns)} at the Short slot)", {}
    jv, js = nv[0], ns[0]
    if jv["short"] or not js["short"] or not jv["vid"] or not js["vid"]:
        return False, f"jobs {jv['id']} / {js['id']} are not a video plus a Short with uploaded URLs", {}
    for j in (jv, js):
        if j["status"] != "done":
            return False, f"job {j['id']} is {j['status']}, not uploaded and Scheduled", {}
    if v < now + MIN_AWAY:
        return False, f"its video slot is less than 3 h away (or public already)", {}
    owner = reg.get(jv["vid"]) or reg.get(js["vid"])
    lane = owner["lane"] if owner else "evergreen"
    if lane != "evergreen":
        return False, f"a {lane} pair ({owner['name']}) is never bumped", {}
    return True, "evergreen, not public, both jobs Scheduled", {"video_job": jv, "short_job": js, "owner": owner, "lane": lane}


def move_order(steps: list[dict], later: bool) -> list[dict]:
    """a Short never precedes its video at any moment: moving later = Short first, moving earlier = video first"""
    shorts = [s for s in steps if s["role"] == "short"]
    videos = [s for s in steps if s["role"] == "video"]
    return shorts + videos if later else videos + shorts


def no_bump(run, now, reason, first_free=None, skipped=None) -> dict:
    return {"ok": True, "bump": False, "run": run, "now": nps.fmt_ist(now), "reason": reason, "first_free": first_free, "skipped": skipped or []}


def make_plan(run: str, now: datetime, lead_min: int = 150) -> dict:
    lead = timedelta(minutes=lead_min)
    reg, lanes = registry()
    jobs = load_jobs()
    res = nps._load_res(now)
    jt = [(j["id"], j["at"]) for j in jobs]
    ff = nps.first_free(now, lead, jt, res, ignore_run=run)
    if (daily() / "NO-BUMP").exists():
        return no_bump(run, now, "kill switch: daily/NO-BUMP exists", ff)
    if (daily() / "POLICY-HOLD").exists():
        return no_bump(run, now, "daily/POLICY-HOLD: no extra Studio sessions, nothing scheduled is moved", ff)
    if not is_breaking(run, lanes):
        return no_bump(run, now, f"run {run} is not in the breaking lane: only a breaking pair may bump", ff)
    if ff is None:
        return no_bump(run, now, "no free pair within the horizon", None)
    ff_video = nps.parse_ist(ff["video_at"])
    skipped, target = [], None
    for day, p, v, s in nps.iter_pairs(now):
        if v < now + lead:
            continue
        if v >= ff_video:
            break
        holder = nps.holder(v, s, jt, res, ignore_run=run)
        if holder is None:
            break
        if holder.startswith("reservation"):
            skipped.append({"video_at": nps.fmt_ist(v), "holder": holder, "why": "held by a reservation, not by an uploaded pair"})
            continue
        ok, why, info = bumpable(v, s, now, jobs, reg)
        if ok:
            target = (day, p, v, s, info)
            break
        skipped.append({"video_at": nps.fmt_ist(v), "holder": holder, "why": why})
    if target is None:
        return no_bump(run, now, "no pair before the first free slot may be bumped", ff, skipped)
    day, p, v, s, info = target
    gain = (ff_video - v).total_seconds() / 3600
    if gain < MIN_GAIN_H:
        return no_bump(run, now, f"the gain is only {gain:.1f} h (< {MIN_GAIN_H:.0f} h): take the first free slot", ff, skipped)

    # the displaced pair goes to the first FREE pair slot after the last taken one: nobody else moves
    pairs = list(nps.iter_pairs(now, days=90))
    last = max((i for i, (_, _, pv, ps) in enumerate(pairs) if nps.holder(pv, ps, jt, res, ignore_run=run) is not None), default=-1)
    new = next(((d, q, nv, ns) for d, q, nv, ns in pairs[last + 1:] if nv >= v and nps.holder(nv, ns, jt, res, ignore_run=run) is None), None)
    if new is None:
        return no_bump(run, now, "no free pair after the last taken one to move the displaced pair to", ff, skipped)
    nd, nq, nv_, ns_ = new
    jv, js = info["video_job"], info["short_job"]
    raw = [{"role": "video", "job": jv["id"], "video_id": jv["vid"], "from": nps.fmt_ist(v), "to": nps.fmt_ist(nv_)},
           {"role": "short", "job": js["id"], "video_id": js["vid"], "from": nps.fmt_ist(s), "to": nps.fmt_ist(ns_)}]
    steps = [dict(st, n=i + 1) for i, st in enumerate(move_order(raw, later=nv_ > v))]
    owner = info["owner"] or {}
    return {"ok": True, "bump": True, "run": run, "now": nps.fmt_ist(now),
            "target": pair_dict(day, p, v, s), "without_bump": ff, "gain_hours": round(gain, 1),
            "displaced": {"run": owner.get("run"), "name": owner.get("name") or f"pair of job {jv['id']}", "lane": info["lane"], "lane_known": bool(owner),
                          "video_job": jv["id"], "short_job": js["id"]},
            "new_slot": pair_dict(nd, nq, nv_, ns_), "steps": steps, "skipped": skipped}


# ---------------------------------------------------------------------------------------------------------------- Studio

def last_json(text: str) -> dict:
    for line in reversed((text or "").strip().splitlines()):
        line = line.strip()
        if line.startswith("{"):
            try:
                return json.loads(line)
            except ValueError:
                continue
    return {}


class Studio:
    """the two Studio commands; the environment can replace them (tests)"""

    def __init__(self) -> None:
        yt = Path.home() / "hermes-run/Hermes/yt-automation"
        py = str(yt / ".venv/bin/python")
        self.cwd = yt if yt.is_dir() else None
        env_r, env_v = os.environ.get("BUMP_RESCHEDULE_CMD"), os.environ.get("BUMP_VERIFY_CMD")
        self.reschedule_cmd = shlex.split(env_r) if env_r else ["xvfb-run", "-a", py, str(BIN / "studio_reschedule.py")]
        self.verify_cmd = shlex.split(env_v) if env_v else ["xvfb-run", "-a", py, str(BIN / "studio_schedule.py")]
        self.retries = int(os.environ.get("BUMP_BUSY_RETRIES", "10"))
        self.sleep = float(os.environ.get("BUMP_BUSY_SLEEP", "60"))
        self.timeout = int(os.environ.get("BUMP_CMD_TIMEOUT", "900"))
        self.verify_retries = int(os.environ.get("BUMP_VERIFY_RETRIES", "2"))

    def _run(self, cmd: list[str]) -> tuple[bool, str]:
        for attempt in range(self.retries + 1):
            try:
                p = subprocess.run(cmd, capture_output=True, text=True, timeout=self.timeout, cwd=self.cwd)
            except subprocess.TimeoutExpired:
                return False, f"timeout after {self.timeout} s"
            except OSError as exc:
                return False, f"cannot run {cmd[0]}: {exc}"
            out = ((p.stdout or "") + (p.stderr or "")).strip()
            if BUSY.search(out) and attempt < self.retries:
                time.sleep(self.sleep)
                continue
            js = last_json(out)
            return p.returncode == 0 and js.get("ok") is True, (json.dumps(js) if js else out)[-400:]
        return False, "the robot stayed busy"

    def reschedule(self, job: str, slot: str) -> tuple[bool, str]:
        return self._run(self.reschedule_cmd + [job, slot])

    def verify(self, vid: str, slot: str) -> tuple[bool, str]:
        out = (False, "")
        for attempt in range(self.verify_retries):
            out = self._run(self.verify_cmd + [vid, "--expect", slot])
            if out[0]:
                break
            if attempt + 1 < self.verify_retries:
                time.sleep(min(self.sleep, 30))  # Studio can lag a few seconds behind a save
        return out


# ---------------------------------------------------------------------------------------------------------------- records

def log_event(kind: str, **kv) -> None:
    rec = {"ts": utcnow().isoformat(timespec="seconds"), "event": kind, **kv}
    try:
        daily().mkdir(parents=True, exist_ok=True)
        with open(daily() / "supervisor.log", "a") as f:
            f.write(json.dumps(rec, ensure_ascii=False) + "\n")
    except OSError:
        pass


def run_log(run: str | None, line: str) -> None:
    """one LOG.md line in the format of pair_status.py (the supervisor copies 'OWNER ACTION:' lines to OWNER-TODO.md)"""
    if not run or not (daily() / "runs" / run).is_dir():
        return
    stage = read_json(daily() / "runs" / run / "STATUS.json").get("stage", "-")
    try:
        with open(daily() / "runs" / run / "LOG.md", "a") as f:
            f.write(f"- {utcnow().isoformat(timespec='seconds')} ({stage}) {line}\n")
    except OSError:
        pass


def reserve(run_id: str, pair: dict, now: datetime) -> None:
    with nps.Locked():
        rs = [r for r in nps._load_res(now) if r.get("run") != run_id]
        rs.append(dict(pair, run=run_id, claimed_utc=now.astimezone(UTC).isoformat(), expires_utc=(now.astimezone(UTC) + nps.RESERVATION_TTL).isoformat()))
        nps._save_res(rs)


def unreserve(run_id: str, now: datetime) -> None:
    with nps.Locked():
        nps._save_res([r for r in nps._load_res(now) if r.get("run") != run_id])


class BumpLock:
    def __enter__(self):
        daily().mkdir(parents=True, exist_ok=True)
        self.f = open(daily() / ".bump.lock", "a+")
        try:
            fcntl.flock(self.f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            self.f.close()
            raise SystemExit("another bump_slot apply is running: wait for it")
        return self

    def __exit__(self, *a):
        fcntl.flock(self.f, fcntl.LOCK_UN)
        self.f.close()


# ---------------------------------------------------------------------------------------------------------------- apply

def describe(plan: dict) -> str:
    d, t, n = plan["displaced"], plan["target"], plan["new_slot"]
    return (f"{d['name']} (jobs {d['video_job']} video, {d['short_job']} Short) moved {t['video_at']} / {t['short_at']} -> {n['video_at']} / {n['short_at']} IST "
            f"so that the breaking pair of {plan['run']} can take {t['video_at']} / {t['short_at']} ({plan['gain_hours']} h earlier than {plan['without_bump']['video_at']})")


def restore(studio: Studio, attempted: list[dict]) -> list[str]:
    """put every job that may have moved back to its own slot (video first, then Short); returns the problems that remain"""
    problems = []
    for st in move_order(attempted, later=False):
        ok, _ = studio.verify(st["video_id"], st["from"])
        if ok:
            continue
        ok, out = studio.reschedule(st["job"], st["from"])
        if ok:
            ok, out = studio.verify(st["video_id"], st["from"])
        if not ok:
            problems.append(f"{st['role']} job {st['job']} is not back at {st['from']}: {out}")
    return problems


def apply(run: str, now: datetime, lead_min: int, expect: str | None, dry: bool) -> tuple[dict, int]:
    with BumpLock():
        plan = make_plan(run, now, lead_min)
        if not plan["bump"]:
            return plan, 0
        if expect and plan["target"]["video_at"] != expect:
            return dict(plan, ok=False, refused=f"the plan changed: the target is now {plan['target']['video_at']}, not {expect}"), 2
        if dry:
            return dict(plan, dry_run=True), 0
        studio = Studio()
        needs_login = Path.home() / "hermes-run/Hermes/yt-automation/NEEDS_LOGIN"
        if needs_login.exists() and "BUMP_RESCHEDULE_CMD" not in os.environ:
            return dict(plan, ok=False, bumped=False, error="NEEDS_LOGIN exists: Studio is signed out, nothing was touched"), 1
        steps, target, new = plan["steps"], plan["target"], plan["new_slot"]
        disp_id = f"bump:{plan['displaced']['video_job']}"
        # preflight: Studio must show both jobs Scheduled at their current slots; nothing has been touched yet
        for st in steps:
            ok, out = studio.verify(st["video_id"], st["from"])
            if not ok:
                log_event("bump_failed", run=run, stage="preflight", job=st["job"], detail=out)
                run_log(run, f"BUMP not done: preflight failed, Studio does not show {st['role']} job {st['job']} Scheduled at {st['from']} ({out}); nothing was touched, taking the first free slot")
                return dict(plan, ok=False, bumped=False, error=f"preflight failed for {st['job']}: {out}"), 1
        reserve(run, target, now)
        reserve(disp_id, new, now)
        attempted, failure = [], None
        for st in steps:
            attempted.append(st)
            ok, out = studio.reschedule(st["job"], st["to"])
            if not ok:
                failure = f"step {st['n']} ({st['role']} {st['job']} -> {st['to']}): reschedule failed: {out}"
                break
            ok, out = studio.verify(st["video_id"], st["to"])
            if not ok:
                failure = f"step {st['n']} ({st['role']} {st['job']} -> {st['to']}): Studio does not read back the new slot: {out}"
                break
        if failure is None:
            unreserve(disp_id, now)  # the job records hold the new slot now; the target stays reserved for the breaking run
            summary = describe(plan)
            log_event("bump_applied", run=run, target=target, new_slot=new, displaced=plan["displaced"], gain_hours=plan["gain_hours"], steps=steps)
            run_log(run, f"BUMP done: {summary}; the target stays reserved for this run: run `python3 bin/next_pair_slots.py --claim {run}` and upload there")
            run_log(run, f"OWNER ACTION: FYI slot bump by the breaking lane: {summary}. Studio read back every move. To undo: python3 bin/studio_reschedule.py <job> \"<slot>\" for both jobs, Short and video in the order the log shows.")
            displaced_run = plan["displaced"].get("run")
            if displaced_run and (daily() / "runs" / displaced_run).is_dir():
                subprocess.run([sys.executable, str(BIN / "pair_status.py"), "--run", displaced_run, f"slots.video_at={new['video_at']}", f"slots.short_at={new['short_at']}",
                                "--log", f"slot moved by bump_slot for breaking run {run}: {target['video_at']} / {target['short_at']} -> {new['video_at']} / {new['short_at']} IST"],
                               capture_output=True, text=True, env=os.environ)
                try:
                    pub = next(t for t in tc.topics(tc.load_entries()) if t.get("run") == displaced_run and t.get("published"))["published"]
                    with tc.Locked():
                        tc.append_entry({"op": "publish", "ts": utcnow().isoformat(), "run": displaced_run, "video_url": pub.get("video_url"), "short_url": pub.get("short_url"),
                                         "video_at": new["video_at"], "short_at": new["short_at"]})
                except (StopIteration, OSError):
                    pass
            return dict(plan, ok=True, bumped=True, executed=steps, next=f"python3 bin/next_pair_slots.py --claim {run}"), 0
        problems = restore(studio, attempted)
        unreserve(run, now)
        unreserve(disp_id, now)
        if problems:
            log_event("bump_rollback_failed", run=run, failure=failure, problems=problems, plan=plan)
            run_log(run, f"BUMP FAILED and the rollback FAILED: {failure}; {'; '.join(problems)}")
            run_log(run, "OWNER ACTION: URGENT, a slot bump failed half way and could not be undone: " + "; ".join(problems) + ". Fix by hand with bin/studio_reschedule.py, then read the pair back with bin/studio_schedule.py.")
            return dict(plan, ok=False, bumped=False, error=failure, rollback_problems=problems), 3
        log_event("bump_failed", run=run, stage="moves", failure=failure, rolled_back=True)
        run_log(run, f"BUMP failed and was rolled back (the displaced pair is where it was): {failure}; taking the first free slot")
        return dict(plan, ok=False, bumped=False, error=failure, rolled_back=True), 1


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="slot bump for breaking pairs")
    sub = ap.add_subparsers(dest="cmd", required=True)
    for name in ("plan", "apply"):
        p = sub.add_parser(name)
        p.add_argument("--run", required=True)
        p.add_argument("--now", help='IST "YYYY-MM-DD HH:MM" (default: the real now)')
        p.add_argument("--min-lead-min", type=int, default=150)
        if name == "apply":
            p.add_argument("--expect", help="refuse unless the target video slot is this one (the slot `plan` showed)")
            p.add_argument("--dry-run", action="store_true")
    a = ap.parse_args(argv)
    now = nps.now_from_args(a.now)
    try:
        if a.cmd == "plan":
            out, code = make_plan(a.run, now, a.min_lead_min), 0
        else:
            out, code = apply(a.run, now, a.min_lead_min, a.expect, a.dry_run)
    except RuntimeError as exc:
        print(json.dumps({"ok": False, "error": str(exc)}))
        return 2
    print(json.dumps(out, indent=1, ensure_ascii=False))
    return code


if __name__ == "__main__":
    sys.exit(main())
