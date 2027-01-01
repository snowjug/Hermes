#!/usr/bin/env python3
"""next_pair_slots.py: the daily factory's slot allocator (stdlib only).

The calendar (IST = Asia/Kolkata, the ytauto time zone):
  from FORMAT_FROM (owner 29 Dec, daily/NEW-FORMAT.md): a LONG-VIDEO DAY (Tue, Fri, 2 Jan itself, and Sun while daily/SUNDAY-LONG exists) has the long VIDEO at 20:00
  and the Short cut from it at 22:00 (pair "B"), plus one Short of its own at 18:30 (pair "S"); every other day has ONE Short of its own at 22:00 (pair "S").
  from PACE_FROM to FORMAT_FROM (lead, 26 Dec): every 3rd day a VIDEO DAY (pair "B"), every other day one Short (pair "S").
Nothing new is claimed before PACE_FROM. Claims made before PACE_SET (the moment of that change) follow the older calendar of two pairs a day
(pair A: VIDEO 14:00, SHORT 16:00; pair B: VIDEO 20:00, SHORT 22:00).
A slot unit is TAKEN when a ytauto job (status not failed/cancelled) has a publish_at within 59 minutes of its video slot or of its
Short slot, or when an unexpired reservation (4 h) holds it.  The earliest free unit whose first slot is >= now + min-lead wins.

  next_pair_slots.py [--short] [--now "YYYY-MM-DD HH:MM"] [--min-lead-min 150]   print the earliest free pair (--short: a Short of its own), no side effects
  next_pair_slots.py --claim RUNID [...]                                   same, and reserve it for RUNID (atomic, flock); asking again with the
                                                                           same RUNID returns the same reservation while it is still usable.
                                                                           A run whose meta.json has lane "short" gets a Short of its own.
  next_pair_slots.py --release RUNID                                       drop RUNID's reservation
  next_pair_slots.py --runway [--runway-days 3] [--long-days 5] [--now ...]
                                                                           {"taken_pairs_ahead": N, "taken_shorts_ahead": M, "open": [free units due
                                                                           within the runway days; long videos within --long-days, marked "long"], ...}
  next_pair_slots.py --table [DAYS]                                        a human readable table of the next DAYS days (default 6)

--now is in IST.  State: <home>/Hermes/yt-automation/state.db (read only) and <home>/daily/slot_reservations.json (flock <home>/daily/.slots.lock).
<home> is ~/hermes-run unless $DAILY_HOME is set (tests).  $YTAUTO_DB overrides the database path, $DAILY_PACE_SET / $DAILY_PACE_FROM / $DAILY_FORMAT_FROM the dates.
"""
import argparse, fcntl, json, os, sqlite3, sys, tempfile, time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")
UTC = timezone.utc
PAIRS = {"A": ("14:00", "16:00"), "B": ("20:00", "22:00")}
PACE_SET = "2026-12-26 20:30"
PACE_FROM = "2026-12-30"
VIDEO_EVERY = 3
FORMAT_FROM = "2027-01-02"  # daily/NEW-FORMAT.md: the first long video
LONG_WEEKDAYS = (1, 4)  # Tue, Fri (Mon = 0)
LONG_EXTRA_DAYS = ("2027-01-02",)
SHORT_ONLY_AT = "22:00"
LONG_DAY_SHORT_AT = "18:30"  # the second Short of a long-video day (growth engine, 1 Jan: India evening and US morning; was 16:00)
RUNWAY_DAYS = 3
LONG_RUNWAY_DAYS = 5  # a long video takes a day or two to build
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


def holder(video_at, short_at: datetime, jobs, reservations, ignore_run=None):
    """Who holds this unit? None when free, else a short description (job id or reservation run). video_at is None on a Short-only day."""
    ours = [t for t in (video_at, short_at) if t is not None]
    for jid, pa in jobs:
        if any(_near(pa, t) for t in ours):
            return f"job {jid}"
    for r in reservations:
        if ignore_run and r.get("run") == ignore_run:
            continue
        theirs = [parse_ist(r[k]) for k in ("video_at", "short_at") if r.get(k)]
        if any(_near(a, b) for a in theirs for b in ours):
            return f"reservation {r.get('run')}"
    return None


def pace_set() -> datetime:
    return parse_ist(os.environ.get("DAILY_PACE_SET") or PACE_SET)


def pace_from() -> date:
    return date.fromisoformat(os.environ.get("DAILY_PACE_FROM") or PACE_FROM)


def format_from() -> date:
    return date.fromisoformat(os.environ.get("DAILY_FORMAT_FROM") or FORMAT_FROM)


def long_day(day) -> bool:
    return (day.weekday() in LONG_WEEKDAYS or day.isoformat() in LONG_EXTRA_DAYS
            or (day.weekday() == 6 and (home() / "daily/SUNDAY-LONG").exists()))


def iter_units(now: datetime, days=HORIZON_DAYS):
    """Every slot unit from today on, in chronological order: (day, pair, video_at, short_at); a Short of its own is pair "S" with video_at None."""
    start = now.astimezone(IST).date()
    old = now < pace_set()
    first_new, first_long = pace_from(), format_from()
    for d in range(days):
        day = start + timedelta(days=d)
        if day >= first_long:
            if long_day(day):
                yield day, "S", None, slot_dt(day, LONG_DAY_SHORT_AT)
                yield (day, "B", *pair_slots(day, "B"))
            else:
                yield day, "S", None, slot_dt(day, SHORT_ONLY_AT)
        elif old:
            for p in sorted(PAIRS, key=lambda k: PAIRS[k][0]):
                yield (day, p, *pair_slots(day, p))
        elif day >= first_new:
            if (day - first_new).days % VIDEO_EVERY == 0:
                yield (day, "B", *pair_slots(day, "B"))
            else:
                yield day, "S", None, slot_dt(day, SHORT_ONLY_AT)


def iter_pairs(now: datetime, days=HORIZON_DAYS):
    """The units that carry a video."""
    return (u for u in iter_units(now, days) if u[2] is not None)


def unit_dict(day, p, v, s) -> dict:
    return {"day": day.isoformat(), "pair": p, "video_at": fmt_ist(v) if v else None, "short_at": fmt_ist(s)}


def first_free(now: datetime, min_lead: timedelta, jobs, reservations, ignore_run=None, short=False):
    """The earliest free pair (short=True: Short-only day) whose first slot is at least min_lead away."""
    for day, p, v, s in iter_units(now):
        if (v is None) != short or (v or s) < now + min_lead:
            continue
        if holder(v, s, jobs, reservations, ignore_run) is None:
            return unit_dict(day, p, v, s)
    return None


def runway(now: datetime, min_lead: timedelta, jobs, reservations, ahead=RUNWAY_DAYS, long_ahead=LONG_RUNWAY_DAYS):
    """Taken units ahead, and the free ones due within `ahead` days (long videos within `long_ahead`, marked "long"): what the supervisor builds next, in date order."""
    today = now.astimezone(IST).date()
    taken = {"pair": 0, "short": 0}
    open_units = []
    for day, p, v, s in iter_units(now, days=30):
        first = v or s
        if first <= now:
            continue
        kind = "short" if v is None else "pair"
        long = kind == "pair" and day >= format_from()
        if holder(v, s, jobs, reservations) is not None:
            taken[kind] += 1
        elif day <= today + timedelta(days=long_ahead if long else ahead) and first >= now + min_lead:
            open_units.append(dict(unit_dict(day, p, v, s), kind=kind, **({"long": True} if long else {})))
    return {"taken_pairs_ahead": taken["pair"], "taken_shorts_ahead": taken["short"], "open": open_units,
            "first_free": first_free(now, min_lead, jobs, reservations), "first_free_short": first_free(now, min_lead, jobs, reservations, short=True)}


def table(now: datetime, days: int, jobs, reservations):
    lines = []
    for day, p, v, s in iter_units(now, days=days):
        h = holder(v, s, jobs, reservations)
        past = "  (past)" if s < now else ""
        label = "long  " if day >= format_from() else f"pair {p}"
        what = f"{label}  video {v:%H:%M}  short {s:%H:%M}" if v else f"Short only          short {s:%H:%M}"
        lines.append(f"{s:%a %d %b} {what}  {'FREE' if h is None else h}{past}")
    return "\n".join(lines)


def now_from_args(text):
    return parse_ist(text) if text else datetime.now(UTC).astimezone(IST)


def run_is_short(run: str) -> bool:
    try:
        return json.loads((home() / "daily/runs" / run / "meta.json").read_text()).get("lane") == "short"
    except (OSError, ValueError):
        return False


def claim(run: str, now: datetime, min_lead: timedelta, short=None):
    short = run_is_short(run) if short is None else short
    with Locked():
        reservations = _load_res(now)
        jobs = job_times()
        for r in reservations:  # asking again with the same RUNID returns the same unit while it is still usable
            if r.get("run") == run and (not r.get("video_at")) == short and parse_ist(r.get("video_at") or r["short_at"]) >= now + min_lead:
                r["expires_utc"] = (now.astimezone(UTC) + RESERVATION_TTL).isoformat()
                _save_res(reservations)
                return {"day": r["day"], "pair": r["pair"], "video_at": r.get("video_at"), "short_at": r["short_at"], "run": run}
        reservations = [r for r in reservations if r.get("run") != run]  # drop an unusable old one
        found = first_free(now, min_lead, jobs, reservations, short=short)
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
    ap.add_argument("--short", action="store_true", default=None, help="a Short-only day (--claim: default from the run's meta.json)")
    ap.add_argument("--runway", action="store_true")
    ap.add_argument("--runway-days", type=int, default=RUNWAY_DAYS)
    ap.add_argument("--long-days", type=int, default=LONG_RUNWAY_DAYS)
    ap.add_argument("--table", nargs="?", const=6, type=int)
    a = ap.parse_args(argv)
    now = now_from_args(a.now)
    lead = timedelta(minutes=a.min_lead_min)
    if a.release:
        n = release(a.release, now)
        print(json.dumps({"released": n, "run": a.release}))
        return 0
    if a.claim:
        got = claim(a.claim, now, lead, short=a.short)
        print(json.dumps(got if got else {"error": "no free slot within the horizon"}, separators=(",", ":")))
        return 0 if got else 2
    jobs = job_times()
    reservations = _load_res(now)
    if a.table is not None:
        print(table(now, a.table, jobs, reservations))
        return 0
    if a.runway:
        print(json.dumps(runway(now, lead, jobs, reservations, a.runway_days, a.long_days), separators=(",", ":")))
        return 0
    got = first_free(now, lead, jobs, reservations, short=bool(a.short))
    print(json.dumps(got if got else {"error": "no free slot within the horizon"}, separators=(",", ":")))
    return 0 if got else 2


if __name__ == "__main__":
    sys.exit(main())
