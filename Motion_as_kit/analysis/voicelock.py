"""The machine-wide voice lock, ~/.voice.lock: one TTS / alignment / bake-off job at a time on this shared VM, for every agent (lead, 29 Dec, after
earlyoom killed voice jobs when two models ran at once).

    import voicelock
    voicelock.acquire()        # blocks until the lock is ours (a line a minute says who has it); held until the process exits

tts_kokoro.py, align_vo.py, bakeoff.py and tts_chatterbox.py call it. A process that already runs under the lock does not take it again (that would wait
for itself for ever): it has the lock file open on the description that holds the flock (/proc/self/fdinfo says so) when it was started by
`flock ~/.voice.lock <command>`, by voice_chain.sh or by another job of this kind, so wrapping any of them in flock is harmless.
VOICE_LOCK=0 turns the lock off; $TTS_LOCK moves the file. acquire() also raises the process's niceness to 10 (never lowers it); pin("4-6")
restricts the process to those cores.
"""
import os, time
from pathlib import Path

try:
    import fcntl
except ImportError:  # Windows: no flock, so no lock (the helper does nothing there)
    fcntl = None

LOCK = Path(os.environ.get("TTS_LOCK", "~/.voice.lock")).expanduser()
_fd = None


def holder_pid(lock: Path = LOCK):
    """PID that took the flock on the file (/proc/locks lists the holder first, the waiters after it with '->'), or None. For messages only."""
    try:
        ino = os.stat(lock).st_ino
        with open("/proc/locks", encoding="utf-8") as f:
            for ln in f:
                p = ln.split()
                if len(p) >= 6 and p[1] == "FLOCK" and p[5].endswith(f":{ino}"):
                    return int(p[4])
    except (OSError, ValueError):
        pass
    return None


def inherited(lock: Path = LOCK) -> bool:
    """True when one of this process's open files is the lock file on a description that holds the flock (inherited from flock(1), a shell's
    `9>lock` redirection or a parent that took it): the lock is ours already."""
    try:
        ino = os.stat(lock).st_ino
        fds = list(Path("/proc/self/fdinfo").iterdir())
    except OSError:
        return False
    for f in fds:
        try:
            lines = f.read_text().splitlines()
        except OSError:
            continue
        if any(ln.startswith("lock:") and "->" not in ln and "FLOCK" in ln and f":{ino} " in ln for ln in lines):
            return True
    return False


def describe(pid) -> str:
    try:
        return f"pid {pid}: " + Path(f"/proc/{pid}/cmdline").read_bytes().replace(b"\0", b" ").decode(errors="replace").strip()[:110]
    except OSError:
        return f"pid {pid}"


def _say(msg: str) -> None:
    print(msg, flush=True)


class _Timeout(Exception):
    pass


def acquire(wait: float = 21600.0, log=_say, lock: Path = LOCK) -> bool:
    """Take the lock; True if it was taken now, False when it is not needed (off, already ours, or an ancestor holds it). Always at nice >= 10."""
    global _fd
    try:
        os.setpriority(os.PRIO_PROCESS, 0, max(10, os.getpriority(os.PRIO_PROCESS, 0)))
    except (AttributeError, OSError):
        pass
    if fcntl is None or os.environ.get("VOICE_LOCK") == "0" or _fd is not None or inherited(lock):
        return False
    lock.parent.mkdir(parents=True, exist_ok=True)
    fd = os.open(lock, os.O_RDWR | os.O_CREAT, 0o666)
    t0 = time.time()
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        log(f"voicelock: waiting for the TTS lock, held by {describe(holder_pid(lock))}")
        _block(fd, wait, t0, log, lock)
    _fd = fd
    if time.time() - t0 > 1:
        log(f"voicelock: got the TTS lock after {time.time() - t0:.0f} s")
    return True


def _block(fd: int, wait: float, t0: float, log, lock: Path) -> None:
    """Wait in a blocking flock (a polling loop would starve behind the processes already blocked in the queue), woken every minute for a message."""
    import signal

    def tick(signum, frame):
        left = wait - (time.time() - t0)
        if left <= 0:
            raise _Timeout()
        log(f"voicelock: still waiting for the TTS lock, held by {describe(holder_pid(lock))} ({time.time() - t0:.0f} s so far)")
        signal.setitimer(signal.ITIMER_REAL, min(60.0, left + 0.05))

    try:
        old = signal.signal(signal.SIGALRM, tick)
    except ValueError:  # not the main thread: poll instead
        while True:
            try:
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
                return
            except BlockingIOError:
                if time.time() - t0 > wait:
                    raise SystemExit(f"voicelock: could not get {lock} in {wait:.0f} s")
                time.sleep(1)
    signal.setitimer(signal.ITIMER_REAL, min(60.0, wait + 0.05))
    try:
        fcntl.flock(fd, fcntl.LOCK_EX)
    except _Timeout:
        raise SystemExit(f"voicelock: could not get {lock} in {wait:.0f} s (held by {describe(holder_pid(lock))})")
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
        signal.signal(signal.SIGALRM, old)


def release() -> None:
    """Give the lock back (a long job that can pause between steps, like bakeoff.py, lets other voice jobs in between its reads)."""
    global _fd
    if _fd is not None:
        os.close(_fd)
        _fd = None


def pin(cores: str) -> None:
    """Restrict this process (and the threads it starts later) to cores like '4-6' or '0,2-3'; ignored when the machine has fewer cores (or is not Linux)."""
    if not hasattr(os, "sched_setaffinity"):
        return
    want = set()
    for part in cores.split(","):
        a, _, b = part.partition("-")
        want |= set(range(int(a), int(b or a) + 1))
    have = os.sched_getaffinity(0)
    if want and want <= set(range(os.cpu_count() or 1)):
        os.sched_setaffinity(0, want & have or have)
