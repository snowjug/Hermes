"""Tests for the graceful preemption of bin/rq: a more urgent job waits for the parts that are rendering, nothing in flight is lost.
The daemon runs for real, with HOME in a throw-away directory and a fake render-node.mjs that works in "parts" and honours the .drain file the way the real one does:
python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import json, os, shutil, subprocess, sys, tempfile, time, unittest
from pathlib import Path

BIN = Path(__file__).resolve().parents[2] / "bin"
RQ = Path(os.environ.get("DAILY_TEST_RQ") or (BIN / "rq"))  # DAILY_TEST_RQ: test a working copy of rq before it replaces the live file
FAKE_RENDER = r"""
import { existsSync, mkdirSync, writeFileSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const kit = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ep = process.env.EPISODE;
const cfg = JSON.parse(readFileSync(path.join(kit, 'episodes', ep, 'fake.json'), 'utf8'));
const out = path.join(kit, 'episodes', ep, 'out'), dir = path.join(out, 'picture_parts');
mkdirSync(dir, { recursive: true });
const have = () => readdirSync(dir).filter((n) => /^part_\d+\.mp4$/.test(n)).length;
const before = have();
writeFileSync(path.join(out, 'argv.log'), process.argv.slice(2).join(' ') + '\n', { flag: 'a' });
if (cfg.crash_early) process.exit(1);  // dies before the real render-node would delete the --redo parts
console.log(`episode ${ep}: ${cfg.parts} parts (${before} done already), source hash 0123`);
while (have() < cfg.parts) {
  if (!cfg.ignore_drain && existsSync(path.join(dir, '.drain'))) {
    console.log(`drain: stopped with ${cfg.parts - have()} of ${cfg.parts} parts still to render`);
    process.exit(75);
  }
  await new Promise((r) => setTimeout(r, cfg.ms)); // the part that is rendering always finishes
  const k = have();
  writeFileSync(path.join(dir, `part_${String(k).padStart(3, '0')}.mp4`), 'x');
  console.log(`part ${k} (frames 0-1) done by worker 0 in 1s; ${have() - before}/${cfg.parts - before} parts, 1.00 fps overall, eta 1 min`);
}
writeFileSync(path.join(out, 'picture.mp4'), 'x');
console.log(`joined ${cfg.parts} parts`);
process.exit(0);
"""


@unittest.skipUnless(shutil.which("node") and shutil.which("taskset"), "node and taskset are needed")
class DrainTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.kit = self.home / "hermes-run/Hermes/Motion_as_kit"
        (self.kit / "app/scripts").mkdir(parents=True)
        (self.kit / "app/scripts/render-node.mjs").write_text(FAKE_RENDER)
        (self.home / "hermes-run/queue").mkdir(parents=True)
        self.config()
        self.env = dict({k: v for k, v in os.environ.items() if k not in ("PAIR_RUNID", "PAIR_LANE")}, HOME=str(self.home), RQ_POLL_S="0.3")
        self.daemon_log = self.home / "daemon.log"
        self.daemon = None

    def tearDown(self):
        if self.daemon:
            self.daemon.terminate()
            self.daemon.wait(timeout=10)
            self.daemon_fh.close()
        time.sleep(0.3)
        self.tmp.cleanup()

    def config(self, **c):  # no memory wait unless a test asks for it: the machine's free memory is not under test
        (self.home / "hermes-run/queue/config.json").write_text(json.dumps({"min_start_gb": 0, **c}))

    def episode(self, ep, parts=3, ms=2000, ignore_drain=False, crash_early=False):
        d = self.kit / "episodes" / ep
        d.mkdir(parents=True)
        (d / "episode.json").write_text("{}")
        (d / "fake.json").write_text(json.dumps({"parts": parts, "ms": ms, "ignore_drain": ignore_drain, "crash_early": crash_early}))

    def starts(self, ep):
        return (self.kit / "episodes" / ep / "out/argv.log").read_text().splitlines()

    def rq(self, *args):
        p = subprocess.run([sys.executable, str(RQ), *args], capture_output=True, text=True, env=self.env)
        self.assertEqual(p.returncode, 0, p.stdout + p.stderr)

    def start_daemon(self):
        self.daemon_fh = open(self.daemon_log, "w")
        self.daemon = subprocess.Popen([sys.executable, str(RQ), "daemon"], env=self.env, stdout=self.daemon_fh, stderr=subprocess.STDOUT)

    def job(self, ep):
        return json.loads((self.home / "hermes-run/queue/jobs" / f"{ep}.json").read_text())

    def parts(self, ep):
        d = self.kit / "episodes" / ep / "out/picture_parts"
        return len(list(d.glob("part_*.mp4"))) if d.is_dir() else 0

    def log(self):
        return self.daemon_log.read_text()

    def wait(self, what, cond, timeout=40):
        end = time.time() + timeout
        while time.time() < end:
            try:
                if cond():
                    return
            except (OSError, ValueError):
                pass
            time.sleep(0.1)
        self.fail(f"timed out waiting for {what}\n--- daemon log\n{self.log()[-1500:]}")

    def test_a_drained_redo_job_resumes_without_deleting_its_new_parts(self):
        self.episode("ep-low", parts=3, ms=1500)
        self.episode("ep-high", parts=1, ms=200)
        self.start_daemon()
        self.rq("add", "ep-low", "--prio", "50", "--adopt", "--redo", "0-1")
        self.wait("the first part of ep-low", lambda: self.parts("ep-low") >= 1)
        self.rq("add", "ep-high", "--prio", "29")
        self.wait("both jobs done", lambda: self.job("ep-low")["status"] == "done" and self.job("ep-high")["status"] == "done", 60)
        first, second = self.starts("ep-low")
        self.assertIn("--redo 0-1", first)
        self.assertNotIn("--redo", second)  # MISTAKES M58
        self.assertNotIn("redo", self.job("ep-low")["args"])

    def test_a_render_that_dies_before_it_deleted_anything_keeps_its_redo(self):
        self.episode("ep-low", crash_early=True)
        self.start_daemon()
        self.rq("add", "ep-low", "--redo", "0-1")
        self.wait("three failed attempts", lambda: self.job("ep-low")["status"] == "failed", 30)
        self.assertEqual(len(self.starts("ep-low")), 3)
        self.assertTrue(all("--redo 0-1" in s for s in self.starts("ep-low")))

    def test_a_more_urgent_job_waits_for_the_running_part_and_nothing_in_flight_is_lost(self):
        self.episode("ep-low")
        self.episode("ep-high")
        self.start_daemon()
        self.rq("add", "ep-low", "--prio", "50")
        self.wait("the first part of ep-low", lambda: self.parts("ep-low") >= 1)
        self.rq("add", "ep-high", "--prio", "29")  # the part that is rendering now takes 2 s
        self.wait("ep-low drained", lambda: "DRAINED ep-low" in self.log())
        self.assertEqual(self.parts("ep-low"), 2)  # the first part, plus the one that was rendering when the request came: it finished first
        self.assertEqual(self.job("ep-low")["status"], "queued")
        self.assertIn("preempted", self.job("ep-low")["note"])
        self.assertNotIn("stopped render", self.log())  # nobody was killed
        self.assertFalse((self.kit / "episodes/ep-low/out/picture_parts/.drain").exists())
        self.wait("both jobs done", lambda: self.job("ep-low")["status"] == "done" and self.job("ep-high")["status"] == "done", 60)
        self.assertTrue((self.kit / "episodes/ep-low/out/picture.mp4").exists())
        low_log = (self.home / "hermes-run/logs/rq/ep-low.log").read_text()
        self.assertIn("(2 done already)", low_log)  # it resumed from its finished parts
        self.assertLess(self.log().index("START ep-high"), self.log().rindex("START ep-low"))  # the urgent job really went first

    def test_a_render_waits_while_memory_is_short(self):
        self.config(min_start_gb=100000)
        self.episode("ep-low", parts=1, ms=100)
        self.start_daemon()
        self.rq("add", "ep-low")
        self.wait("the daemon to say it waits", lambda: "WAIT ep-low" in self.log(), 20)
        self.assertEqual(self.job("ep-low")["status"], "queued")
        self.config()
        self.wait("ep-low done", lambda: self.job("ep-low")["status"] == "done", 30)

    def test_a_render_that_ignores_the_request_is_killed_after_the_timeout(self):
        self.config(drain_max_min=0.05)  # 3 s
        self.episode("ep-low", parts=30, ms=1000, ignore_drain=True)
        self.episode("ep-high", parts=1, ms=500)
        self.start_daemon()
        self.rq("add", "ep-low", "--prio", "50")
        self.wait("the first part of ep-low", lambda: self.parts("ep-low") >= 1)
        self.rq("add", "ep-high", "--prio", "29")
        self.wait("the timeout kill", lambda: "took over 0.05 min, preempted by ep-high" in self.log(), 30)
        self.wait("ep-high done", lambda: self.job("ep-high")["status"] == "done")
        self.assertIn("DRAIN ep-low", self.log())

    def test_withdrawing_the_urgent_job_lets_the_render_carry_on(self):
        self.episode("ep-low", parts=3, ms=2500)
        self.episode("ep-high")
        self.start_daemon()
        self.rq("add", "ep-low", "--prio", "50")
        self.wait("the first part of ep-low", lambda: self.parts("ep-low") >= 1)
        self.rq("add", "ep-high", "--prio", "29")
        self.rq("hold", "ep-high")  # the urgent job is held again before the part that is rendering is finished
        self.wait("ep-low done", lambda: self.job("ep-low")["status"] == "done", 30)
        self.assertNotIn("DRAINED ep-low", self.log())
        self.assertEqual(self.job("ep-high")["status"], "held")

    def test_a_restarted_daemon_adopts_the_running_render_and_can_still_drain_it(self):
        self.episode("ep-low", parts=4, ms=2000)
        self.episode("ep-high", parts=1, ms=500)
        self.start_daemon()
        self.rq("add", "ep-low", "--prio", "50")
        self.wait("the first part of ep-low", lambda: self.parts("ep-low") >= 1)
        self.daemon.terminate()  # a new rq is deployed: the render lives on in its own session
        self.daemon.wait(timeout=10)
        self.daemon_fh.close()
        self.start_daemon()
        self.wait("the render is adopted", lambda: "ADOPTED running render ep-low" in self.log())
        self.rq("add", "ep-high", "--prio", "29")
        self.wait("ep-low drained by the new daemon", lambda: "DRAINED ep-low" in self.log())
        self.assertEqual((self.job("ep-low")["status"], self.parts("ep-low") >= 2), ("queued", True))
        self.wait("both jobs done", lambda: self.job("ep-low")["status"] == "done" and self.job("ep-high")["status"] == "done", 60)


if __name__ == "__main__":
    unittest.main()
