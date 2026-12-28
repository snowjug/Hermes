"""bin/gitlock signs every commit: the co-author and, inside an agent, its Copilot session (MISTAKES M71), once."""
import os, shutil, subprocess, sys, tempfile, unittest
from pathlib import Path

BIN = Path(__file__).resolve().parents[2] / "bin"
GITLOCK = Path(os.environ.get("DAILY_TEST_GITLOCK") or (BIN / "gitlock"))


class TrailerTests(unittest.TestCase):
    def commit(self, home, repo, name, message=None, **env):
        (repo / name).write_text(name)
        base = {k: v for k, v in os.environ.items() if k not in ("GITLOCK_TRAILERS", "COPILOT_AGENT_SESSION_ID", "PAIR_RUNID", "DAILY_HOME", "GITLOCK_REPO")}
        r = subprocess.run([sys.executable, str(home / "bin/gitlock"), "commit", "-m", message or name, "--", name], capture_output=True, text=True, env={**base, "HOME": str(home), "GITLOCK_BRANCH": "daily", **env})
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        return subprocess.run(["git", "-C", str(repo), "log", "-1", "--format=%B"], capture_output=True, text=True, check=True).stdout

    def test_the_session_is_added_when_the_caller_gives_none_and_never_twice(self):
        with tempfile.TemporaryDirectory() as tmp:
            home = Path(tmp) / "home"
            repo = home / "hermes-run/Hermes"
            (home / "bin").mkdir(parents=True)
            repo.mkdir(parents=True)
            shutil.copy2(GITLOCK, home / "bin/gitlock")
            for args in (["init", "-q", "-b", "daily"], ["config", "user.email", "t@example.com"], ["config", "user.name", "t"], ["commit", "-q", "--allow-empty", "-m", "start"]):
                subprocess.run(["git", "-C", str(repo), *args], check=True)
            msg = self.commit(home, repo, "a.txt", COPILOT_AGENT_SESSION_ID="abc-123")
            self.assertIn("Copilot-Session: abc-123", msg)
            self.assertIn("Co-authored-by: Copilot", msg)
            msg = self.commit(home, repo, "b.txt", COPILOT_AGENT_SESSION_ID="abc-123", GITLOCK_TRAILERS="Copilot-Session: given-9")
            self.assertEqual([l for l in msg.splitlines() if l.startswith("Copilot-Session:")], ["Copilot-Session: given-9"])
            self.assertNotIn("Copilot-Session", self.commit(home, repo, "c.txt"))
            own = "d\n\nCo-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>\nCopilot-Session: mine-1"
            msg = self.commit(home, repo, "d.txt", message=own, COPILOT_AGENT_SESSION_ID="abc-123", PAIR_RUNID="r7").strip()
            self.assertEqual(msg.count("Co-authored-by: Copilot"), 1, msg)
            self.assertEqual(msg.split("\n\n")[-1].splitlines()[1:], ["Copilot-Session: mine-1", "Run-Id: r7"], msg)


if __name__ == "__main__":
    unittest.main()
