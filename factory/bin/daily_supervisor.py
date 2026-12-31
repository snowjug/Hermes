#!/usr/bin/env python3
"""daily_supervisor.py: the deterministic supervisor of the Tool Man daily factory (python3 stdlib only, no LLM).

Run from cron  */10 * * * *  and  @reboot (after sleep 90), under  flock -n ~/hermes-run/daily/.supervisor.lock.  Each run does, in this order, and never raises:
  a. PAUSE file  -> launch nothing new, still monitor.   STOP file -> also stop the builders (kills only its own pair-* windows of tmux session `hermes`).
  b. services: tmux session `hermes`; the render-queue daemon (window `rq`); the live dashboard window `factory` (bin/factory_view.sh); the ytauto tick + verify cron lines (re-added if missing, nothing else is ever removed).
  c. guards: MemAvailable, disk free, load; yt-automation/NEEDS_LOGIN -> ALERT.md and no new builder.
  d. builders = tmux windows pair-<RUNID> with run folders daily/runs/<RUNID>/ {meta.json, STATUS.json, LOG.md, DONE | FAILED + REASON.txt}: a builder whose copilot process is
     gone without DONE/FAILED is restarted (attempt+1, max 3; the count starts again if the dead session had been alive for 2 h or more); stuck (alive, 3 h without a write and no render queued) -> nudge, 60 min later restart; time-box 30 h for a pair, 48 h for a long video (lane "long"), 20 h for a Short-only run -> FAILED (+10 h once the run reached stage render or has a render queued);
     breaking lane: 30 h, 40 h in a late stage or with a render queued, +2 h while uploading, hard cap 42 h (box_limit_h); box guard: a normal run with less than 8 h of box left gets rq priority 29 on its queued/running render jobs (ahead of the breaking lane, logged box_guard).
  e. DONE/FAILED: close the window; 2 FAILED runs in 24 h -> no more launches + ALERT.md.
  f. launch: for each open slot (bin/next_pair_slots.py --runway: Shorts due within RUNWAY_DAYS(3) days, long videos within 5) that no running builder will fill (a video day needs a pair:
     lane "long" from 2 Jan, daily/NEW-FORMAT.md; any other day a Short of its own = a run with lane "short"), at most one long-video and one Short builder at a time and fewer than
     MAX_PARALLEL(2) builders of any lane, guards ok, no PAUSE/ALERT block  ->  new run r<YYYYMMDD>-<HHMM>-<n>.
  g. housekeeping of old episodes and ytauto work copies (disk-pressure tiers: free < 25 GB = A: transcripts of finished runs after 6 h, scratch* of DONE runs, pieces public for 6 h; < 15 GB = B: also pieces
     that are verified Scheduled, /tmp junk older than 6 h, daily/cache older than 1 day; < 12 GB = C: ALERT.md with the top 10 space users; logged as disk_pressure).
  h. analytics: once a day from 14:30 IST, when no run is uploading and the robot is signed in, bin/stats_digest.py reads the Studio Reach numbers of the pieces that are 24-48 h public and
     rewrites daily/ANALYTICS.md (the topic stage reads it); state in daily/analytics-state.json, up to 8 tries a day 20 min apart, kill switch daily/NO-ANALYTICS.
  i. learning loop (daily/DAILY-ADDENDUM-learning.md section 3): from 15:00 IST, when readings exist that no review has covered, bin/retro.py writes the retros (daily/retros/), the supervisor writes daily/REVIEW-DUE and
     types ONE line (at most one a day) into tmux window `agent` of session `hermes`, the main agent's, never a builder's; deleting REVIEW-DUE marks those readings as reviewed. Every Monday from 09:00 IST
     (or the next pass after it) daily/WEEKLY.md is written by `retro.py weekly`. State in daily/review-state.json; kill switch daily/NO-REVIEW. Not part of the 10-minute critical path: both phases are guarded.
  j. vidIQ (RUNBOOK section 3 step 3b): every Monday from 06:30 IST, or at the first pass after it, ONE weekly trend-radar call (5 credits) through bin/vidiq_digest.py and the budget-guarded bin/vidiq.py;
     silent without a key or credits; state in daily/vidiq-state.json; kill switch daily/NO-VIDIQ. The builders make the other lookups themselves (topic, title scores, forecast).
  k. Studio chores (daily/DAILY-ADDENDUM-learning.md section 6a): every pass, ONE public piece of a DONE run gets its prepared pinned comment posted and pinned and, for a Short, its Related video set,
     through bin/studio_chores.py (--due says which piece; the first piece of each kind a --dry-run); never while a run is uploading; a timeout kills the whole browser process group; events
     chores_dry_ok / chores_done / chores_failed; the tool keeps the attempts (3 per piece, then OWNER-TODO.md and a MISTAKES row); kill switch daily/NO-CHORES.
  l. heartbeat.json + STATUS.md + supervisor.log (one JSON line per decision).
Flags: --dry-run (print the decisions, change nothing)  --once (the default; one pass)  --force-launch N (launch N builders now, guards and PAUSE still apply)  --no-housekeeping
Tests/sandbox: DAILY_HOME, DAILY_TMUX ("tmux -L name"), DAILY_TMUX_SESSION, DAILY_START_CMD ("... {runid} ..."), DAILY_RUNWAY_DAYS, DAILY_MAX_PARALLEL, DAILY_TIMEBOX_H, DAILY_STUCK_H,
DAILY_NUDGE_GRACE_MIN, DAILY_MIN_MEM_GB, DAILY_MIN_DISK_GB, DAILY_NO_CRON=1, DAILY_NO_RQ=1, DAILY_COPILOT_STATE, DAILY_TMP, DAILY_SESSION_KEEP_DAYS, DAILY_USER_HOME,
DAILY_DISK_TIER_A_GB / _B_GB / _C_GB, DAILY_PRESSURE_KEEP_H, DAILY_LONG_TIMEBOX_H, DAILY_RENDER_QUEUE_MIN_DISK_GB, DAILY_NO_ANALYTICS=1, DAILY_ANALYTICS_AT ("HH:MM" IST), DAILY_ANALYTICS_RETRY_MIN,
DAILY_ANALYTICS_MAX_TRIES, DAILY_ANALYTICS_TIMEOUT_S, DAILY_NO_REVIEW=1, DAILY_REVIEW_AT ("HH:MM" IST), DAILY_REVIEW_WINDOW, DAILY_NO_VIDIQ=1, DAILY_VIDIQ_AT, DAILY_NO_CHORES=1, DAILY_CHORES_CMD,
DAILY_CHORES_TIMEOUT_S, DAILY_FAKE_NOW (an ISO time that replaces the clock: tests only).
"""
import argparse, fcntl, filecmp, json, os, re, shlex, shutil, signal, subprocess, sys, time, traceback
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

UTC = timezone.utc
IST = ZoneInfo("Asia/Kolkata")
HOME = Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run"))
BIN = Path(__file__).resolve().parent
DAILY = HOME / "daily"
RUNS = DAILY / "runs"
KIT = HOME / "Hermes/Motion_as_kit"
YT = HOME / "Hermes/yt-automation"
QUEUE_JOBS = HOME / "queue/jobs"
COPILOT_STATE = Path(os.environ.get("DAILY_COPILOT_STATE") or (Path.home() / ".copilot/session-state"))
USER_HOME = Path(os.environ.get("DAILY_USER_HOME") or Path.home())  # only the top-10 space measurement of disk-pressure tier C looks around here (tests point it into the sandbox)
TMP = Path(os.environ.get("DAILY_TMP", "/tmp"))
SESSION_KEEP_DAYS = float(os.environ.get("DAILY_SESSION_KEEP_DAYS", 2))
BUILDER_PROMPT = re.compile(rb"You are pair builder (r\d{8}-\d{4}-\d+) for the Tool Man")
RUNWAY_DAYS = int(os.environ.get("DAILY_RUNWAY_DAYS", 3))  # slots this many days ahead are built (lead: keep only a 3-day buffer)
MAX_PARALLEL = int(os.environ.get("DAILY_MAX_PARALLEL", 2))  # NEW FORMAT: one long-video builder and one Short builder (launch_plan keeps one of each)
MIN_MEM_GB = float(os.environ.get("DAILY_MIN_MEM_GB", 4))  # 4 vCPU / 16 GB since 27 Dec; the heavy voice step waits for its own memory (voice_chain.sh)
MIN_DISK_GB = float(os.environ.get("DAILY_MIN_DISK_GB", 10))
STUCK_H = float(os.environ.get("DAILY_STUCK_H", 3))
NUDGE_GRACE_MIN = float(os.environ.get("DAILY_NUDGE_GRACE_MIN", 60))
TIMEBOX_H = float(os.environ.get("DAILY_TIMEBOX_H", 30))  # a pair; on 4 vCPU a video renders in 3-6 h (27 Dec)
LONG_TIMEBOX_H = float(os.environ.get("DAILY_LONG_TIMEBOX_H", 48))  # an 8.5-11 min video: ~5 h of voice alone, in turns with other agents under ~/.voice.lock
SHORT_TIMEBOX_H = float(os.environ.get("DAILY_SHORT_TIMEBOX_H", 20))  # a Short-only run
MAX_ATTEMPTS = 3
LATE_EXTRA_H = float(os.environ.get("DAILY_LATE_EXTRA_H", 10))  # a run that already reached the render stage may exceed the time-box by this much (cap 40 h, Short-only 30 h): failing it would throw its work away, and mid-upload would leave half-uploaded pieces
LATE_STAGES = {"render", "mux_gate", "critics2", "fixes", "metadata", "freshness", "upload", "verify", "commit", "done"}
LAUNCH_GRACE_S = int(os.environ.get("DAILY_LAUNCH_GRACE_S", 150))
HEALTHY_RUN_H = float(os.environ.get("DAILY_HEALTHY_RUN_H", 2))  # a builder that ran this long before it vanished (reboot, crash, OOM) is not in a crash loop: its attempt counter starts again
DEAD_CONFIRM_S = int(os.environ.get("DAILY_DEAD_CONFIRM_S", 300))  # a builder must be missing on two passes this far apart before it is restarted
FAILED_LIMIT = 2
TMUX = shlex.split(os.environ.get("DAILY_TMUX", "tmux"))
SESSION = os.environ.get("DAILY_TMUX_SESSION", "hermes")
START_CMD = os.environ.get("DAILY_START_CMD", f"bash {HOME}/bin/start-pair.sh {{runid}}")
PY = "/usr/bin/python3" if Path("/usr/bin/python3").exists() else sys.executable
ENV = {**os.environ, "PATH": f"{Path.home()}/.local/bin:/usr/local/bin:/usr/bin:/bin"}
BREAKING_TIMEBOX_H = float(os.environ.get("DAILY_BREAKING_TIMEBOX_H", 30))  # lane breaking: uploaded AND verified within this many hours of the launch (a 14 h box cannot be met on 4 vCPU)
BREAKING_UPLOAD_GRACE_H = float(os.environ.get("DAILY_BREAKING_UPLOAD_GRACE_H", 2))  # a breaking run already uploading is not cut off in the middle
BREAKING_LATE_EXTRA_H = float(os.environ.get("DAILY_BREAKING_LATE_EXTRA_H", 10))  # a breaking run in a late stage (render ... verify) or with a render in the queue may pass its box by this much: failing it would throw a night of rendering away
BREAKING_HARD_CAP_H = float(os.environ.get("DAILY_BREAKING_HARD_CAP_H", 42))  # nothing extends a breaking run beyond this many hours from its launch
BOX_GUARD_H = float(os.environ.get("DAILY_BOX_GUARD_H", 8))  # a normal run with less than this many hours of time-box left and renders in the queue jumps ahead of the breaking lane
BOX_GUARD_PRIO = int(os.environ.get("DAILY_BOX_GUARD_PRIO", 29))  # rq priority of such a run's jobs (breaking jobs are 30-39, normal ones 40 and up)
DISK_TIER_A_GB = float(os.environ.get("DAILY_DISK_TIER_A_GB", 25))  # free disk below this: tier A of the disk-pressure cleanup (housekeeping)
DISK_TIER_B_GB = float(os.environ.get("DAILY_DISK_TIER_B_GB", 15))  # ... tier B (still below this after tier A)
DISK_TIER_C_GB = float(os.environ.get("DAILY_DISK_TIER_C_GB", 12))  # ... tier C: ALERT.md with the top 10 space users
PRESSURE_KEEP_H = float(os.environ.get("DAILY_PRESSURE_KEEP_H", 6))  # under pressure: transcripts of finished runs, public pieces and /tmp junk older than this go (normally 2 days / 36 h / 2 days)
RENDER_QUEUE_MIN_DISK_GB = float(os.environ.get("DAILY_RENDER_QUEUE_MIN_DISK_GB", 12))  # new builders need at least this much free disk while the render queue has work
BREAKING_MIN_MEM_GB = float(os.environ.get("DAILY_BREAKING_MIN_MEM_GB", 4))
BREAKING_MAX_ATTEMPTS = int(os.environ.get("DAILY_BREAKING_MAX_ATTEMPTS", 2))  # runs per priority entry; then the entry is SKIPPED
LOW_MEM_GB = float(os.environ.get("DAILY_LOW_MEM_GB", 3))  # below this the supervisor closes idle helper windows (never the owner's agents)
LOW_MEM_IDLE_MIN = float(os.environ.get("DAILY_LOW_MEM_IDLE_MIN", 10))  # ... that have been idle this long
TREND_EVERY_H = float(os.environ.get("DAILY_TREND_EVERY_H", 3))  # bin/trend_scan.py runs this often (the first time right away)
TREND_TIMEOUT_S = int(os.environ.get("DAILY_TREND_TIMEOUT_S", 90))
TREND_MAX_AGE_H = float(os.environ.get("DAILY_TREND_MAX_AGE_H", 6))  # an auto-priority is only derived from a scan at most this old
ANALYTICS_AT = os.environ.get("DAILY_ANALYTICS_AT", "14:30")  # IST: from this time of day the analytics digest (bin/stats_digest.py) is refreshed once a day
ANALYTICS_RETRY_MIN = float(os.environ.get("DAILY_ANALYTICS_RETRY_MIN", 20))  # a try that did not finish the job (robot busy, error) is repeated after this many minutes
ANALYTICS_MAX_TRIES = int(os.environ.get("DAILY_ANALYTICS_MAX_TRIES", 8))  # per day
ANALYTICS_TIMEOUT_S = int(os.environ.get("DAILY_ANALYTICS_TIMEOUT_S", 780))  # the digest has its own, shorter budget (720 s): this is only the backstop
REVIEW_AT = os.environ.get("DAILY_REVIEW_AT", "15:00")  # IST: from this time of day the learning loop looks for readings that no review has covered (daily/DAILY-ADDENDUM-learning.md section 3)
REVIEW_WINDOW = os.environ.get("DAILY_REVIEW_WINDOW", "agent")  # the tmux window of the MAIN agent: the one review line goes there and nowhere else, never into a builder's window
REVIEW_LINE = "REVIEW DUE: read daily/ANALYTICS.md, daily/retros/, daily/MISTAKES.md and daily/vidiq/LATEST.md, update daily/PLAYBOOK.md, then delete daily/REVIEW-DUE; no reply needed."
VIDIQ_AT = os.environ.get("DAILY_VIDIQ_AT", "06:30")  # IST, Mondays: the weekly vidIQ trend radar (P2 of the spend plan in bin/vidiq_digest.py); the other lookups are made by the builders
VIDIQ_MAX_TRIES = int(os.environ.get("DAILY_VIDIQ_MAX_TRIES", 3))  # per week, for tries that failed (a missing key or an empty budget does not count)
VIDIQ_TIMEOUT_S = int(os.environ.get("DAILY_VIDIQ_TIMEOUT_S", 240))
CHORES_TIMEOUT_S = int(os.environ.get("DAILY_CHORES_TIMEOUT_S", 900))  # one piece = one browser session (bin/studio_chores.py has its own, shorter limits): this is only the backstop that kills the whole group
UPLOAD_STAGES = {"upload", "verify", "commit", "done"}
sys.path.insert(0, str(BIN))
try:
    import priority as PRIO  # PRIORITY-TOPICS.md: parse + edit under flock <home>/daily/.priority.lock
except ImportError:  # the supervisor must run without it (tests, partial installs)
    PRIO = None
try:
    import mistakes as MIST  # the MISTAKES register (daily/MISTAKES.md): its OPEN rows are shown in STATUS.md
except ImportError:
    MIST = None
try:
    import retro as RETRO  # the retros, the hit rate and the weekly report (daily/retros/, daily/WEEKLY.md)
except ImportError:
    RETRO = None

CRON_TICK = "*/10 * * * * cd $HOME/hermes-run/Hermes/yt-automation && PATH=$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin /usr/bin/xvfb-run -a .venv/bin/ytauto tick >> logs/cron.log 2>&1"
CRON_VERIFY = "7,32 * * * * cd $HOME/hermes-run/Hermes/yt-automation && PATH=$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin /usr/bin/xvfb-run -a .venv/bin/ytauto verify >> logs/cron.log 2>&1"
CRON_SUP = "*/10 * * * * /usr/bin/flock -n $HOME/hermes-run/daily/.supervisor.lock /usr/bin/python3 $HOME/hermes-run/bin/daily_supervisor.py --once >> $HOME/hermes-run/daily/supervisor.cron.log 2>&1"
CRON_BOOT = "@reboot sleep 90; /usr/bin/flock -n $HOME/hermes-run/daily/.supervisor.lock /usr/bin/python3 $HOME/hermes-run/bin/daily_supervisor.py --once >> $HOME/hermes-run/daily/supervisor.cron.log 2>&1"

DRY = False
EVENTS = []   # decisions of this pass
ERRORS = []


# ---- small helpers ----------------------------------------------------------------------------------------------------------------
def now_utc() -> datetime:
    fake = os.environ.get("DAILY_FAKE_NOW")  # tests only: an ISO time that replaces the clock (the cron environment never sets it)
    if fake:
        try:
            return datetime.fromisoformat(fake.replace("Z", "+00:00")).astimezone(UTC)
        except ValueError:
            pass
    return datetime.now(UTC)


def iso(dt: datetime) -> str:
    return dt.astimezone(UTC).isoformat(timespec="seconds")


def parse_iso(s):
    try:
        return datetime.fromisoformat(str(s).replace("Z", "+00:00")).astimezone(UTC)
    except (TypeError, ValueError):
        return None


def ist(dt: datetime, fmt="%a %d %b %H:%M") -> str:
    return dt.astimezone(IST).strftime(fmt)


def read_json(p: Path, default=None):
    try:
        return json.loads(Path(p).read_text())
    except (OSError, ValueError):
        return default


def write_json(p: Path, obj):
    p = Path(p)
    tmp = p.with_name(p.name + ".tmp")
    tmp.write_text(json.dumps(obj, indent=1, ensure_ascii=False))
    os.replace(tmp, p)


def sh(cmd, timeout=60, cwd=None):
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, cwd=cwd, env=ENV)
        return p.returncode, (p.stdout or "") + (p.stderr or "")
    except subprocess.TimeoutExpired:
        return 124, "timeout"
    except OSError as exc:
        return 127, str(exc)


def sh_group(cmd, timeout=60):
    """like sh(), for a browser session: the command runs in its own process group and a timeout kills the whole group (xvfb-run, Xvfb, python, Chrome), never only the wrapper"""
    try:
        p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, env=ENV, start_new_session=True)
    except OSError as exc:
        return 127, str(exc)
    try:
        out, err = p.communicate(timeout=timeout)
        return p.returncode, (out or "") + (err or "")
    except subprocess.TimeoutExpired:
        try:
            os.killpg(p.pid, signal.SIGKILL)
        except OSError:
            pass
        p.communicate()
        return 124, "timeout"


def log_event(kind, **kv):
    rec = {"ts": iso(now_utc()), "event": kind, **kv, **({"dry_run": True} if DRY else {})}
    EVENTS.append(rec)
    print(("[dry-run] " if DRY else "") + json.dumps(rec, ensure_ascii=False))
    if DRY:
        return
    try:
        DAILY.mkdir(parents=True, exist_ok=True)
        lp = DAILY / "supervisor.log"
        if lp.exists() and lp.stat().st_size > 5_000_000:
            os.replace(lp, DAILY / "supervisor.log.1")
        with open(lp, "a") as f:
            f.write(json.dumps(rec, ensure_ascii=False) + "\n")
    except OSError:
        pass


def guarded(name):
    """Decorator: a phase never raises; the traceback goes to the log."""
    def deco(fn):
        def inner(*a, **k):
            try:
                return fn(*a, **k)
            except Exception as exc:  # noqa: BLE001
                ERRORS.append(f"{name}: {type(exc).__name__}: {exc}")
                log_event("error", phase=name, error=f"{type(exc).__name__}: {exc}", trace=traceback.format_exc()[-1500:])
                return None
        return inner
    return deco


def append_run_log(runid, line):
    """The supervisor's notes to the builder: runs/<id>/SUPERVISOR.log (kept apart from LOG.md so they do not count as progress)."""
    if DRY:
        return
    try:
        with open(RUNS / runid / "SUPERVISOR.log", "a") as f:
            f.write(f"- {iso(now_utc())} {line}\n")
    except OSError:
        pass


# ---- processes and tmux -----------------------------------------------------------------------------------------------------------
def proc_table():
    procs = {}
    for d in os.listdir("/proc"):
        if not d.isdigit():
            continue
        try:
            st = Path(f"/proc/{d}/stat").read_text()
            ppid = int(st[st.rfind(")") + 2:].split()[1])
            cmd = Path(f"/proc/{d}/cmdline").read_bytes().replace(b"\0", b" ").decode("utf-8", "ignore")
        except (OSError, ValueError, IndexError):
            continue
        procs[int(d)] = (ppid, cmd)
    return procs


def builder_pid(runid, pane_pid, procs):
    """The copilot (or fake) process of pair builder RUNID running under that tmux pane, else None."""
    if not pane_pid:
        return None
    needle = f"pair builder {runid}"
    me = {os.getpid(), os.getppid()}
    for pid, (_pp, cmd) in procs.items():
        if needle not in cmd or pid in me:
            continue
        x, hops = pid, 0
        while x in procs and x > 1 and hops < 40:
            if x == pane_pid:
                return pid
            x, hops = procs[x][0], hops + 1
    return None


def tmux(*args, timeout=20):
    return sh(TMUX + list(args), timeout=timeout)


def type_line(target, text):
    """type one line into a window and send it: (ok, output). The pause matters: an Enter right behind the text is taken as part of the paste and the line stays unsent (31 Dec)"""
    rc1, out1 = tmux("send-keys", "-t", target, "-l", text)
    time.sleep(1.0)
    rc2, out2 = tmux("send-keys", "-t", target, "Enter")
    return rc1 == 0 and rc2 == 0, out1 + out2


def tmux_windows():
    rc, out = tmux("list-windows", "-t", SESSION, "-F", "#{window_name}\t#{window_id}\t#{pane_pid}\t#{window_activity}\t#{pane_current_command}")
    res = {}
    if rc == 0:
        for line in out.splitlines():
            parts = line.split("\t")
            if len(parts) == 5 and parts[2].isdigit():
                res[parts[0]] = {"id": parts[1], "pane_pid": int(parts[2]), "activity": int(parts[3] or 0), "cmd": parts[4]}
    return res


PROTECTED_WINDOWS = {"main", "agent", "voice", "render", "preview", "browsertests", "login", "rq", "factory"}
IDLE_WINDOW_H = float(os.environ.get("DAILY_IDLE_WINDOW_H", 3))


@guarded("janitor")
def janitor(windows, procs, limit_h=None):
    """Close finished helper windows of session hermes (tw leaves an idle bash behind): not protected, not pair-*, idle bash with no children for > limit_h (3 h; 10 min when memory is low)."""
    limit_h = IDLE_WINDOW_H if limit_h is None else limit_h
    has_child = {pp for _pid, (pp, _c) in procs.items()}
    for name, w in windows.items():
        if name in PROTECTED_WINDOWS or name.startswith("pair-"):
            continue
        idle_h = (time.time() - w["activity"]) / 3600 if w["activity"] else 0
        if w["cmd"] in ("bash", "sh", "zsh") and w["pane_pid"] not in has_child and idle_h > limit_h:
            if DRY:
                log_event("would_close_idle_window", window=name, idle_h=round(idle_h, 1))
            else:
                rc, _ = tmux("kill-window", "-t", f"{SESSION}:{name}")
                log_event("close_idle_window", window=name, idle_h=round(idle_h, 1), rc=rc)


def kill_window(name, why):
    if not name.startswith("pair-"):
        return
    if DRY:
        log_event("would_kill_window", window=name, why=why)
        return
    rc, out = tmux("kill-window", "-t", f"{SESSION}:{name}")
    log_event("kill_window", window=name, why=why, rc=rc)


def new_window(name, command, cwd):
    if DRY:
        log_event("would_new_window", window=name, command=command)
        return True
    rc, out = tmux("new-window", "-d", "-t", f"{SESSION}:", "-n", name, "-c", str(cwd), command)
    if rc != 0:
        log_event("error", phase="new_window", window=name, out=out.strip()[:300])
    return rc == 0


TRUST_TEXT = "Do you trust the files in this folder?"


def answer_trust_prompt(window):
    """Copilot's folder-trust dialog (option 1 yes, 2 yes and remember, 3 no): pick 2 so it never asks again."""
    rc, out = tmux("capture-pane", "-p", "-t", f"{SESSION}:{window}", "-S", "-40")
    if rc == 0 and TRUST_TEXT in out and "Yes" in out:
        if DRY:
            log_event("would_answer_trust_prompt", window=window)
            return
        tmux("send-keys", "-t", f"{SESSION}:{window}", "Down")
        time.sleep(0.4)
        tmux("send-keys", "-t", f"{SESSION}:{window}", "Enter")
        log_event("answered_trust_prompt", window=window)


# ---- guards / services ------------------------------------------------------------------------------------------------------------
def mem_available_gb():
    try:
        for line in Path("/proc/meminfo").read_text().splitlines():
            if line.startswith("MemAvailable:"):
                return int(line.split()[1]) / 1048576
    except OSError:
        pass
    return 0.0


def disk_free_gb():
    return shutil.disk_usage(str(HOME)).free / 1e9


def render_queue_busy():
    """is there picture work in the render queue (a queued or running job)?"""
    if not QUEUE_JOBS.is_dir():
        return False
    for p in QUEUE_JOBS.glob("*.json"):
        j = read_json(p)
        if j and j.get("status") in ("queued", "running"):
            return True
    return False


def guards():
    min_disk = max(MIN_DISK_GB, RENDER_QUEUE_MIN_DISK_GB) if render_queue_busy() else MIN_DISK_GB  # renders write several GB: do not start a builder on thin ice
    g = {"mem_gb": round(mem_available_gb(), 1), "disk_gb": round(disk_free_gb(), 1), "load1": round(os.getloadavg()[0], 1), "min_disk_gb": min_disk,
         "needs_login": (YT / "NEEDS_LOGIN").exists(), "pause": (DAILY / "PAUSE").exists(), "stop": (DAILY / "STOP").exists()}
    g["mem_ok"] = g["mem_gb"] >= MIN_MEM_GB
    g["disk_ok"] = g["disk_gb"] >= min_disk
    return g


@guarded("services")
def ensure_services():
    out = {}
    rc, _ = tmux("has-session", "-t", SESSION)
    if rc != 0:
        if DRY:
            log_event("would_create_session", session=SESSION)
        else:
            rc2, o = tmux("new-session", "-d", "-s", SESSION, "-n", "main", "-c", str(HOME))
            log_event("create_session", session=SESSION, rc=rc2, out=o.strip()[:200])
        out["session"] = "created" if not DRY else "missing"
    else:
        out["session"] = "ok"
    if os.environ.get("DAILY_NO_RQ") != "1":
        procs = proc_table()
        rq_alive = any(re.search(r"bin/rq daemon\b", cmd) and "supervisor" not in cmd for _p, (_pp, cmd) in procs.items())
        if not rq_alive:
            if tmux("has-session", "-t", SESSION)[0] == 0 or DRY:
                if not DRY:
                    tmux("kill-window", "-t", f"{SESSION}:rq")  # a dead leftover window of that name
                cmd = f"python3 {HOME}/bin/rq daemon; echo '[rq exited]'; exec bash"
                if DRY:
                    log_event("would_start_rq")
                else:
                    rc3, o = tmux("new-window", "-d", "-t", f"{SESSION}:", "-n", "rq", "-c", str(HOME), cmd)
                    log_event("start_rq", rc=rc3, out=o.strip()[:200])
            out["rq"] = "started" if not DRY else "missing"
        else:
            out["rq"] = "ok"
    fw = ensure_factory_window()
    if fw != "n/a":
        out["factory_window"] = fw
    rd = ensure_replace_driver()
    if rd and rd != "n/a":
        out["replace_driver"] = rd
    if os.environ.get("DAILY_NO_CRON") != "1":
        out["cron"] = ensure_cron()
    return out


REPLACE_UNFINISHED = ("pending", "uploaded_new", "scheduled_new", "retired_old", "registries_updated")  # a piece in one of these states still needs the sound re-mix driver


@guarded("replace_driver")
def ensure_replace_driver():
    """Phase 2 of the sound re-mix (DAILY-ADDENDUM-sound.md, bin/replace_pairs.sh) must survive a reboot or a dead window: while the file daily/REPLACE-DRIVER (the pairs the driver still has to do, written by
    whoever starts Phase 2) names a pair with an unfinished piece in daily/replace.json, window `replace` runs the driver. Not while daily/NO-REPLACE exists. The driver deletes the file when it STOPS on
    an error (nobody retries a failing pair blindly); a finished pair drops out here, the file goes when none is left."""
    marker = DAILY / "REPLACE-DRIVER"
    if not marker.exists():
        return "n/a"
    names = marker.read_text(encoding="utf-8").split()
    pieces = (read_json(DAILY / "replace.json", None) or {}).get("pieces") or {}
    left = [n for n in names if any(p.get("pair") == n and p.get("state") in REPLACE_UNFINISHED for p in pieces.values())]
    if not left:
        if not DRY:
            marker.unlink(missing_ok=True)
        log_event("replace_driver_not_needed", pairs=names)
        return "done"
    if (DAILY / "NO-REPLACE").exists() or os.environ.get("DAILY_NO_REPLACE") == "1":
        return "stopped"
    pane = tmux_windows().get("replace")
    if pane:  # alive = this session's window `replace` has the driver script running below its shell (a copy elsewhere on the machine is not this session's)
        procs, below, todo = proc_table(), {pane["pane_pid"]}, [pane["pane_pid"]]
        while todo:
            pid = todo.pop()
            for p, (pp, _c) in procs.items():
                if pp == pid and p not in below:
                    below.add(p)
                    todo.append(p)
        if any(re.match(r"(?:/usr/bin/env )?(?:\S*/)?bash\s+(?:\S*/)?replace_pairs\.sh\b", procs[p][1]) for p in below):
            return "ok"
    if DRY:
        log_event("would_start_replace_driver", pairs=left)
        return "missing"
    tmux("kill-window", "-t", f"{SESSION}:replace")  # a dead leftover window of that name
    command = os.environ.get("DAILY_REPLACE_CMD") or f"bash {shlex.quote(str(HOME / 'bin/replace_pairs.sh'))} {' '.join(left)}; echo '[replace driver exited]'; exec bash"
    ok = new_window("replace", command, HOME)
    log_event("start_replace_driver", ok=ok, pairs=left)
    return "started" if ok else "failed"


def ensure_factory_window():
    """A live dashboard for whoever attaches to tmux session hermes: window `factory` runs `watch` over bin/factory_view.sh. Only when that script exists
    (the sandboxed tests have none); re-created when missing, e.g. after a reboot."""
    view = HOME / "bin/factory_view.sh"
    if not view.exists():
        return "n/a"
    if "factory" in tmux_windows():
        return "ok"
    if DRY:
        log_event("would_new_window", window="factory", command=str(view))
        return "missing"
    ok = new_window("factory", f"watch -t -n 30 bash {shlex.quote(str(view))}; echo '[factory view exited]'; exec bash", HOME)
    log_event("start_factory_window", ok=ok)
    return "started" if ok else "failed"


def ensure_cron():
    rc, cur = sh(["crontab", "-l"])
    if rc != 0 and "no crontab" not in cur:
        return f"cannot read crontab: {cur.strip()[:100]}"
    lines = cur.splitlines() if rc == 0 else []
    need = []
    live = [l for l in lines if not l.lstrip().startswith("#")]
    checks = ((lambda l: "ytauto tick" in l, CRON_TICK), (lambda l: "ytauto verify" in l, CRON_VERIFY),
              (lambda l: l.startswith("*/10") and "daily_supervisor.py" in l, CRON_SUP),
              (lambda l: l.startswith("@reboot") and "daily_supervisor.py" in l, CRON_BOOT))
    for pred, line in checks:
        if not any(pred(l) for l in live):
            need.append(line)
    if not need:
        return "ok"
    if DRY:
        log_event("would_add_cron_lines", lines=need)
        return "missing"
    DAILY.mkdir(parents=True, exist_ok=True)
    (DAILY / f"crontab.backup-{now_utc():%Y%m%d-%H%M%S}").write_text(cur)
    new = "\n".join(lines + need) + "\n"
    tmp = DAILY / ".crontab.new"
    tmp.write_text(new)
    rc, out = sh(["crontab", str(tmp)])
    log_event("add_cron_lines", lines=need, rc=rc, out=out.strip()[:200])
    return "added" if rc == 0 else "failed"


# ---- runs -------------------------------------------------------------------------------------------------------------------------
def list_runs():
    runs = []
    if RUNS.exists():
        for d in sorted(RUNS.iterdir()):
            meta = read_json(d / "meta.json")
            if not d.is_dir() or not meta:
                continue
            st = read_json(d / "STATUS.json", {}) or {}
            runs.append({"id": d.name, "dir": d, "meta": meta, "status": st, "done": (d / "DONE").exists(), "failed": (d / "FAILED").exists()})
    return runs


SUPERVISOR_OWN = {"meta.json", "meta.json.tmp", "SUPERVISOR.log"}  # files the supervisor writes itself: they are NOT builder progress


def newest_mtime(paths, depth=3, exclude=frozenset(), include_root=True):
    best = 0.0
    for root in paths:
        root = Path(root)
        if not root.exists():
            continue
        base = len(root.parts)
        try:
            for dp, dn, fn in os.walk(root):
                if len(Path(dp).parts) - base >= depth:
                    dn[:] = []
                dn[:] = [d for d in dn if d not in ("node_modules", ".git", "picture_parts", "frames", "img")]
                for f in fn:
                    if f in exclude:
                        continue
                    try:
                        best = max(best, os.stat(os.path.join(dp, f)).st_mtime)
                    except OSError:
                        pass
        except OSError:
            pass
        if include_root:
            try:
                best = max(best, root.stat().st_mtime)
            except OSError:
                pass
    return best


def run_episodes(run):
    eps = run["status"].get("episodes") or run["meta"].get("episodes") or []
    return [e for e in eps if isinstance(e, str)]


def run_lane(run):
    return run["meta"].get("lane") or "evergreen"


def render_active(run):
    for e in run_episodes(run):
        j = read_json(QUEUE_JOBS / f"{e}.json")
        if j and j.get("status") in ("queued", "running"):
            return True
    return False


def box_limit_h(run):
    """Hours from the first launch until the supervisor fails the run. Normal lane: TIMEBOX_H (+ LATE_EXTRA_H once it is in a late stage or has a render in the queue: cap 30 h).
    Breaking lane (a trend loses value by the hour, but a night of rendering must not be thrown away): BREAKING_TIMEBOX_H + BREAKING_LATE_EXTRA_H in a late stage or with a render in the
    queue + BREAKING_UPLOAD_GRACE_H while uploading, never more than BREAKING_HARD_CAP_H."""
    stage = str(run["status"].get("stage") or "")
    late = stage in LATE_STAGES or render_active(run)
    if run_lane(run) == "breaking":
        return min(BREAKING_TIMEBOX_H + (BREAKING_LATE_EXTRA_H if late else 0) + (BREAKING_UPLOAD_GRACE_H if stage in UPLOAD_STAGES else 0), BREAKING_HARD_CAP_H)
    base = {"short": SHORT_TIMEBOX_H, "long": LONG_TIMEBOX_H}.get(run_lane(run), TIMEBOX_H)
    return base + (LATE_EXTRA_H if late else 0)


@guarded("box_guard")
def box_guard(runs):
    """Fairness for the render queue: breaking jobs (priority 30-39) go ahead of normal ones, so a normal run could starve until its time-box ends (Meshtastic, 20 Dec). A normal run with
    less than BOX_GUARD_H hours of box left whose jobs are queued or running gets priority BOX_GUARD_PRIO (29) on them: ahead of the breaking lane (the queue lets a part that is rendering
    finish first). Logged as box_guard; once the jobs are at 29 or better nothing changes, so it fires once per job."""
    now = now_utc()
    for run in runs:
        if run["done"] or run["failed"] or run_lane(run) == "breaking":
            continue
        first = parse_iso(run["meta"].get("first_launch_utc")) or parse_iso(run["meta"].get("created_utc"))
        if not first:
            continue
        limit_h = box_limit_h(run)
        left_h = limit_h - (now - first).total_seconds() / 3600
        if left_h >= BOX_GUARD_H:
            continue
        moved = []
        for e in run_episodes(run):
            p = QUEUE_JOBS / f"{e}.json"
            j = read_json(p)
            if not j or j.get("status") not in ("queued", "running") or int(j.get("prio", 99)) <= BOX_GUARD_PRIO:
                continue
            moved.append({"episode": e, "status": j["status"], "prio_from": j["prio"]})
            if not DRY:
                j["note"] = f"{j.get('note', '')} [box_guard prio {j['prio']}->{BOX_GUARD_PRIO} {iso(now)}]".strip()
                j["prio"] = BOX_GUARD_PRIO
                write_json(p, j)
        if moved:
            log_event("box_guard", run=run["id"], topic=(run["status"].get("topic") or {}).get("name"), left_h=round(left_h, 1), limit_h=limit_h, prio=BOX_GUARD_PRIO, moved=moved)
            append_run_log(run["id"], f"box_guard {ist(now, '%H:%M')} IST: {left_h:.1f} h of your time-box left, so your render jobs now have queue priority {BOX_GUARD_PRIO} (ahead of the breaking lane): "
                                      + ", ".join(m["episode"] for m in moved))


def last_activity(run):
    """Newest builder-written file in the run folder or its episode folders (the supervisor's own files do not count)."""
    mine = newest_mtime([run["dir"]], exclude=SUPERVISOR_OWN, include_root=False)
    eps = newest_mtime([KIT / "episodes" / e for e in run_episodes(run)])
    return max(mine, eps)


def start_builder(run, attempt, reason):
    runid = run["id"]
    meta = run["meta"]
    window = f"pair-{runid}"
    if not DRY:
        tmux("kill-window", "-t", f"{SESSION}:{window}")  # leftover idle shell of the same name
    lane_env = f"PAIR_LANE={meta['lane']} PAIR_PRIORITY_ENTRY={meta.get('priority_entry', '')} " if meta.get("lane") else ""
    if meta.get("brief"):  # a rework run: a brief (a path under ~/hermes-run) that replaces the lane's instructions
        lane_env += f"PAIR_BRIEF={shlex.quote(meta['brief'])} "
    cmd = f"PAIR_ATTEMPT={attempt} {lane_env}" + START_CMD.format(runid=runid) + "; echo '[builder exited]'; exec bash"
    ok = new_window(window, cmd, HOME / "Hermes")
    now = now_utc()
    meta.update({"attempt": attempt, "window": window, "last_launch_utc": iso(now), "nudged_at_utc": None, "dead_seen_utc": None})
    meta.setdefault("first_launch_utc", iso(now))
    meta.setdefault("history", []).append({"ts": iso(now), "attempt": attempt, "reason": reason, "ok": ok})
    if not DRY:
        write_json(run["dir"] / "meta.json", meta)
    append_run_log(runid, f"launched builder attempt {attempt} ({reason})")
    log_event("start_builder", run=runid, attempt=attempt, reason=reason, ok=ok)
    return ok


def mark_failed(run, reason):
    runid = run["id"]
    if DRY:
        log_event("would_mark_failed", run=runid, reason=reason)
        return
    d = run["dir"]
    (d / "REASON.txt").write_text(reason + "\n")
    (d / "FAILED").write_text(iso(now_utc()) + "\n")
    st = dict(run["status"], stage="failed", updated=iso(now_utc()), failed_reason=reason)
    write_json(d / "STATUS.json", st)
    append_run_log(runid, f"FAILED: {reason}")
    sh([PY, str(BIN / "topic_claim.py"), "release", "--run", runid, "--reason", reason[:120]])
    sh([PY, str(BIN / "next_pair_slots.py"), "--release", runid])
    kill_window(f"pair-{runid}", "failed")
    log_event("run_failed", run=runid, reason=reason)


@guarded("runs")
def handle_runs(g, windows, procs):
    """Monitor every unfinished run; returns the list of runs still active."""
    now = now_utc()
    active = []
    for run in list_runs():
        runid, meta, d = run["id"], run["meta"], run["dir"]
        window = f"pair-{runid}"
        win = windows.get(window)
        if run["done"] or run["failed"]:
            if win:
                kill_window(window, "DONE" if run["done"] else "FAILED")
            if run["done"] and not meta.get("done_seen") and not DRY:
                meta["done_seen"] = iso(now)
                write_json(d / "meta.json", meta)
                log_event("run_done", run=runid, topic=(run["status"].get("topic") or {}).get("name"))
            continue
        active.append(run)
        if g["stop"]:
            if win:
                kill_window(window, "STOP file")
                meta["stopped_utc"] = iso(now)
                if not DRY:
                    write_json(d / "meta.json", meta)
            continue
        first = parse_iso(meta.get("first_launch_utc")) or parse_iso(meta.get("created_utc")) or now
        limit_h = box_limit_h(run)  # breaking: a hard box from the launch, extended in late stages (render ... verify) and while uploading, capped; normal: see box_limit_h
        if (now - first) > timedelta(hours=limit_h):
            mark_failed(run, f"time-box of {limit_h:g} h exceeded (first launch {ist(first)} IST, stage {run['status'].get('stage')})")
            active.remove(run)
            continue
        alive = builder_pid(runid, win["pane_pid"], procs) if win else None
        last_launch = parse_iso(meta.get("last_launch_utc"))
        if win and last_launch and (now - last_launch) < timedelta(minutes=15):
            answer_trust_prompt(window)  # a fresh session may ask "Do you trust the files in this folder?"
        if alive:
            if meta.get("dead_seen_utc"):  # it was a false alarm (or it came back): forget the sighting
                meta["dead_seen_utc"] = None
                if not DRY:
                    write_json(d / "meta.json", meta)
            act = last_activity(run)
            quiet_h = (time.time() - act) / 3600 if act else 99
            nudged = parse_iso(meta.get("nudged_at_utc"))
            if nudged and act > nudged.timestamp():  # it moved after the nudge
                meta["nudged_at_utc"] = None
                nudged = None
                if not DRY:
                    write_json(d / "meta.json", meta)
            if quiet_h >= STUCK_H and not render_active(run):
                if not nudged:
                    text = (f"SUPERVISOR NUDGE {ist(now, '%H:%M')} IST: no file in your run folder or episodes changed for {quiet_h:.1f} h and no render of yours is queued. "
                            f"Update STATUS.json, check `python3 ~/hermes-run/bin/rq list`, and continue the runbook from your current stage; if you are blocked, write why in LOG.md and take the fallback.")
                    if DRY:
                        log_event("would_nudge", run=runid, quiet_h=round(quiet_h, 1))
                    else:
                        type_line(f"{SESSION}:{window}", text)
                        meta["nudged_at_utc"] = iso(now)
                        write_json(d / "meta.json", meta)
                        append_run_log(runid, f"nudged after {quiet_h:.1f} h without writes")
                        log_event("nudge", run=runid, quiet_h=round(quiet_h, 1))
                elif (now - nudged) >= timedelta(minutes=NUDGE_GRACE_MIN):
                    attempt = int(meta.get("attempt", 1)) + 1
                    if attempt > MAX_ATTEMPTS:
                        mark_failed(run, f"stuck at stage {run['status'].get('stage')}: nudged and still no progress after {NUDGE_GRACE_MIN:g} min, attempts exhausted")
                        active.remove(run)
                    else:
                        append_run_log(runid, "restarting: stuck after nudge")
                        start_builder(run, attempt, "stuck after nudge")
            continue
        # not alive
        if last_launch and (now - last_launch).total_seconds() < LAUNCH_GRACE_S:
            continue
        if DEAD_CONFIRM_S > 0 and not meta.get("stopped_utc"):  # never restart on a single sighting: a false restart destroys a live session
            seen = parse_iso(meta.get("dead_seen_utc"))
            if not seen:
                meta["dead_seen_utc"] = iso(now)
                if not DRY:
                    write_json(d / "meta.json", meta)
                log_event("builder_not_seen", run=runid, confirm_in_s=DEAD_CONFIRM_S)
                continue
            if (now - seen).total_seconds() < DEAD_CONFIRM_S:
                continue
        attempt = int(meta.get("attempt", 0))
        if meta.get("stopped_utc"):  # it was stopped by the STOP file, not a crash: do not burn an attempt
            meta.pop("stopped_utc", None)
            start_builder(run, max(attempt, 1), "resume after STOP")
            continue
        if last_launch and (now - last_launch) >= timedelta(hours=HEALTHY_RUN_H):
            attempt = 0
        if attempt >= MAX_ATTEMPTS:
            mark_failed(run, f"the builder exited {attempt} times without DONE (stage {run['status'].get('stage')})")
            active.remove(run)
            continue
        start_builder(run, attempt + 1, "builder process gone without DONE" if win else "window missing")
    return active


def alerts_state(g, runs):
    alerts = []
    if g["needs_login"]:
        alerts.append("YouTube sign-in expired (yt-automation/NEEDS_LOGIN exists). New builders are not started; running ones wait at their upload step. "
                      "The owner must run: ssh -L 6080:localhost:6080 tgdev@<vm>, then ~/hermes-run/bin/yt-login.sh in that session, open http://localhost:6080/vnc.html?autoconnect=true&resize=scale "
                      "(password in ~/hermes-run/vnc-password.txt) and sign in to Studio. Never type the password for the robot.")
    cutoff = time.time() - 24 * 3600
    failed = [r for r in runs if r["failed"] and run_lane(r) != "breaking" and (r["dir"] / "FAILED").stat().st_mtime >= cutoff]  # a breaking run has its own 2-attempt rule
    if len(failed) >= FAILED_LIMIT:
        alerts.append(f"{len(failed)} builder runs FAILED within 24 h ({', '.join(r['id'] for r in failed)}): no new builders are started. Read each runs/<id>/REASON.txt and LOG.md; "
                      f"the block lifts by itself 24 h after the older failure, or move the FAILED files away.")
    if not g["disk_ok"]:
        alerts.append(f"disk free {g['disk_gb']} GB < {g['min_disk_gb']:g} GB: no new builders until housekeeping or the owner frees space.")
    if g["disk_gb"] < DISK_TIER_C_GB:  # tier C of the disk-pressure cleanup: housekeeping measured the top 10 space users (daily/disk-top.json) after tiers A and B had not been enough
        top = (read_json(DAILY / "disk-top.json", {}) or {}).get("top") or []
        if top:
            alerts.append(f"DISK CRITICAL: free space is below {DISK_TIER_C_GB:g} GB although the cleanup tiers A and B ran (supervisor.log, event disk_pressure); new builders start only at "
                          f"{g['min_disk_gb']:g} GB free. Top 10 space users: " + "; ".join(f"{t['path'].replace(str(USER_HOME), '~', 1)} {human_gb(t['mb'])}" for t in top[:10])
                          + ". The cleanup never touches finals, source, ~/.cache/huggingface or ~/.npm: free space by hand.")
    stuck = [(j, s) for j, s, _m in channel_waits() if s and now_utc() - s > timedelta(hours=CHANNEL_WAIT_ALERT_H)]
    if stuck:
        alerts.append(f"CHANNEL GUARD: {len(stuck)} upload(s) ({', '.join(j for j, _s in stuck)}) have been waiting since {ist(min(s for _j, s in stuck))} IST: the shared browser "
                      "was on another channel and could not be switched back to Tool Man (@tooladay). Nothing was written; the tick retries every 10 minutes. See yt-automation/logs/ytauto.log "
                      "('switching back' / 'upload postponed') and the Studio account menu of the robot's browser.")
    return alerts


@guarded("alerts")
def write_alerts(alerts):
    p = DAILY / "ALERT.md"
    if DRY:
        for a in alerts:
            log_event("would_alert", alert=a[:160])
        return
    if alerts:
        body = f"# ALERT ({ist(now_utc(), '%a %d %b %H:%M')} IST)\n\n" + "\n".join(f"- {a}" for a in alerts) + "\n"
        old = p.read_text() if p.exists() else ""
        if re.sub(r"^# ALERT.*\n", "", old) != re.sub(r"^# ALERT.*\n", "", body):
            log_event("alert", alerts=[a[:200] for a in alerts])
        p.write_text(body)
    elif p.exists():
        (DAILY / "alerts").mkdir(exist_ok=True)
        os.replace(p, DAILY / "alerts" / f"ALERT-cleared-{now_utc():%Y%m%d-%H%M%S}.md")
        log_event("alert_cleared")


def runway():
    rc, out = sh([PY, str(BIN / "next_pair_slots.py"), "--runway", "--runway-days", str(RUNWAY_DAYS)])
    try:
        return json.loads(out.strip().splitlines()[-1])
    except (ValueError, IndexError):
        raise RuntimeError(f"next_pair_slots --runway failed: {out.strip()[:200]}")


def uncovered(open_units, active):
    """The kinds ("long" / "pair" / "short"), in date order, of the open slots that no running builder will fill. A breaking or long-video run builds a pair."""
    cover = {"pair": 0, "short": 0}
    for r in active:
        cover["short" if run_lane(r) == "short" else "pair"] += 1
    need = []
    for u in open_units:
        if cover[u["kind"]]:
            cover[u["kind"]] -= 1
        else:
            need.append("long" if u.get("long") else u["kind"])
    return need


def launch_plan(g, active, alerts, force=0):
    """Which new builders to start now: (how many, why, their kinds) (pure: no side effects)."""
    if g["pause"] or g["stop"]:
        return 0, "PAUSE" if g["pause"] else "STOP", []
    if g["needs_login"]:
        return 0, "NEEDS_LOGIN", []
    if any("FAILED within 24 h" in a for a in alerts):
        return 0, "2 failed runs in 24 h", []
    if not g["disk_ok"]:
        return 0, f"disk {g['disk_gb']} GB < {g['min_disk_gb']:g} GB", []
    need = uncovered(runway()["open"], active)
    need += ["pair"] * max(0, force - len(need))
    running = len(active)  # every lane counts
    mem = g["mem_gb"]
    busy = {run_lane(r) for r in active}
    kinds = []
    for kind in need:
        if kind in ("long", "short") and (kind in busy or kind in kinds):  # NEW FORMAT: one long-video builder and one Short builder at a time (RUNBOOK section 0)
            continue
        if running + len(kinds) >= MAX_PARALLEL or mem - 3.0 * len(kinds) < MIN_MEM_GB:
            break
        kinds.append(kind)
    if not kinds:
        why = ("runway full (no open slot needs a builder)" if not need else
               f"one long-video and one Short builder at a time (waiting: {', '.join(need)})" if all(k in busy for k in need) else
               f"{running} builders running (max {MAX_PARALLEL})" if running >= MAX_PARALLEL else f"MemAvailable {mem} GB < {MIN_MEM_GB:g}")
        return 0, why, []
    return len(kinds), f"open slots: {', '.join(need)}", kinds


@guarded("launch")
def launch_new(kinds, g):
    created = []
    ist_now = now_utc().astimezone(IST)
    existing = {d.name for d in RUNS.iterdir()} if RUNS.exists() else set()
    for i, kind in enumerate(kinds, 1):
        k = i
        while True:
            runid = f"r{ist_now:%Y%m%d-%H%M}-{k}"
            if runid not in existing:
                break
            k += 1
        existing.add(runid)
        d = RUNS / runid
        lane = {"lane": kind} if kind in ("short", "long") else {}
        meta = {"runid": runid, "created_utc": iso(now_utc()), "attempt": 0, "history": [], **lane}
        if DRY:
            log_event("would_launch_run", run=runid, kind=kind)
            continue
        d.mkdir(parents=True, exist_ok=True)
        write_json(d / "meta.json", meta)
        what = {"short": ": one Short of its own, no video", "long": ": a long video and its cut Short (daily/NEW-FORMAT.md, RUNBOOK section 21)"}.get(kind, "")
        (d / "LOG.md").write_text(f"# {runid}\n\n- {iso(now_utc())} (supervisor) run created{what}\n")
        write_json(d / "STATUS.json", {"runid": runid, "stage": "launching", "updated": iso(now_utc()), "episodes": [], **lane})
        run = {"id": runid, "dir": d, "meta": meta, "status": {}, "done": False, "failed": False}
        start_builder(run, 1, "new run")
        created.append(runid)
    return created


# ---- trend scan and auto-priority --------------------------------------------------------------------------------------------------
@guarded("trends")
def trend_phase(runs):
    """Every TREND_EVERY_H hours (the first time right away) run bin/trend_scan.py (timeout TREND_TIMEOUT_S), then derive an auto-priority from it.
    DAILY_NO_TREND=1 switches the whole phase off (the sandboxed tests do: no network there)."""
    if os.environ.get("DAILY_NO_TREND") == "1":
        return None
    p = DAILY / "trends.json"
    age_h = (time.time() - p.stat().st_mtime) / 3600 if p.exists() else 1e9
    if age_h >= TREND_EVERY_H:
        if DRY:
            log_event("would_trend_scan", age_h=round(min(age_h, 9999), 1))
        else:
            t0 = time.time()
            rc, _out = sh([PY, str(BIN / "trend_scan.py")], timeout=TREND_TIMEOUT_S)
            d = read_json(p, {}) or {}
            cands = d.get("candidates") or []
            log_event("trend_scan", rc=rc, ok=d.get("ok"), stale=bool(d.get("stale")), candidates=len(cands), top=(cands[0].get("repo") if cands else None),
                      top_breaking=bool(cands and cands[0].get("breaking")), secs=round(time.time() - t0, 1), errors=(d.get("errors") or [])[:3])
    return auto_priority(runs)


def auto_priority(runs):
    """Append an OPEN entry (auto: true, with the numbers) to PRIORITY-TOPICS.md when the TOP candidate of a fresh scan meets a BREAKING threshold, no entry is OPEN, no breaking
    run started in the last 24 h and daily/NO-TREND-AUTO does not exist. The builder still applies every refusal rule and may SKIP the entry."""
    if PRIO is None or (DAILY / "NO-TREND-AUTO").exists():
        return None
    d = read_json(DAILY / "trends.json", {}) or {}
    gen = parse_iso(d.get("generated_utc"))
    now = now_utc()
    if not d.get("ok") or d.get("stale") or not gen or (now - gen) > timedelta(hours=TREND_MAX_AGE_H):
        return None
    cands = d.get("candidates") or []
    if not cands or not cands[0].get("breaking"):
        return None
    top = cands[0]
    entries = PRIO.read_entries()
    if any(e["state"] == "OPEN" for e in entries) or any(e["repo"].lower() == top["repo"].lower() for e in entries):
        return None
    for r in runs:
        if run_lane(r) == "breaking":
            first = parse_iso(r["meta"].get("first_launch_utc")) or parse_iso(r["meta"].get("created_utc"))
            if first and (now - first) < timedelta(hours=24):
                return None
    if "pair" not in uncovered(runway()["open"], [r for r in runs if not (r["done"] or r["failed"])]):
        return None  # under the slower pace a breaking pair takes the place of the next planned one, it never adds one
    if DRY:
        log_event("would_auto_priority", repo=top["repo"], breaking=top.get("breaking"))
        return None
    name = top["repo"].split("/")[-1]
    notes = [f"why now: {'; '.join(top.get('why') or [])}", f"breaking thresholds met: {'; '.join(top['breaking'])}",
             f"licence {top.get('spdx')}; score {top.get('score')}; hint: {top.get('desc', '')[:160]}",
             f"deadline: uploaded and verified within {BREAKING_TIMEBOX_H:g} h of the launch (time-box); the builder re-verifies every fact from primary sources (addendum section 7), applies every refusal rule and may SKIP this entry",
             "format: the builder may use transformation when the tool allows a FAIR before/after (addendum section 5); otherwise 'why is everyone talking about it'"]
    if top.get("radio"):
        notes.append("RADIO / SPECTRUM project (it can transmit): RUNBOOK section 3 step 3a and addendum section 7 apply: say plainly that transmitting on licensed spectrum needs authorisation, "
                     "give no steps or settings for transmitting, stay with what the README says; SKIP this entry if it cannot be framed safely")
    eid = PRIO.add(name=f"{name} ({top['repo']})", repo=top["repo"], category=top.get("category_hint") or "TBD", fmt="other", source=f"AUTO trend_scan of {d.get('generated_utc')} UTC",
                   auto=True, notes=notes)
    log_event("auto_priority", entry=eid, repo=top["repo"], breaking=top["breaking"], score=top.get("score"))
    return eid


# ---- breaking lane (PRIORITY-TOPICS.md) -------------------------------------------------------------------------------------------
@guarded("breaking")
def breaking_lane(g, runs):
    """PRIORITY-TOPICS.md: one breaking builder while an entry is OPEN, once no other builder runs (at most max(1, DAILY_MAX_PARALLEL) in all); a FAILED breaking run gives its entry back
    (BREAKING_MAX_ATTEMPTS runs per entry, then SKIPPED). Returns why nothing was launched (None when nothing was waiting or a run was launched)."""
    if PRIO is None:
        return "priority module missing"
    by_id = {e["id"]: e for e in PRIO.read_entries()}
    for r in runs:
        eid = r["meta"].get("priority_entry")
        e = by_id.get(eid)
        if run_lane(r) == "breaking" and r["failed"] and e and e["state"] == "CLAIMED" and e["arg"] == r["id"]:
            tries = sum(1 for x in runs if run_lane(x) == "breaking" and x["meta"].get("priority_entry") == eid and x["failed"])
            try:
                reason = (r["dir"] / "REASON.txt").read_text().strip().splitlines()[0][:160]
            except (OSError, IndexError):
                reason = "the run failed"
            if DRY:
                log_event("would_reopen_entry", entry=eid, run=r["id"], tries=tries)
            elif tries < BREAKING_MAX_ATTEMPTS:
                PRIO.reopen(eid, f"run {r['id']} FAILED ({reason}); attempt {tries + 1} of {BREAKING_MAX_ATTEMPTS} follows")
                log_event("breaking_reopen", entry=eid, run=r["id"], tries=tries)
            else:
                PRIO.skip(eid, f"{reason} (the run failed {tries} times)")
                log_event("breaking_skipped", entry=eid, run=r["id"], tries=tries)
    open_entries = [e for e in PRIO.read_entries() if e["state"] == "OPEN"]
    if not open_entries:
        return None
    if g["pause"] or g["stop"]:
        return "PAUSE" if g["pause"] else "STOP"
    if g["needs_login"]:
        return "NEEDS_LOGIN"
    if any(run_lane(r) == "breaking" and not (r["done"] or r["failed"]) for r in runs):
        return "a breaking run is alive"
    if sum(not (r["done"] or r["failed"]) for r in runs) >= max(1, MAX_PARALLEL):  # one builder at a time on this VM, whatever its lane
        return "a builder is running"
    if g["mem_gb"] < BREAKING_MIN_MEM_GB:
        return f"MemAvailable {g['mem_gb']} GB < {BREAKING_MIN_MEM_GB:g}"
    if not g["disk_ok"]:
        return f"disk {g['disk_gb']} GB < {g['min_disk_gb']:g} GB"
    e = open_entries[0]
    existing = {d.name for d in RUNS.iterdir()} if RUNS.exists() else set()
    ist_now = now_utc().astimezone(IST)
    k = 1
    while f"r{ist_now:%Y%m%d-%H%M}-{k}" in existing:
        k += 1
    runid = f"r{ist_now:%Y%m%d-%H%M}-{k}"
    tries = sum(1 for x in runs if run_lane(x) == "breaking" and x["meta"].get("priority_entry") == e["id"])
    if DRY:
        log_event("would_launch_breaking", entry=e["id"], run=runid, name=e["name"])
        return None
    ok, msg = PRIO.claim(e["id"], runid)
    if not ok:
        return f"claim of {e['id']} refused: {msg}"
    d = RUNS / runid
    meta = {"runid": runid, "created_utc": iso(now_utc()), "attempt": 0, "history": [], "lane": "breaking", "priority_entry": e["id"], "timebox_h": BREAKING_TIMEBOX_H}
    d.mkdir(parents=True, exist_ok=True)
    write_json(d / "meta.json", meta)
    (d / "LOG.md").write_text(f"# {runid}\n\n- {iso(now_utc())} (supervisor) run created: lane breaking, priority entry {e['id']} ({e['name']}), attempt {tries + 1} for this entry\n")
    write_json(d / "STATUS.json", {"runid": runid, "stage": "launching", "updated": iso(now_utc()), "episodes": [], "lane": "breaking", "priority_entry": e["id"]})
    run = {"id": runid, "dir": d, "meta": meta, "status": {}, "done": False, "failed": False}
    ok = start_builder(run, 1, f"breaking lane, entry {e['id']}")
    log_event("launch_breaking", entry=e["id"], name=e["name"], run=runid, attempt_for_entry=tries + 1, mem_gb=g["mem_gb"], disk_gb=g["disk_gb"], ok=ok)
    return None


# ---- housekeeping -----------------------------------------------------------------------------------------------------------------
def dir_size(p: Path):
    total = 0
    for dp, dn, fn in os.walk(p):
        for f in fn:
            try:
                total += os.lstat(os.path.join(dp, f)).st_size
            except OSError:
                pass
    return total


def pid_alive(s):
    return str(s).isdigit() and Path(f"/proc/{s}").exists()


def old_builder_sessions(done_at, keep_h=None):
    """Copilot transcripts (<state>/<session-id>/) of pair-builder runs that finished (DONE/FAILED) more than SESSION_KEEP_DAYS ago (or keep_h hours: the disk-pressure tier A uses
    PRESSURE_KEEP_H). A directory qualifies only when its OWN events.jsonl (the first 64 KB: the prompt the supervisor started it with) says 'You are pair builder <RUNID> for the Tool Man' for such a run, so the owner's other agents
    (Tailgate, Beekeeper, this agent) can never match; a run that is not finished and a session whose process is still alive are skipped. Returns [(dir, bytes, run id)]."""
    out = []
    if not COPILOT_STATE.is_dir():
        return out
    limit = time.time() - (keep_h * 3600 if keep_h is not None else SESSION_KEEP_DAYS * 86400)
    for d in COPILOT_STATE.iterdir():
        try:
            ev = d / "events.jsonl"
            if not d.is_dir() or not ev.is_file() or max(d.stat().st_mtime, ev.stat().st_mtime) > limit:
                continue
            with open(ev, "rb") as f:
                m = BUILDER_PROMPT.search(f.read(65536))
            if not m or done_at.get(m.group(1).decode(), time.time()) > limit:
                continue
            if any(pid_alive(lock.name.split(".")[1]) for lock in d.glob("inuse.*.lock")):
                continue
            out.append((d, dir_size(d), m.group(1).decode()))
        except OSError:
            continue
    return out


def space_users(paths, budget_s=120):
    """sizes in bytes of the given paths, measured with du in batches (a path du cannot read is left out). {path: bytes}"""
    sizes, deadline = {}, time.time() + budget_s
    paths = [str(p) for p in paths]
    for i in range(0, len(paths), 80):
        if time.time() > deadline:
            break
        _rc, out = sh(["du", "-sk", *paths[i:i + 80]], timeout=max(10, deadline - time.time()))
        for line in out.splitlines():
            m = re.match(r"(\d+)\t(.+)$", line)
            if m:
                sizes[m.group(2)] = int(m.group(1)) * 1024
    return sizes


def top_space_users(n=10):
    """The n biggest space users of this machine as non-overlapping pieces: the immediate children of the directories the factory and its neighbours fill (the Copilot transcripts one by
    one, the runs, the episodes, the ytauto work copies, the caches, /tmp ...). Only measured, never touched. [(path, bytes)]"""
    home = USER_HOME
    expanded = [COPILOT_STATE, RUNS, KIT / "episodes", YT / "work", HOME / "batch", HOME / "logs", DAILY / "cache", home / ".cache", TMP]  # their children are the pieces
    containers = [home, HOME, HOME / "Hermes", KIT, YT, DAILY, home / ".copilot"]  # their children are pieces too unless they are expanded or contain something expanded
    nested = {c for c in containers} | set(expanded)
    pieces = []
    for base in containers + expanded:
        try:
            pieces += [c for c in sorted(base.iterdir()) if base in expanded or c not in nested]
        except OSError:
            continue
    seen = set()
    pieces = [p for p in pieces if not (str(p) in seen or seen.add(str(p)))]
    sizes = space_users(pieces)
    return sorted(((Path(p), b) for p, b in sizes.items()), key=lambda x: -x[1])[:n]


def human_gb(mb):
    return f"{mb / 1000:.1f} GB" if mb >= 100 else f"{mb} MB"


def verified_state(hints):
    """'Scheduled' / 'Public' ...: what the ytauto verification recorded in the job's hints_json"""
    try:
        return (json.loads(hints or "{}").get("_verify") or {}).get("state")
    except (ValueError, AttributeError):
        return None


def idle_for(p: Path, hours: float):
    """True when neither the item nor (for a directory) anything directly inside it was touched for this many hours"""
    try:
        newest = p.lstat().st_mtime
        if p.is_dir() and not p.is_symlink():
            for c in p.iterdir():
                newest = max(newest, c.lstat().st_mtime)
        return time.time() - newest > hours * 3600
    except OSError:
        return False


TMP_JUNK = ("st_*", "rehearsal", "pytest-of-*", "node-compile-cache", "pm_*")  # the only /tmp names the disk-pressure tier B may remove (temporary stills, rehearsals, pytest and node caches)


@guarded("housekeeping")
def housekeeping():
    """Routine cleanup (pieces public for 36 h, ytauto copies, stale logs and caches, transcripts of finished runs after 2 days) plus the DISK-PRESSURE tiers, decided by the free
    space of the disk: A below DISK_TIER_A_GB (transcripts of finished runs after PRESSURE_KEEP_H hours, scratch* of DONE runs, pieces public for PRESSURE_KEEP_H hours), B when it is
    still below DISK_TIER_B_GB after A (also the leftovers of pieces that are verified Scheduled but not public yet, /tmp junk, a day-old research cache), C when it is still below
    DISK_TIER_C_GB after B (the top 10 space users go to disk-top.json and ALERT.md). Never touched: finals (out/final.mp4; the ytauto copy goes only in tier A, when the piece is public
    for 36 h and the copy is identical to its out/final.mp4), source, models, ~/.npm, a live run, and
    anything outside ~/hermes-run except the Copilot transcripts of FINISHED builder runs and the TMP_JUNK names in /tmp. Every tier is logged as disk_pressure with the MB freed per item."""
    import sqlite3
    freed, pressure_bytes = 0, 0  # bytes gone (a dry run: that would go); the part of it that the pressure tiers took
    items, pressure, skipped, tiers, dropped = [], [], [], [], set()  # items: (path, bytes) of the routine log line; pressure: {tier, item, mb, why} of the tiers; skipped: what was left alone and why
    now = now_utc()
    free_before = disk_free_gb()
    tier_a = free_before < DISK_TIER_A_GB
    if tier_a:
        tiers.append("A")
    public_h = PRESSURE_KEEP_H if tier_a else 36.0
    db = YT / "state.db"
    jobs = []
    if db.exists():
        try:
            con = sqlite3.connect(f"file:{db}?mode=ro", uri=True, timeout=10)
            jobs = con.execute("SELECT id, status, publish_at, hints_json FROM jobs").fetchall()
            con.close()
        except sqlite3.Error as exc:  # without the jobs nobody can tell which pieces are public or scheduled: those are left alone, everything else is still cleaned
            skipped.append(f"ytauto state.db unreadable ({exc}): the pieces of the episodes are left alone")
    by_title = {}
    for jid, status, pa, hints in jobs:
        mj = read_json(YT / "work" / jid / "metadata.json") or {}
        if mj.get("title"):
            by_title[mj["title"].strip()] = (jid, status, parse_iso(pa), hints)
    runs = list_runs()
    active_eps = set()
    for r in runs:
        if not (r["done"] or r["failed"]):
            active_eps.update(run_episodes(r))

    def free_now():  # what is free right now; a dry run assumes that everything it has listed is gone
        return disk_free_gb() + (freed / 1e9 if DRY else 0)

    def drop(p, tier=None, why="", size=None, quiet=False):
        """remove a file or directory (a symlink only as a link) unless this is a dry run, and remember it; what counts is what really went (a part that cannot be removed does not).
        quiet: a tier item that the caller reports itself as part of a group."""
        nonlocal freed, pressure_bytes
        if p in dropped:
            return
        dropped.add(p)
        try:
            if size is None:
                size = 0 if p.is_symlink() else (dir_size(p) if p.is_dir() else p.lstat().st_size)
            if not DRY:
                if p.is_dir() and not p.is_symlink():
                    shutil.rmtree(p, ignore_errors=True)
                else:
                    p.unlink(missing_ok=True)
                left = (dir_size(p) if p.is_dir() else p.lstat().st_size) if os.path.lexists(p) and not p.is_symlink() else 0
                if left:
                    skipped.append(f"{p}: {left // 1000000} MB could not be removed")
                size = max(size - left, 0)
        except OSError as exc:
            skipped.append(f"{p}: {exc}")
            return
        freed += size
        if tier:
            if not quiet:
                pressure.append({"tier": tier, "item": str(p), "mb": round(size / 1e6), "why": why})
            pressure_bytes += size
        else:
            items.append((str(p.relative_to(HOME)) if p.is_relative_to(HOME) else str(p), size))

    def leftovers(ep):  # render leftovers: picture_parts, frames and the fallback versions; never out/final.mp4, never source
        return [ep / "out/picture_parts", ep / "frames"] + sorted((ep / "out").glob("final_v*.mp4")) + sorted((ep / "out").glob("picture_v*.mp4"))

    def piece_job(ep):  # the ytauto job of an episode: (id, status, publish_at, hints) found by the title in its publish metadata
        for name in ("metadata.upload.json", "metadata.json"):
            meta = read_json(ep / "publish" / name)
            if meta:
                return by_title.get((meta.get("title") or "").strip())
        return None

    def rendering(name):  # a queued or running render job of the episode: its picture_parts are (about to be) in use
        j = read_json(QUEUE_JOBS / f"{name}.json")
        return bool(j and j.get("status") in ("queued", "running"))

    episodes = sorted((KIT / "episodes").iterdir()) if (KIT / "episodes").exists() else []
    for ep in episodes:
        if ep.name in active_eps or rendering(ep.name):
            continue
        job = piece_job(ep)
        if not job or job[1] != "done" or not job[2] or now - job[2] < timedelta(hours=public_h):
            continue
        under_pressure = now - job[2] < timedelta(hours=36)  # the routine rule would still keep it
        for t in leftovers(ep):
            if t.exists():
                drop(t, "A" if under_pressure else None, f"piece public for {(now - job[2]).total_seconds() / 3600:.0f} h")
    for jid, status, pa, hints in jobs:  # ytauto work copies: done, verified Public, > 7 days old
        w = YT / "work" / jid
        pa_dt = parse_iso(pa)
        if status != "done" or not w.exists() or not pa_dt or now - pa_dt < timedelta(days=7) or verified_state(hints) != "Public":
            continue
        drop(w)
    # stale review/log leftovers (all inside ~/hermes-run or /tmp with our prefixes): copilot logs > 14 d, stills_keep > 7 d, st_* temp stills > 2 d, the research cache > 3 d
    stale = [(HOME / "copilot-logs", 14, False), (HOME / "logs/stills_keep", 7, True), (HOME / "daily/cache", 3, False), (HOME / "logs/view", 3, False)]
    for base, days, dirs_only in stale:
        if not base.exists():
            continue
        for p in sorted(base.iterdir()):
            try:
                if p.name.startswith(("_", ".")) or time.time() - p.stat().st_mtime < days * 86400 or (dirs_only and not p.is_dir()):
                    continue
            except OSError:
                continue
            drop(p)
    for p in sorted(TMP.glob("st_*")):
        try:
            if p.is_dir() and not p.is_symlink() and time.time() - p.stat().st_mtime > 2 * 86400:
                drop(p)
        except OSError:
            continue
    done_at = {}
    for r in runs:
        for flag in ("DONE", "FAILED"):
            try:
                done_at[r["id"]] = (r["dir"] / flag).stat().st_mtime
            except OSError:
                pass
    for d, size, _run_id in old_builder_sessions(done_at):
        drop(d, size=size)
    if tier_a:  # TIER A: a finished run's own transcript is not needed after PRESSURE_KEEP_H hours; scratch* of DONE runs (FACTS.md, LOG.md, STATUS.json, reviews/, publish copies stay)
        for d, size, run_id in old_builder_sessions(done_at, keep_h=PRESSURE_KEEP_H):
            drop(d, "A", f"Copilot transcript of the finished run {run_id}", size)
        for r in runs:
            if r["done"] and not render_active(r):
                for p in sorted(r["dir"].glob("scratch*")):
                    drop(p, "A", f"scratch of the DONE run {r['id']}")
        for ep in episodes:  # the upload copy of a piece public for 36 h is a second copy of its out/final.mp4, which stays
            job = piece_job(ep) if ep.name not in active_eps and not rendering(ep.name) else None
            if not job or job[1] != "done" or not job[2] or now - job[2] < timedelta(hours=36) or verified_state(job[3]) != "Public":
                continue
            mine, theirs = ep / "out/final.mp4", YT / "work" / job[0] / "final.mp4"
            if mine.is_file() and theirs.is_file() and filecmp.cmp(mine, theirs, shallow=False):
                drop(theirs, "A", f"upload copy of {ep.name}, public for {(now - job[2]).total_seconds() / 3600:.0f} h; its out/final.mp4 stays")
    disk_top = None
    if tier_a and free_now() < DISK_TIER_B_GB:  # TIER B: the leftovers of pieces that are verified Scheduled (out/final.mp4 and the ytauto copy stay), /tmp junk, the research cache after a day
        tiers.append("B")
        for r in runs:
            if not r["done"]:
                continue
            for name in run_episodes(r):
                ep = KIT / "episodes" / name
                job = piece_job(ep) if ep.is_dir() and name not in active_eps and not rendering(name) else None
                if not job or job[1] != "done" or verified_state(job[3]) != "Scheduled":
                    continue
                mine, theirs = ep / "out/final.mp4", YT / "work" / job[0] / "final.mp4"
                if not (mine.is_file() and theirs.is_file() and mine.stat().st_size == theirs.stat().st_size):
                    skipped.append(f"{name}: left alone, out/final.mp4 and the ytauto copy do not both exist with the same size")
                    continue
                for t in leftovers(ep):
                    if t.exists():
                        drop(t, "B", f"leftover of {name} ({r['id']}), verified Scheduled; its final.mp4 stays")
        for pat in TMP_JUNK:
            for p in sorted(TMP.glob(pat)):
                if p.is_dir() and not p.is_symlink() and idle_for(p, PRESSURE_KEEP_H):
                    drop(p, "B", f"{p.name} untouched for {PRESSURE_KEEP_H:g} h")
        cache, n_before, bytes_before = HOME / "daily/cache", len(dropped), pressure_bytes
        for p in sorted(cache.iterdir()) if cache.is_dir() else []:
            try:
                if not p.name.startswith(("_", ".")) and time.time() - p.stat().st_mtime > 86400:
                    drop(p, "B", quiet=True)
            except OSError:
                continue
        if len(dropped) > n_before:  # one line for the many small cache files
            pressure.append({"tier": "B", "item": str(cache), "mb": round((pressure_bytes - bytes_before) / 1e6), "why": f"{len(dropped) - n_before} research cache entries older than 1 day"})
        if free_now() < DISK_TIER_C_GB:  # TIER C: still not enough -> the owner gets the top 10 space users in ALERT.md
            tiers.append("C")
            disk_top = [{"path": str(p), "mb": round(b / 1e6)} for p, b in top_space_users(10)]
            if not DRY:
                write_json(DAILY / "disk-top.json", {"ts": iso(now), "free_gb": round(free_now(), 1), "top": disk_top})
    mode, free_after = "".join(tiers), free_now()
    prev_mode = (read_json(DAILY / "disk-state.json", {}) or {}).get("tiers", "")
    if pressure or (mode and mode != prev_mode):  # not every ten minutes while the disk stays low and there is nothing left to take
        log_event("disk_pressure", tiers=mode, free_gb_before=round(free_before, 1), free_gb_after=round(free_after, 1), freed_mb=round(pressure_bytes / 1e6),
                  items=pressure[:60], skipped=skipped[:10], **({"top": disk_top} if disk_top else {}))
    elif prev_mode and not mode:
        log_event("disk_pressure_over", free_gb=round(free_after, 1))
    if not DRY and mode != prev_mode:
        write_json(DAILY / "disk-state.json", {"tiers": mode, "ts": iso(now)})
    if items:
        log_event("housekeeping", freed_mb=round(sum(s for _p, s in items) / 1e6), items=[f"{p} ({s // 1000000} MB)" for p, s in items][:12], count=len(items))
    out = {"freed_mb": round(freed / 1e6), "items": len(items) + len(pressure)}
    if mode:
        out.update(tiers=mode, free_gb_before=round(free_before, 1), free_gb_after=round(free_after, 1))
    if disk_top:
        out["disk_top"] = disk_top
    return out


# ---- analytics digest (bin/stats_digest.py) ------------------------------------------------------------------------------------------
@guarded("analytics")
def analytics_phase(g, runs):
    """Once a day, from ANALYTICS_AT (14:30 IST) on, run bin/stats_digest.py: it reads the Studio Reach tab of every piece that is 24-48 h public (read-only, with the robot's lock) and rewrites
    daily/ANALYTICS.md, which the topic stage of the builders reads. Not while a run is uploading or verifying (the browser and the lock are theirs: the run's stage is in UPLOAD_STAGES), not while the
    YouTube sign-in is gone (NEEDS_LOGIN) and not under STOP. A try that does not finish the job (robot busy, an error) is repeated after ANALYTICS_RETRY_MIN minutes, at most ANALYTICS_MAX_TRIES a
    day. DAILY_NO_ANALYTICS=1 or the file daily/NO-ANALYTICS switch it off. State (also shown in STATUS.md): daily/analytics-state.json {date (IST), tries, ok, state, last_try, last_ok}."""
    if os.environ.get("DAILY_NO_ANALYTICS") == "1" or (DAILY / "NO-ANALYTICS").exists():
        return None
    now = now_utc()
    now_ist = now.astimezone(IST)
    sp = DAILY / "analytics-state.json"
    st = read_json(sp, {}) or {}
    if st.get("date") != now_ist.date().isoformat():
        st = {"date": now_ist.date().isoformat(), "tries": 0, "ok": False, "last_ok": st.get("last_ok")}
    try:
        hh, mm = (int(x) for x in ANALYTICS_AT.split(":"))
    except ValueError:
        hh, mm = 14, 30

    def save(state):
        st.update(state=state, checked=iso(now))
        if not DRY:
            write_json(sp, st)
        return st

    if st.get("ok"):
        return st
    if now_ist < now_ist.replace(hour=hh, minute=mm, second=0, microsecond=0):
        return save(f"waits for {ANALYTICS_AT} IST")
    if g["needs_login"] or g["stop"]:
        return save("blocked: " + ("NEEDS_LOGIN (the owner signs in to Studio)" if g["needs_login"] else "STOP"))
    uploading = [r["id"] for r in runs if not (r["done"] or r["failed"]) and str(r["status"].get("stage") or "") in UPLOAD_STAGES]
    if uploading:
        state = f"postponed: {', '.join(uploading)} is uploading"
        if st.get("state") != state:
            log_event("analytics_postponed", runs=uploading)
        return save(state)
    if st["tries"] >= ANALYTICS_MAX_TRIES:
        return save(f"gave up for today after {st['tries']} tries ({st.get('state')})")
    last = parse_iso(st.get("last_try"))
    if last and (now - last) < timedelta(minutes=ANALYTICS_RETRY_MIN):
        return st  # the message of the last try stays
    if DRY:
        log_event("would_analytics", tries=st["tries"])
        return st
    st["tries"] += 1
    st["last_try"] = iso(now)
    t0 = time.time()
    rc, out = sh([PY, str(BIN / "stats_digest.py"), "--json"], timeout=ANALYTICS_TIMEOUT_S)
    res = {}
    for line in reversed(out.strip().splitlines()):  # the digest's summary is its last JSON line (sh() appends stderr after stdout)
        if line.startswith("{"):
            try:
                res = json.loads(line)
                break
            except ValueError:
                continue
    if rc == 0 and res.get("status") in ("ok", "nothing_due"):
        st["ok"], st["last_ok"] = True, iso(now)
        state = f"refreshed {ist(now)} IST: {res.get('measured', 0)} read, {res.get('failed', 0)} failed, {res.get('pieces', 0)} pieces on file"
    elif rc == 3:
        state = f"try {st['tries']}: the robot is busy, again in {ANALYTICS_RETRY_MIN:g} min"
    elif rc == 4:
        state = f"try {st['tries']}: YouTube is signed out (the robot's tick raises NEEDS_LOGIN; the owner signs in)"
    else:
        state = f"try {st['tries']} failed (rc {rc}): {str(res.get('note') or out.strip()[-160:])[:160]}"
    log_event("analytics", rc=rc, tries=st["tries"], secs=round(time.time() - t0, 1), **{k: res[k] for k in ("status", "due", "measured", "failed", "pieces", "note") if k in res})
    return save(state)


REVIEW_HOW = """How to do the review (daily/DAILY-ADDENDUM-learning.md section 3; one piece is an anecdote, never overfit):
1. Read daily/ANALYTICS.md, the retros listed above (daily/retros/INDEX.md has all of them), daily/MISTAKES.md and, if `python3 ~/hermes-run/bin/vidiq.py status` says "key": "accepted",
   daily/vidiq/LATEST.md when it is under 7 days old (no key: skip vidIQ, nothing depends on it).
2. For each retro: does it support, contradict or add to a rule of daily/PLAYBOOK.md? Update that rule's evidence (piece ids and numbers), n and confidence (HYPOTHESIS n < 3, SUPPORTED n >= 3 in the same
   direction, RETIRED when contradicted twice) and date. Add a rule only for something new that the numbers show. The retros' hypotheses are candidates, not findings.
3. For anything the numbers show went wrong, add a row with `python3 ~/hermes-run/bin/mistakes.py add ...` and give it a guard (a test, a lint, a supervisor rule or a RUNBOOK line).
4. Write every change into the CHANGELOG at the bottom of daily/PLAYBOOK.md with the date and time (IST). Then run `python3 ~/hermes-run/bin/mistakes.py check` and DELETE this file:
   that tells the supervisor these readings were reviewed. On Mondays daily/WEEKLY.md (written by the supervisor at 09:00 from the numbers) may get a short paragraph of your own reading. No reply needed.
5. daily/NEW-FORMAT.md (long videos): create daily/SUNDAY-LONG (an empty file; adds a Sunday long-video slot) only when the last two long videos were ready a day or more early; delete it when builds run late."""


def review_text(pending, since):
    """the body of daily/REVIEW-DUE: the readings nobody has reviewed yet, and how to review them"""
    lines = [f"REVIEW DUE since {ist(since)} IST (written by the supervisor; delete this file when the review is done)", "",
             f"{len(pending)} reading(s) not reviewed yet (verdicts are against the channel's own baseline; NO BASELINE = fewer than 3 earlier pieces of that type):"]
    for r in pending:
        lines.append(f"- {r.get('name') or r.get('piece')} {'Short' if r.get('kind') == 'short' else 'video'}, {'7-day' if r.get('slot') == 'd7' else '24-48 h'} reading: {r.get('views')} views "
                     f"[{r.get('verdict') or '-'}] -> daily/retros/{r.get('piece')}.md")
    return "\n".join(lines) + "\n\n" + REVIEW_HOW + "\n"


def send_review_line():
    """type the one review line into the main agent's tmux window; (True, '') or (False, why). Never touches any other window"""
    if REVIEW_WINDOW not in tmux_windows():
        return False, f"no tmux window {REVIEW_WINDOW!r} in session {SESSION!r}"
    ok, out = type_line(f"{SESSION}:{REVIEW_WINDOW}", REVIEW_LINE)
    return ok, out.strip()[:120]


def review_switched_off():
    return os.environ.get("DAILY_NO_REVIEW") == "1" or (DAILY / "NO-REVIEW").exists() or RETRO is None


@guarded("review")
def review_phase():
    """The daily review trigger. From REVIEW_AT (15:00 IST) on: when there are readings (analytics.json) that no review has covered, bin/retro.py writes the retros, daily/REVIEW-DUE lists the readings
    and how to review them, and ONE line (REVIEW_LINE) is typed into the main agent's window `agent`: at most one line a day, only when the readings waiting are not the ones the last line was about.
    Deleting REVIEW-DUE tells the supervisor that the review was done: the readings it listed are never listed again. A reading that arrives later is added to the file at once; its line goes out the
    next day. Nothing is typed when the window is missing (the file stays and STATUS.md says so). State: daily/review-state.json {reviewed, file_keys, told, due_since, line_date, state}."""
    if review_switched_off():
        return None
    now = now_utc()
    now_ist = now.astimezone(IST)
    sp = DAILY / "review-state.json"
    st = read_json(sp, {}) or {}
    due_file = DAILY / "REVIEW-DUE"
    try:
        hh, mm = (int(x) for x in REVIEW_AT.split(":"))
    except ValueError:
        hh, mm = 15, 0

    def save(state):
        st.update(state=state, checked=iso(now))
        if not DRY:
            write_json(sp, st)
        return st

    if st.get("file_keys") and not due_file.exists():  # the file is gone: the review was done
        st["reviewed"] = sorted(set(st.get("reviewed") or []) | set(st["file_keys"]))
        st.update(file_keys=[], told=[], due_since=None, last_review=iso(now))
        log_event("review_done", reviewed=len(st["reviewed"]))
    if now_ist < now_ist.replace(hour=hh, minute=mm, second=0, microsecond=0):
        return save(f"waits for {REVIEW_AT} IST")
    reviewed = set(st.get("reviewed") or [])
    pending = [r for r in RETRO.readings() if r["key"] not in reviewed]
    if not pending:
        return save("nothing new since the last review")
    keys = sorted(r["key"] for r in pending)
    if DRY:
        log_event("would_review", pending=len(keys))
        return st
    if keys != sorted(st.get("file_keys") or []) or not due_file.exists():
        res = RETRO.run()
        st["due_since"] = st.get("due_since") or iso(now)
        tmp = due_file.with_name(due_file.name + ".tmp")
        tmp.write_text(review_text(pending, parse_iso(st["due_since"]) or now))
        os.replace(tmp, due_file)
        st["file_keys"] = keys
        log_event("review_due", pending=len(keys), retros_written=len(res.get("written") or []))
    today = now_ist.date().isoformat()
    note = ""
    if sorted(st.get("told") or []) != keys and st.get("line_date") != today:
        ok, why = send_review_line()
        if ok:
            st.update(told=keys, line_date=today, line_at=iso(now), line_error=None)
            log_event("review_line", window=REVIEW_WINDOW, pending=len(keys))
        else:
            if st.get("line_error") != why:
                log_event("review_line_failed", why=why)
            st["line_error"] = why
    if st.get("line_error") and sorted(st.get("told") or []) != keys:
        note = f"; the line was NOT delivered: {st['line_error']}"
    elif st.get("line_at") and sorted(st.get("told") or []) == keys:
        note = f"; line sent to {SESSION}:{REVIEW_WINDOW} at {ist(parse_iso(st['line_at']))} IST"
    else:
        note = "; the next line goes out tomorrow"
    return save(f"{len(keys)} reading(s) waiting in daily/REVIEW-DUE since {ist(parse_iso(st['due_since']))} IST{note}")


@guarded("weekly")
def weekly_phase():
    """Every Monday from 09:00 IST (or at the first pass after it, e.g. when the supervisor was down) bin/retro.py writes daily/WEEKLY.md for the week that has just ended: what worked, what did not, what changed
    in the playbook, what the owner must do (plain English, 25 lines, from the numbers). Once per Monday: review-state.json remembers which Monday's report is written."""
    if review_switched_off():
        return None
    now = now_utc()
    due = RETRO.week_due(now)
    sp = DAILY / "review-state.json"
    st = read_json(sp, {}) or {}
    if (st.get("weekly") or {}).get("for") == due.date().isoformat():
        return st["weekly"]
    if DRY:
        log_event("would_weekly", due=due.date().isoformat())
        return None
    res = RETRO.weekly(now)
    st["weekly"] = {"for": due.date().isoformat(), "week_of": res["week_of"], "written_at": iso(now), "lines": res["lines"]}
    write_json(sp, st)
    log_event("weekly_written", week_of=res["week_of"], lines=res["lines"])
    return st["weekly"]


def vidiq_switched_off():
    return os.environ.get("DAILY_NO_VIDIQ") == "1" or (DAILY / "NO-VIDIQ").exists()


@guarded("vidiq")
def vidiq_phase():
    """P2 of the vidIQ spend plan (bin/vidiq_digest.py, RUNBOOK section 3 step 3b): every Monday from VIDIQ_AT (06:30 IST), or at the first pass after it, ONE trend-radar call (5 credits) through the
    budget-guarded bin/vidiq.py; the tool reads the budget and the key itself. SILENT without a key (no event, no alert: the factory works without vidIQ; checked again after 6 hours) and with an empty
    budget (tomorrow). A failed call is not retried by the tool; the supervisor tries again after 6 hours, at most VIDIQ_MAX_TRIES times a week. DAILY_NO_VIDIQ=1 or the file daily/NO-VIDIQ switch it off.
    State (shown in STATUS.md): daily/vidiq-state.json {week (the Monday), done, tries, next_try, state}."""
    if vidiq_switched_off():
        return None
    now = now_utc()
    n = now.astimezone(IST)
    try:
        hh, mm = (int(x) for x in VIDIQ_AT.split(":"))
    except ValueError:
        hh, mm = 6, 30
    due = n.replace(hour=hh, minute=mm, second=0, microsecond=0) - timedelta(days=n.weekday())
    if due > n:
        due -= timedelta(days=7)
    week = due.date().isoformat()
    sp = DAILY / "vidiq-state.json"
    st = read_json(sp, {}) or {}
    if st.get("week") != week:
        st = {"week": week, "done": False, "tries": 0, "last_ok": st.get("last_ok")}

    def save(state):
        st.update(state=state, checked=iso(now))
        if not DRY:
            write_json(sp, st)
        return st

    if st.get("done"):
        return st
    nxt = parse_iso(st.get("next_try"))
    if nxt and now < nxt:
        return st
    if st["tries"] >= VIDIQ_MAX_TRIES:
        return save(f"gave up for this week after {st['tries']} failed tries ({st.get('state')})")
    if DRY:
        log_event("would_vidiq", week=week)
        return st
    t0 = time.time()
    rc, out = sh([PY, str(BIN / "vidiq_digest.py"), "--json", "radar"], timeout=VIDIQ_TIMEOUT_S)
    res = {}
    for line in reversed(out.strip().splitlines()):
        if line.startswith("{"):
            try:
                res = json.loads(line)
                break
            except ValueError:
                continue
    status = res.get("status")
    tomorrow = (n + timedelta(days=1)).replace(hour=hh, minute=mm, second=0, microsecond=0)
    if rc == 0 and status in ("asked", "cached"):
        st.update(done=True, last_ok=iso(now))
        state = f"weekly radar {status}{' (' + str(res['source']) + ')' if res.get('source') else ''} on {ist(now)} IST"
    elif status == "no_key" or rc == 3:
        st["next_try"] = iso(now + timedelta(hours=6))
        state = "no key yet: silent, looked again in 6 hours"
    elif status == "no_budget":
        st["next_try"] = iso(tomorrow)
        state = f"no credits left today: tries again {ist(tomorrow)} IST"
    else:
        st["tries"] += 1
        st["next_try"] = iso(now + timedelta(hours=6))
        state = f"try {st['tries']} failed (rc {rc}): {str(res.get('error') or out.strip()[-120:])[:120]}"
    if status not in ("no_key",) and rc != 3 and st.get("state") != state:  # a missing key is not worth a line in the log every 6 hours
        log_event("vidiq", rc=rc, status=status, tries=st["tries"], secs=round(time.time() - t0, 1), **({"source": res["source"]} if res.get("source") else {}))
    return save(state)


def vidiq_status_line() -> str:
    """STATUS.md: the weekly vidIQ radar, the credit balance the wrapper last saw (daily/vidiq/usage.json: no network here) and how old LATEST.md is"""
    st = read_json(DAILY / "vidiq-state.json", {}) or {}
    use = read_json(DAILY / "vidiq" / "usage.json", {}) or {}
    bal = use.get("balance") or {}
    today = (use.get("days") or {}).get(now_utc().astimezone(IST).date().isoformat()) or {}
    state = "switched off" if vidiq_switched_off() else (st.get("state") or "not run yet")
    return (f"- vidIQ: weekly radar: {state}; balance {bal.get('credits', '?')} credits (reset {bal.get('reset', '?')}), spent today {today.get('spent', 0)}; "
            f"LATEST.md updated {age_text(DAILY / 'vidiq' / 'LATEST.md')} (lookups: python3 ~/hermes-run/bin/vidiq_digest.py plan)")


OWNER_RE = re.compile(r"OWNER ACTION\S*?:\s*(.+)$")
OWNER_SKIP = re.compile(r"(none|n/a|nothing|no)\b", re.I)
PIECE_ID = re.compile(r"(?:youtu\.be/|youtube\.com/(?:shorts/|watch\?v=))([A-Za-z0-9_-]{11})")
CHORE_DUP = re.compile(r"\bpin\b[^.;]*\bcomment\b|\bset\b[^.;]*\brelated video\b", re.I)  # a builder's OWNER ACTION line about a Studio chore the factory now does itself: pin the comment / set the Related video


def chores_switched_off():
    return os.environ.get("DAILY_NO_CHORES") == "1" or (DAILY / "NO-CHORES").exists()


def chores_cmd(browser):
    """the studio_chores.py command: with the robot's browser (nice, xvfb, the ytauto venv) for the chores themselves, plain python for the read-only --due and --status;
    DAILY_CHORES_CMD replaces both (the tests use a fake)"""
    custom = os.environ.get("DAILY_CHORES_CMD")
    if custom:
        return shlex.split(custom)
    tool = str(BIN / "studio_chores.py")
    return ["nice", "-n", "10", "xvfb-run", "-a", str(YT / ".venv/bin/python"), tool] if browser else [PY, tool]


def last_json(text):
    """the last line of a tool's output that is a JSON object (sh() appends stderr after stdout)"""
    for line in reversed((text or "").strip().splitlines()):
        if line.startswith("{"):
            try:
                return json.loads(line)
            except ValueError:
                continue
    return None


@guarded("chores")
def chores_phase(g, runs):
    """L4 (DAILY-ADDENDUM-learning.md section 6a): the Studio chores of a finished piece, ONE piece per pass. bin/studio_chores.py --due (no browser) says which public pieces of DONE runs still need their
    pinned comment (and, for a Short, its Related video) and why the others wait; the first piece of each kind gets a --dry-run, then the real chores. Not while a run is uploading or verifying (the
    browser and its lock are the uploader's), not while the YouTube sign-in is gone (NEEDS_LOGIN) and not under STOP. A busy robot is silent (again in 10 minutes); a failure is logged as
    chores_failed and the tool itself keeps the attempts (3 per piece, 30 minutes apart; then the piece is given up, a MISTAKES row is written and the chore stays on OWNER-TODO.md).
    DAILY_NO_CHORES=1 or the file daily/NO-CHORES switch it off."""
    if chores_switched_off() or g["needs_login"] or g["stop"]:
        return None
    if any(not (r["done"] or r["failed"]) and str(r["status"].get("stage") or "") in UPLOAD_STAGES for r in runs):
        return None
    rc, out = sh(chores_cmd(False) + ["--due"], timeout=60)
    info = last_json(out) or {}
    due = info.get("due") or []
    if rc != 0 or not due:
        return None
    item = due[0]
    if DRY:
        log_event("would_chores", video=item.get("video"), mode=item.get("mode"))
        return None
    t0 = time.time()
    rc, out = sh_group(chores_cmd(True) + (["--dry-run"] if item.get("mode") == "dry-run" else []) + [item["video"]], timeout=CHORES_TIMEOUT_S)
    res = last_json(out) or {}
    secs = round(time.time() - t0, 1)
    if rc in (3, 75):
        return None  # switched off meanwhile, or the robot is busy: nothing to say, the next pass looks again
    if rc == 4:
        log_event("chores_signed_out", video=item["video"], secs=secs)
    elif rc == 0 and res.get("ok"):
        log_event("chores_dry_ok" if res.get("dry_run") else "chores_done", video=item["video"], piece=res.get("kind"), steps=res.get("steps"), secs=secs)
    else:
        log_event("chores_failed", video=item["video"], piece=item.get("kind"), mode=item.get("mode"), rc=rc, secs=secs, attempts=res.get("attempts"), **({"gave_up": res["gave_up"]} if res.get("gave_up") else {}),
                  error=str(res.get("error") or res.get("refused") or out.strip()[-160:])[:200])
    return res


CHANNEL_WAIT_ALERT_H = float(os.environ.get("DAILY_CHANNEL_WAIT_ALERT_H", 1.0))


def channel_waits() -> list:
    """Uploads the channel guard postponed (yt-automation uploader.ensure_channel: the shared browser was on another channel and could not be switched back to
    Tool Man; nothing was written, the tick retries every 10 minutes): [(job id, first postponed at, last message)]"""
    import sqlite3

    db = YT / "state.db"
    if not db.exists():
        return []
    try:
        con = sqlite3.connect(f"file:{db}?mode=ro", uri=True, timeout=10)
        try:
            out = []
            for jid, err in con.execute("SELECT id, last_error FROM jobs WHERE status = 'ready' AND last_error LIKE 'upload postponed%' ORDER BY id").fetchall():
                since = None
                for ts, msg in con.execute("SELECT ts, message FROM events WHERE job_id = ? ORDER BY id DESC", (jid,)):
                    if msg.startswith("upload postponed"):
                        since = parse_iso(ts)
                    elif not msg.startswith("uploading"):  # every attempt logs 'uploading...' first; anything else ends the episode
                        break
                out.append((jid, since, err))
            return out
        finally:
            con.close()
    except sqlite3.Error:
        return []


def channel_status_line() -> str:
    waits = channel_waits()
    if not waits:
        return "- channel guard (every write goes to Tool Man): no upload is waiting"
    since = min((s for _j, s, _m in waits if s), default=None)
    return (f"- channel guard: {len(waits)} upload(s) waiting since {ist(since) + ' IST' if since else '?'} because the browser was on another channel "
            f"and could not be switched back ({', '.join(j for j, _s, _m in waits)}); retried every 10 minutes")


def chores_status_line() -> str:
    """STATUS.md: the tool's own one-line status (pieces done, given up, which dry-runs passed, stopped kinds)"""
    if chores_switched_off():
        return "- chores (the pinned comment and the Short's Related video): switched off (daily/NO-CHORES)"
    rc, out = sh(chores_cmd(False) + ["--status"], timeout=30)
    text = out.strip().splitlines()[-1] if rc == 0 and out.strip() else f"chores: unreadable (rc {rc})"
    return f"- {text}"


def sound_status_line() -> str:
    """STATUS.md: the sound re-mix of the scheduled pieces (bin/sound_replace.py, DAILY-ADDENDUM-sound.md section 3): how many pieces are replaced, the 24 h upload count, failures, the switch"""
    j = read_json(DAILY / "replace.json", None)
    ready = "SOUND-READY yes" if (DAILY / "SOUND-READY").exists() else "SOUND-READY not yet (builders hold their uploads)"
    if not j or not j.get("pieces"):
        return f"- sound re-mix of the scheduled pieces: not started (no daily/replace.json); {ready}"
    pieces = j["pieces"]
    done = sum(1 for p in pieces.values() if p.get("state") in ("done", "registries_updated", "retired_old"))
    moving = sum(1 for p in pieces.values() if p.get("state") in ("uploaded_new", "scheduled_new"))
    bad = [ep for ep, p in pieces.items() if p.get("state") in ("failed", "rollback", "rolled_back", "skipped")]
    recent = [t for t in j.get("uploads", []) if (parse_iso(t) or datetime.min.replace(tzinfo=timezone.utc)) > datetime.now(timezone.utc) - timedelta(hours=24)]
    off = (DAILY / "NO-REPLACE").exists() or os.environ.get("DAILY_NO_REPLACE") == "1"
    return (f"- sound re-mix of the scheduled pieces: {done} of {len(pieces)} replaced by their sparse version, {moving} in between"
            + (f", left as they were: {', '.join(bad)}" if bad else "") + f"; {len(recent)} of 8 replacement uploads in the last 24 h, {j.get('fails_in_a_row', 0)} failure(s) in a row; "
            + ("STOPPED (daily/NO-REPLACE)" if off else "on") + f"; {ready}")


MANUAL_CHORES = ("In Studio set the Short's \"Related video\" to the video; once the video is public pin the comment from its episode's publish/pinned_comment.txt; "
                 "play both once (nobody can listen to audio on this VM).")

INSTAGRAM_ACK = "instagram-login"  # written into daily/OWNER-TODO.done: hides the Instagram item below
INSTAGRAM_TODO = [
    "The factory does NOT post to Instagram and will not until you say so. Reels need a one-time Instagram sign-in in the robot's browser profile, which only you can do (the robot never types a password).",
    "1. In an SSH session on the VM start the private sign-in screen without the YouTube login: `YT_LOGIN_NO_LOGIN=1 ~/hermes-run/bin/yt-login.sh`, and follow the tunnel and URL lines it prints (it is the screen of the YouTube sign-in).",
    "2. In a second SSH session: `cd ~/hermes-run/Hermes/yt-automation && flock .ytauto.lock env DISPLAY=$(cat ~/hermes-run/run/yt-login.display) .venv/bin/ytauto ig-login` (the flock keeps the tick, the verifier and the "
    "chores away from the browser profile while you sign in). Sign in as tooladay in the Chrome window on that screen, complete any security check yourself and close the window when you see your feed: it prints "
    "\"signed in to Instagram; Reels are enabled\". Then press Ctrl+C in the first session.",
    "3. Try it without posting: `.venv/bin/ytauto instagram --dry-run <ytauto job id of a Short>` (it goes through the composer and stops before Share).",
    "4. To cross-post every Short at its slot, tell the factory: it is one change, `--instagram` added to the `ytauto add` command of bin/upload_piece.py for Shorts (ytauto's config already says instagram: "
    "username tooladay, AI label on). To hide this item append `instagram-login` to ~/hermes-run/daily/OWNER-TODO.done.",
]


def chores_todo_items(st, short_only=False):
    """the standing Studio chores of a finished pair as the owner's lines: the factory does the pin and the Related video itself (bin/studio_chores.py) unless it is switched off or gave up on a piece.
    A Short of its own has no Related video, so it only needs playing (and a line if its comment chore gave up)."""
    listen = "Play it once (nobody can listen to audio on this VM)." if short_only else "Play both once (nobody can listen to audio on this VM)."
    if chores_switched_off() or not (BIN / "studio_chores.py").exists():
        return [listen] if short_only else [MANUAL_CHORES]
    recs = (read_json(DAILY / "chores.json", {}) or {}).get("videos") or {}
    items, pending = [], False
    for kind in ("short",) if short_only else ("video", "short"):
        m = PIECE_ID.search((st.get("urls") or {}).get(kind) or "")
        rec = recs.get(m.group(1)) or {} if m else {}
        if rec.get("done_utc"):
            continue
        if rec.get("gave_up"):
            items.append(f"STUDIO CHORE GIVEN UP after {rec.get('attempts', 3)} attempts for the {kind} {m.group(1)} ({str(rec['gave_up'].get('reason', ''))[:140]}): in Studio pin the comment from its episode's "
                         f"publish/pinned_comment.txt{' and set the Short' + chr(39) + 's Related video to the video' if kind == 'short' and not short_only else ''} (the factory does not try again unless you run: "
                         f"python3 ~/hermes-run/bin/studio_chores.py --reset {m.group(1)}).")
        else:
            pending = True
    if pending and not short_only:
        items.append("The Studio chores (pinned comment, the Short's Related video) are held (daily/POLICY-HOLD) until the hold is lifted: nothing to do." if (DAILY / "POLICY-HOLD").exists() else
                     "The factory pins the comment and sets the Short's Related video by itself once each piece is public (bin/studio_chores.py; the 'chores' line of STATUS.md shows how it goes): nothing to do.")
    items.append(listen)
    return items


@guarded("owner_todo")
def owner_todo(runs):
    """daily/OWNER-TODO.md (regenerated every pass): what only the owner can do. Two sources: the 'OWNER ACTION: <text>' lines the builders write into their LOG.md (for example a courtesy
    e-mail a licence asks for) and the standing Studio chores of every finished pair (listed for 14 days). A run id written into daily/OWNER-TODO.done hides that run. Returns the item count."""
    try:
        acked = {l.strip() for l in (DAILY / "OWNER-TODO.done").read_text().splitlines() if l.strip() and not l.startswith("#")}
    except OSError:
        acked = set()
    now = now_utc()
    chores_on = not chores_switched_off() and (BIN / "studio_chores.py").exists()
    blocks, total = [], 0
    for r in runs:
        if r["id"] in acked or r["failed"]:
            continue
        st = r["status"]
        items = []
        try:
            for line in (r["dir"] / "LOG.md").read_text().splitlines():
                m = OWNER_RE.search(line)
                text = m.group(1).strip() if m else ""
                if text and not OWNER_SKIP.match(text) and text not in items:
                    if chores_on and CHORE_DUP.search(text):
                        continue  # a builder's own "pin the comment, set the Related video" line: the factory does both (studio_chores.py), the standing lines below say so
                    items.append(text)
        except OSError:
            pass
        urls, slots = st.get("urls") or {}, st.get("slots") or {}
        if r["done"]:
            if now - (parse_iso(r["meta"].get("done_seen")) or now) > timedelta(days=14):
                continue
            items.extend(chores_todo_items(st, run_lane(r) == "short"))
        if not items:
            continue
        topic = (st.get("topic") or {}).get("name") or r["id"]
        head = f"## {topic} ({r['id']}, {'DONE' if r['done'] else 'still building'})"
        if urls.get("video") or urls.get("short"):
            video = "" if run_lane(r) == "short" else f"video {urls.get('video', '-')} at {slots.get('video_at', '?')} IST; "
            head += f"\n{video}Short {urls.get('short', '-')} at {slots.get('short_at', '?')} IST; episodes {', '.join(run_episodes(r)) or '-'}"
        blocks.append(head + "\n" + "\n".join(f"- {i}" for i in items))
        total += len(items)
    if INSTAGRAM_ACK not in acked:
        blocks.append("## Instagram Reels (optional; the factory posts nothing to Instagram until you say so)\n" + "\n".join(f"- {i}" for i in INSTAGRAM_TODO))
        total += 1
    sound_todo = DAILY / "SOUND-OWNER-TODO.md"  # written by bin/sound_replace.py: the private duplicates to delete in Studio, a duplicate risk, the pieces it could not replace
    if sound_todo.exists():
        sound_items = [l.strip() for l in sound_todo.read_text(encoding="utf-8").splitlines() if l.strip().startswith("- ")]
        if sound_items:
            blocks.append("## Sound re-mix (the owner's friend: too many effects; see daily/SOUND-REMIX.md)\n" + "\n".join(sound_items))
            total += len(sound_items)
    if not DRY:
        body = ["# Owner to-do: written by the supervisor every 10 minutes from the runs; do not edit.",
                "Done with a run? Append its id (one per line) to ~/hermes-run/daily/OWNER-TODO.done and it disappears from here (so does the Instagram item once `instagram-login` is in that file).", ""]
        (DAILY / "OWNER-TODO.md").write_text("\n".join(body + (blocks or ["Nothing open."])) + "\n")
    return total


# ---- reporting --------------------------------------------------------------------------------------------------------------------
def tail_events(n=10):
    p = DAILY / "supervisor.log"
    try:
        lines = p.read_text().splitlines()[-n:]
    except OSError:
        return []
    out = []
    for l in lines:
        try:
            r = json.loads(l)
            extra = {k: v for k, v in r.items() if k not in ("ts", "event", "trace")}
            out.append(f"{ist(parse_iso(r['ts']), '%a %H:%M')}  {r['event']}  {json.dumps(extra, ensure_ascii=False)[:170]}")
        except (ValueError, KeyError, TypeError):
            continue
    return out


def port_up(port):
    rc, out = sh(["ss", "-ltn"])
    return f":{port} " in out


def age_text(path: Path) -> str:
    """how long ago a file was last written: '3.2 h ago' / '5 d ago' / 'missing'"""
    try:
        hours = (time.time() - path.stat().st_mtime) / 3600
    except OSError:
        return "missing"
    return f"{hours:.1f} h ago" if hours < 48 else f"{hours / 24:.0f} d ago"


def learning_status_line() -> str:
    """STATUS.md: the learning loop in one line: the MISTAKES register (rows without a guard are OPEN) and how old the PLAYBOOK is (DAILY-ADDENDUM-learning.md section 3)"""
    try:
        reg = MIST.status_line() if MIST else "register tool missing"
    except Exception as exc:  # noqa: BLE001 - a status line never fails the pass
        reg = f"unreadable ({type(exc).__name__})"
    return f"- learning loop: mistakes: {reg}; PLAYBOOK.md updated {age_text(DAILY / 'PLAYBOOK.md')}"


def results_status_line() -> str:
    """STATUS.md: how the last pieces did against the channel's own baseline (bin/retro.py), where the daily review stands (review-state.json) and how old WEEKLY.md is"""
    try:
        hit = RETRO.hitrate_line() if RETRO else "results tool missing"
    except Exception as exc:  # noqa: BLE001 - a status line never fails the pass
        hit = f"unreadable ({type(exc).__name__})"
    rs = read_json(DAILY / "review-state.json", {}) or {}
    review = "switched off" if review_switched_off() else (rs.get("state") or "not run yet")
    weekly = f"written {age_text(DAILY / 'WEEKLY.md')}" if (DAILY / "WEEKLY.md").exists() else "not written yet"
    return f"- results: {hit}; review: {review}; WEEKLY.md {weekly}"


@guarded("report")
def write_status(g, runs, services, rw, plan, alerts, hk, windows, procs, todo=None, breaking=None):
    now = now_utc()
    rc, table = sh([PY, str(BIN / "next_pair_slots.py"), "--table", "8"])
    lines = [f"# Tool Man daily factory: status ({ist(now, '%a %d %b %Y %H:%M')} IST)", ""]
    if alerts:
        lines += ["## ALERTS", *[f"- {a}" for a in alerts], ""]
    flags = [f for f in ("PAUSE", "STOP") if g[f.lower()]]
    lines += [f"Controls: {', '.join(flags) + ' present' if flags else 'running normally (touch daily/PAUSE to pause, daily/STOP to stop the builders)'}",
              f"Launch decision this pass: {plan[0]} new builder(s): {plan[1]}", ""]
    if todo:
        lines += [f"Owner to-do: {todo} open item(s), see ~/hermes-run/daily/OWNER-TODO.md", ""]
    open_units = ", ".join(f"{'long video' if u.get('long') else u['kind']} {u['day']}" for u in (rw or {}).get("open", [])) or "none"
    lines += ["## Runway (slots are IST; NEW FORMAT from Sat 2 Jan: Tue and Fri (and 2 Jan; Sun while daily/SUNDAY-LONG exists) a long video 20:00 + its Short 22:00 + a Short 16:00; other days a Short 22:00)",
              f"taken ahead: {rw.get('taken_pairs_ahead') if rw else '?'} video days, {rw.get('taken_shorts_ahead') if rw else '?'} Shorts   open (long videos within 5 days, Shorts within {RUNWAY_DAYS}): {open_units}",
              "```", table.strip(), "```", ""]
    lines += ["## Builders"]
    shown = False
    for r in runs:
        st, meta = r["status"], r["meta"]
        state = "DONE" if r["done"] else "FAILED" if r["failed"] else "running"
        if state != "running" and (now - (parse_iso(meta.get("created_utc")) or now)) > timedelta(days=2):
            continue
        shown = True
        win = windows.get(f"pair-{r['id']}")
        alive = bool(win and builder_pid(r["id"], win["pane_pid"], procs))
        act = last_activity(r) if state == "running" else 0
        topic = (st.get("topic") or {}).get("name", "-")
        first = parse_iso(meta.get("first_launch_utc"))
        age = f"{(now - first).total_seconds() / 3600:.1f} h" if first else "-"
        box = f"  box ends {ist(first + timedelta(hours=box_limit_h(r)), '%a %H:%M')} IST ({box_limit_h(r):g} h)" if first and state == "running" else ""
        quiet = f"{(time.time() - act) / 60:.0f} min ago" if act else "-"
        lines.append(f"- {r['id']}  {state}  alive={'yes' if alive else 'no'}  attempt {meta.get('attempt')}  age {age}{box}  stage: {st.get('stage')}  topic: {topic}  last write: {quiet}"
                     + (f"  REASON: {(r['dir'] / 'REASON.txt').read_text().strip()[:140]}" if r["failed"] and (r["dir"] / "REASON.txt").exists() else ""))
    if not shown:
        lines.append("- none")
    lines += ["", "## Scheduled by the factory (newest last)"]
    try:
        pubs = [t for t in json.loads(sh([PY, str(BIN / "topic_claim.py"), "list", "--json"])[1]) if t.get("published")][-8:]
    except ValueError:
        pubs = []
    for t in pubs:
        pub = t["published"]
        video = f"video {pub['video_url']} at {pub.get('video_at')} IST; " if pub.get("video_url") else ""
        lines.append(f"- {t['name']} ({t.get('category')}): {video}Short {pub.get('short_url')} at {pub.get('short_at')} IST")
    if not pubs:
        lines.append("- nothing yet (the first pair is still being built)")
    lines += ["", "## Priority entries (PRIORITY-TOPICS.md) and the breaking lane"]
    try:
        ents = PRIO.read_entries() if PRIO else []
    except Exception:  # noqa: BLE001 - a status page never fails the pass
        ents = []
    for e in ents[-6:]:
        lines.append(f"- {e['id']}  {e['status']}  {e['name']}  [{e['lane']} / {e['format']} / {e['category']}]" + ("  (auto)" if e.get("auto") else ""))
    if not ents:
        lines.append("- no entries")
    tr = read_json(DAILY / "trends.json", {}) or {}
    if tr.get("candidates"):
        top = tr["candidates"][0]
        lines.append(f"- trend scan {str(tr.get('generated_utc', '?'))[:16]}Z{' (stale)' if tr.get('stale') else ''}: top {top.get('repo')} score {top.get('score')}"
                     + (f" BREAKING ({'; '.join(top['breaking'])})" if top.get("breaking") else ""))
    elif tr:
        lines.append(f"- trend scan {str(tr.get('generated_utc', '?'))[:16]}Z found nothing: {'; '.join((tr.get('errors') or [])[:3])}")
    rcq, outq = sh([sys.executable, str(BIN / "topic_claim.py"), "quota"], timeout=20)
    try:
        q = json.loads(outq) if rcq == 0 else None
    except ValueError:
        q = None
    if q:
        lines.append(f"- quotas: claims by lane in the last 24 h {q.get('claims_by_lane_last_24h')}, last 4 videos by format {q.get('last4_videos_by_format')}; the next builder owes "
                     f"{'a TREND topic' if q.get('need_trend') else 'no trend topic'} and {'a TRANSFORMATION video' if q.get('need_transformation') else 'no transformation video'}")
    switches = [n for n in ("PAUSE", "STOP", "NO-BUMP", "NO-TREND-AUTO", "NO-ANALYTICS", "NO-REVIEW", "NO-VIDIQ", "NO-CHORES", "NO-REPLACE") if (DAILY / n).exists()]
    if switches:
        lines.append(f"- kill switches set: {', '.join(switches)}")
    ast = read_json(DAILY / "analytics-state.json", {}) or {}
    last_ok = parse_iso(ast.get("last_ok"))
    lines.append(f"- analytics (daily/ANALYTICS.md, read by the topic stage): " + ("switched off" if os.environ.get("DAILY_NO_ANALYTICS") == "1" or (DAILY / "NO-ANALYTICS").exists() else ast.get("state") or "not run yet")
                 + f"; refreshed daily from {ANALYTICS_AT} IST when no run is uploading; last good refresh {ist(last_ok) + ' IST' if last_ok else 'never'}")
    lines.append(learning_status_line())
    lines.append(results_status_line())
    lines.append(vidiq_status_line())
    lines.append(chores_status_line())
    lines.append(sound_status_line())
    lines.append(channel_status_line())
    live_b = [r for r in runs if run_lane(r) == "breaking" and not (r["done"] or r["failed"])]
    for r in live_b:
        first = parse_iso(r["meta"].get("first_launch_utc"))
        limit = box_limit_h(r)
        lines.append(f"- breaking run {r['id']} for {r['meta'].get('priority_entry')}: stage {r['status'].get('stage')}, age {((now - first).total_seconds() / 3600 if first else 0):.1f} h of {limit:g} h"
                     f" (the box is {BREAKING_TIMEBOX_H:g} h, +{BREAKING_LATE_EXTRA_H:g} h in a late stage or with a render queued, +{BREAKING_UPLOAD_GRACE_H:g} h while uploading, cap {BREAKING_HARD_CAP_H:g} h)"
                     + (f"; ends {ist(first + timedelta(hours=limit), '%a %H:%M')} IST" if first else ""))
    if breaking:
        lines.append(f"- breaking lane waiting: {breaking}")
    try:  # hand-written one-liners (e.g. a channel change): STATUS.md is rewritten every pass, this file keeps them
        notes = [ln for ln in (DAILY / "STATUS-NOTES.md").read_text(encoding="utf-8").splitlines() if ln.strip()]
    except OSError:
        notes = []
    if notes:
        lines += ["", "## Notes (daily/STATUS-NOTES.md, last 5)", *notes[-5:]]
    lines += ["", "## Last events", *[f"- {e}" for e in tail_events(10)], ""]
    lines += ["## Machine", f"MemAvailable {g['mem_gb']} GB (min {MIN_MEM_GB:g}), disk free {g['disk_gb']} GB (min {g['min_disk_gb']:g}{' while renders are queued' if g['min_disk_gb'] > MIN_DISK_GB else ''}), load {g['load1']}",
              f"services: {json.dumps(services)}; Tailgate :5173 {'up' if port_up(5173) else 'DOWN'}, :8000 {'up' if port_up(8000) else 'DOWN'}; "
              f"tmux sessions tailgate/beekeeper {'up' if tmux('has-session', '-t', 'tailgate')[0] == 0 else 'n/a'}/{'up' if tmux('has-session', '-t', 'beekeeper')[0] == 0 else 'n/a'}",
              f"housekeeping: {json.dumps(hk)}", "", f"errors this pass: {ERRORS or 'none'}"]
    if DRY:
        print("\n".join(lines))
        return
    (DAILY / "STATUS.md").write_text("\n".join(lines) + "\n")
    write_json(DAILY / "heartbeat.json", {"ts": iso(now), "pid": os.getpid(), "runs_active": sum(1 for r in runs if not (r["done"] or r["failed"])),
                                          "taken_pairs_ahead": (rw or {}).get("taken_pairs_ahead"), "mem_gb": g["mem_gb"], "disk_gb": g["disk_gb"], "errors": ERRORS,
                                          "last_no_launch": plan[1] if plan[0] == 0 else None, "last_breaking_block": breaking})


# ---- main -------------------------------------------------------------------------------------------------------------------------
def main():
    global DRY
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--once", action="store_true")
    ap.add_argument("--force-launch", type=int, default=0)
    ap.add_argument("--no-housekeeping", action="store_true")
    a = ap.parse_args()
    DRY = a.dry_run
    DAILY.mkdir(parents=True, exist_ok=True)
    RUNS.mkdir(parents=True, exist_ok=True)
    lockf = open(DAILY / ".supervisor.run.lock", "a+")
    try:
        fcntl.flock(lockf, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        print("another supervisor pass is running; exiting")
        return 0
    g = guards()
    services = ensure_services() or {}
    windows = tmux_windows()
    procs = proc_table()
    active = handle_runs(g, windows, procs) or []
    janitor(windows, procs)
    if g["mem_gb"] < LOW_MEM_GB:  # below 5 GB: idle helper windows go first (never the owner's agents, never a pair-* builder)
        log_event("low_memory", mem_gb=g["mem_gb"])
        janitor(windows, procs, limit_h=LOW_MEM_IDLE_MIN / 60)
    runs = list_runs()
    box_guard(runs)  # a normal run that is close to the end of its time-box must not starve behind the breaking lane in the render queue
    alerts = alerts_state(g, runs)
    write_alerts(alerts)
    prev = read_json(DAILY / "heartbeat.json", {}) or {}
    trend_phase(runs)  # may append an auto-priority entry that the breaking lane below launches in the same pass
    blocked = breaking_lane(g, runs)
    if blocked and prev.get("last_breaking_block") != blocked:
        log_event("breaking_blocked", why=blocked)
    runs = list_runs()
    windows = tmux_windows()
    active = [r for r in runs if not (r["done"] or r["failed"])]  # with a breaking run launched just above, so it is not doubled
    plan = (0, "error", [])
    rw = None
    try:
        rw = runway()
        plan = launch_plan(g, active, alerts, force=a.force_launch)
    except Exception as exc:  # noqa: BLE001
        ERRORS.append(f"launch_plan: {exc}")
        log_event("error", phase="launch_plan", error=str(exc))
    if plan[0] > 0:
        log_event("launch_decision", n=plan[0], why=plan[1], mem_gb=g["mem_gb"], disk_gb=g["disk_gb"])
        launch_new(plan[2], g)
        windows = tmux_windows()
        runs = list_runs()
    elif prev.get("last_no_launch") != plan[1]:
        log_event("no_launch", why=plan[1])
    hk = {"skipped": True}
    if not a.no_housekeeping:
        hk = housekeeping() or {"error": True}
        if hk.get("tiers"):  # the disk-pressure cleanup ran: bring the disk alerts and the Machine line up to date with what is free now
            g["disk_gb"] = round(disk_free_gb(), 1)
            g["disk_ok"] = g["disk_gb"] >= g["min_disk_gb"]
            fresh = alerts_state(g, runs)
            if fresh != alerts:
                alerts = fresh
                write_alerts(alerts)
        hk.pop("disk_top", None)  # it is in daily/disk-top.json and ALERT.md; the status line stays short
    chores_phase(g, runs)  # the Studio chores of a public piece (pinned comment, the Short's Related video): ONE piece per pass, never while a run uploads; guarded; before the daily digest so a slot's chores come first
    analytics_phase(g, runs)  # after the launch decisions and housekeeping: a slow digest never delays a builder; its state is in daily/analytics-state.json
    review_phase()  # the learning loop: from 15:00 IST the retros, daily/REVIEW-DUE and one line to the main agent's window; guarded, after everything that launches or watches builders
    weekly_phase()  # Mondays from 09:00 IST: daily/WEEKLY.md
    vidiq_phase()  # Mondays from 06:30 IST: the weekly vidIQ trend radar (one 5-credit call, silent without a key or credits)
    todo = owner_todo(runs)
    write_status(g, runs, services, rw, plan, alerts, hk, windows, proc_table(), todo, blocked)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except SystemExit:
        raise
    except Exception:  # noqa: BLE001 - the supervisor must never crash cron
        try:
            DAILY.mkdir(parents=True, exist_ok=True)
            with open(DAILY / "supervisor.log", "a") as f:
                f.write(json.dumps({"ts": iso(now_utc()), "event": "fatal", "trace": traceback.format_exc()[-2000:]}) + "\n")
        except OSError:
            pass
        sys.exit(0)
