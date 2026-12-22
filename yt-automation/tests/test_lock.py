"""The robot's lock can be waited for: a try-and-skip is starved while another job queues for the same lock."""
import subprocess
import sys
import time

import pytest

from ytauto.pipeline import AlreadyRunning, single_instance

pytestmark = pytest.mark.skipif(sys.platform == "win32", reason="flock")

HOLD = "import fcntl, sys, time; f = open(sys.argv[1], 'a+'); fcntl.flock(f, fcntl.LOCK_EX); print('held', flush=True); time.sleep(float(sys.argv[2]))"


def holder(lock, seconds):
    p = subprocess.Popen([sys.executable, "-c", HOLD, str(lock), str(seconds)], stdout=subprocess.PIPE, text=True)
    assert p.stdout.readline().strip() == "held"
    return p


def test_busy_is_refused_at_once_without_a_wait(tmp_path, monkeypatch):
    monkeypatch.delenv("YTAUTO_LOCK_WAIT_S", raising=False)
    p = holder(tmp_path / "l", 5)
    try:
        started = time.monotonic()
        with pytest.raises(AlreadyRunning):
            with single_instance(tmp_path / "l"):
                pass
        assert time.monotonic() - started < 1
    finally:
        p.kill()
        p.wait()


def test_a_waiter_gets_the_lock_when_it_is_released_and_gives_up_after_the_limit(tmp_path, monkeypatch):
    p = holder(tmp_path / "l", 1.5)
    monkeypatch.setenv("YTAUTO_LOCK_WAIT_S", "20")
    started = time.monotonic()
    with single_instance(tmp_path / "l"):
        assert time.monotonic() - started > 1
    p.wait()
    p = holder(tmp_path / "l", 5)
    try:
        with pytest.raises(AlreadyRunning):
            with single_instance(tmp_path / "l", wait_s=0.5):
                pass
    finally:
        p.kill()
        p.wait()
