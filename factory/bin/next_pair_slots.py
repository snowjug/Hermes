#!/usr/bin/env python3
"""next_pair_slots.py: the daily factory's slot allocator (stdlib only).

Every day has two PAIR slots (IST = Asia/Kolkata, the ytauto time zone):
    pair A: VIDEO 14:00, SHORT 16:00        pair B: VIDEO 20:00, SHORT 22:00
A pair is TAKEN when a ytauto job (status not failed/cancelled) has a publish_at within 59 minutes of its video slot or of its
Short slot, or when an unexpired reservation (4 h) holds it.  The earliest free pair whose video slot is >= now + min-lead wins.

  next_pair_slots.py [--now "YYYY-MM-DD HH:MM"] [--min-lead-min 150]       print the earliest free pair (one JSON line, no side effects)
  next_pair_slots.py --claim RUNID [...]                                   same, and reserve it for RUNID (atomic, flock); asking again with the
                                                                           same RUNID returns the same reservation while it is still usable
  next_pair_slots.py --release RUNID                                       drop RUNID's reservation
  next_pair_slots.py --runway [--now ...]                                  {"taken_pairs_ahead": N, "first_free": {...}}
  next_pair_slots.py --table [DAYS]                                        a human readable table of the next DAYS days (default 6)

--now is in IST.  State: <home>/Hermes/yt-automation/state.db (read only) and <home>/daily/slot_reservations.json (flock <home>/daily/.slots.lock).
<home> is ~/hermes-run unless $DAILY_HOME is set (tests).  $YTAUTO_DB overrides the database path.
"""
import argparse, fcntl, json, os, sqlite3, sys, tempfile, time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")
UTC = timezone.utc
PAIRS = {"A": ("14:00", "16:00"), "B": ("20:00", "22:00")}
RESERVATION_TTL = timedelta(hours=4)
NEAR = timedelta(minutes=59)
HORIZON_DAYS = 120
FMT = "%Y-%m-%d %H:%M"


def home() -> Path:
    return Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run"))


def db_path() -> Path:
    return Path(os.environ.get("YTAUTO_DB") or (home() / "Hermes/yt-automation/state.db"))


def res_path() -> Path:
    return home() / "daily/slot_reservations.json"


def lock_path() -> Path:
    return home() / "daily/.slots.lock"


def parse_ist(text: str) -> datetime:
    return datetime.strptime(text.strip(), FMT).replace(tzinfo=IST)


def fmt_ist(dt: datetime) -> str:
    return dt.astimezone(IST).strftime(FMT)


def slot_dt(day, hhmm: str) -> datetime:
    h, m = (int(x) for x in hhmm.split(":"))
    return datetime(day.year, day.month, day.day, h, m, tzinfo=IST)


def pair_slots(day, pair: str):
    v, s = PAIRS[pair]
    return slot_dt(day, v), slot_dt(day, s)


def job_times(db: Path | None = None):
    """[(job_id, publish_at as aware UTC datetime)] for every job that still holds a slot."""
    db = db or db_path()
    if not db.exists():
        return []
    last = None
    for attempt in range(4):
        try:
            con = sqlite3.connect(f"file:{db}?mode=ro", uri=True, timeout=10)
            try:
                rows = con.execute("SELECT id, publish_at FROM jobs WHERE publish_at IS NOT NULL AND status NOT IN ('failed', 'cancelled')").fetchall()
            finally:
                con.close()
            out = []
            for jid, pa in rows:
                try:
                    out.append((jid, datetime.fromisoformat(pa.replace("Z", "+00:00")).astimezone(UTC)))
                except ValueError:
                    continue
            return out
        except sqlite3.Error as exc:  # locked for a moment while ytauto writes
            last = exc
            time.sleep(0.5 * (attempt + 1))
    raise RuntimeError(f"cannot read {db}: {last}")


def _load_res(now: datetime):
    p = res_path()
    try:
        data = json.loads(p.read_text())
    except (OSError, ValueError):
        data = {"reservations": []}
    keep = []
    for r in data.get("reservations", []):
        try:
            if datetime.fromisoformat(r["expires_utc"]) > now.astimezone(UTC):
                keep.append(r)
        except (KeyError, ValueError):
            continue
    return keep


def _save_res(rs):
    p = res_path()
    p.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=str(p.parent), prefix=".slot_res.")
    with os.fdopen(fd, "w") as f:
        json.dump({"reservations": rs}, f, indent=1)
    os.replace(tmp, p)


class Locked:
    def __enter__(self):
        lock_path().parent.mkdir(parents=True, exist_ok=True)
        self.f = open(lock_path(), "a+")
        fcntl.flock(self.f, fcntl.LOCK_EX)
        return self

    def __exit__(self, *a):
        fcntl.flock(self.f, fcntl.LOCK_UN)
        self.f.close()


def _near(a: datetime, b: datetime) -> bool:
    return abs(a - b) <= NEAR


def holder(video_at: datetime, short_at: datetime, jobs, reservations, ignore_run=None):
    """Who holds this pair? None when free, else a short description (job id or reservation run)."""
    for jid, pa in jobs:
        if _near(pa, video_at) or _near(pa, short_at):
            return f"job {jid}"
    for r in reservations:
        if ignore_run and r.get("run") == ignore_run:
            continue
        rv, rs = parse_ist(r["video_at"]), parse_ist(r["short_at"])
        if _near(rv, video_at) or _near(rs, short_at) or _near(rv, short_at) or _near(rs, video_at):
            return f"reservation {r.get('run')}"
    return None


def iter_pairs(now: datetime, days=HORIZON_DAYS):
    """Every pair from today on, in chronological order: (day, pair, video_at, short_at)."""
    start = now.astimezone(IST).date()
    for d in range(days):
        day = start + timedelta(days=d)
        for p in sorted(PAIRS, key=lambda k: PAIRS[k][0]):
            v, s = pair_slots(day, p)
            yield day, p, v, s


def first_free(now: datetime, min_lead: timedelta, jobs, reservations, ignore_run=None):
    for day, p, v, s in iter_pairs(now):
        if v < now + min_lead:
            continue
        if holder(v, s, jobs, reservations, ignore_run) is None:
            return {"day": day.isoformat(), "pair": p, "video_at": fmt_ist(v), "short_at": fmt_ist(s)}
    return None


def runway(now: datetime, min_lead: timedelta, jobs, reservations):
    taken = 0
    for day, p, v, s in iter_pairs(now, days=30):
        if v <= now:
            continue
        if holder(v, s, jobs, reservations) is not None:
            taken += 1
    return {"taken_pairs_ahead": taken, "first_free": first_free(now, min_lead, jobs, reservations)}


def table(now: datetime, days: int, jobs, reservations):
    lines = []
    for day, p, v, s in iter_pairs(now, days=days):
        h = holder(v, s, jobs, reservations)
        past = "  (past)" if s < now else ""
        lines.append(f"{v:%a %d %b} pair {p}  video {v:%H:%M}  short {s:%H:%M}  {'FREE' if h is None else h}{past}")
    return "\n".join(lines)


def now_from_args(text):
    return parse_ist(text) if text else datetime.now(UTC).astimezone(IST)


def claim(run: str, now: datetime, min_lead: timedelta):
    with Locked():
        reservations = _load_res(now)
        jobs = job_times()
        for r in reservations:  # asking again with the same RUNID returns the same pair while it is still usable
            if r.get("run") == run and parse_ist(r["video_at"]) >= now + min_lead:
                r["expires_utc"] = (now.astimezone(UTC) + RESERVATION_TTL).isoformat()
                _save_res(reservations)
                return {"day": r["day"], "pair": r["pair"], "video_at": r["video_at"], "short_at": r["short_at"], "run": run}
        reservations = [r for r in reservations if r.get("run") != run]  # drop an unusable old one
        found = first_free(now, min_lead, jobs, reservations)
        if found is None:
            return None
        rec = dict(found, run=run, claimed_utc=now.astimezone(UTC).isoformat(), expires_utc=(now.astimezone(UTC) + RESERVATION_TTL).isoformat())
        reservations.append(rec)
        _save_res(reservations)
        return {**found, "run": run}


def release(run: str, now: datetime):
    with Locked():
        rs = _load_res(now)
        keep = [r for r in rs if r.get("run") != run]
        _save_res(keep)
        return len(rs) - len(keep)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--now", help='IST, "YYYY-MM-DD HH:MM" (default: the real now)')
    ap.add_argument("--min-lead-min", type=int, default=150)
    ap.add_argument("--claim", metavar="RUNID")
    ap.add_argument("--release", metavar="RUNID")
    ap.add_argument("--runway", action="store_true")
    ap.add_argument("--table", nargs="?", const=6, type=int)
    a = ap.parse_args(argv)
    now = now_from_args(a.now)
    lead = timedelta(minutes=a.min_lead_min)
    if a.release:
        n = release(a.release, now)
        print(json.dumps({"released": n, "run": a.release}))
        return 0
    if a.claim:
        got = claim(a.claim, now, lead)
        print(json.dumps(got if got else {"error": "no free pair within the horizon"}, separators=(",", ":")))
        return 0 if got else 2
    jobs = job_times()
    reservations = _load_res(now)
    if a.table is not None:
        print(table(now, a.table, jobs, reservations))
        return 0
    if a.runway:
        print(json.dumps(runway(now, lead, jobs, reservations), separators=(",", ":")))
        return 0
    got = first_free(now, lead, jobs, reservations)
    print(json.dumps(got if got else {"error": "no free pair within the horizon"}, separators=(",", ":")))
    return 0 if got else 2


if __name__ == "__main__":
    sys.exit(main())
