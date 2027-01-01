"""The study of 23 Dec in the pipeline: voice_chain.sh keeps the loop chain of new Shorts, recent_looks.py counts kinetic Shorts, yt_suggest.py reads YouTube's suggestions."""
import fcntl, importlib.util, json, os, shutil, subprocess, sys, tempfile, time, unittest
from pathlib import Path

HOME = Path.home() / "hermes-run"
BIN = HOME / "bin"
VOICE_CHAIN = Path(os.environ.get("DAILY_TEST_VOICE_CHAIN") or BIN / "voice_chain.sh")
RECENT_LOOKS = Path(os.environ.get("DAILY_TEST_RECENT_LOOKS") or BIN / "recent_looks.py")
LOOPCHECK = HOME / "Hermes/Motion_as_kit/analysis/loopcheck.py"

CHAIN = [{"text": "Why is your phone still in your hand?", "opens": ["how"]},
         {"text": "Put its screen on your computer.", "closes": ["how~"], "opens": ["tool"]},
         {"text": "The free tool is scrcpy.", "closes": ["tool"], "opens": ["app"]},
         {"text": "No app and no root on the phone, so you type and drag files.", "closes": ["app"], "opens": ["catch"]},
         {"text": "The catch: Android only, with USB debugging switched on first.", "closes": ["catch", "how"]}]


class LoopGateTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        home = Path(self.tmp.name)
        kit = home / "hermes-run/Hermes/Motion_as_kit"
        (kit / "analysis").mkdir(parents=True)
        shutil.copy2(LOOPCHECK, kit / "analysis/loopcheck.py")
        py = home / "hermes-run/venv-media/bin/python"  # the loop check really runs, the voice steps only say their names
        py.parent.mkdir(parents=True)
        py.write_text(f'#!/bin/sh\ncase "$1" in *loopcheck.py) exec {sys.executable} "$@";; esac\necho "fake $1"\n')
        py.chmod(0o755)
        self.home, self.kit = home, kit

    def tearDown(self):
        self.tmp.cleanup()

    def episode(self, name, lines):
        d = self.kit / "episodes" / name
        d.mkdir(parents=True)
        (d / "script.json").write_text(json.dumps({"lines": lines}))

    def chain(self, ep, run):
        env = {**os.environ, "HOME": str(self.home), "PAIR_RUNID": run}
        return subprocess.run(["bash", str(VOICE_CHAIN), ep], capture_output=True, text=True, env=env, timeout=120)

    def test_a_new_short_needs_a_passing_chain_and_an_older_run_or_a_video_does_not(self):
        bare = [{"text": l["text"]} for l in CHAIN]
        for name, lines in (("2026-12-24-a-short", bare), ("2026-12-24-b-short", CHAIN), ("2026-12-24-a", bare)):
            self.episode(name, lines)
        r = self.chain("2026-12-24-a-short", "r20261224-0910-1")
        self.assertEqual(r.returncode, 1, r.stdout)
        self.assertIn("NOT voiced", r.stdout)
        self.assertNotIn("fake", r.stdout)
        for ep, run in (("2026-12-24-b-short", "r20261224-0910-1"), ("2026-12-24-a-short", "r20261223-1400-1"), ("2026-12-24-a", "r20261224-0910-1")):
            r = self.chain(ep, run)
            self.assertEqual(r.returncode, 0, ep + r.stdout)
            self.assertIn("fake analysis/tts_kokoro.py", r.stdout)

    def test_a_chatterbox_voice_never_waits_for_memory_under_the_shared_lock(self):
        self.episode("2026-12-24-c", [{"text": "Hi."}])
        (self.kit / "episodes/2026-12-24-c/episode.json").write_text(json.dumps({"voice": {"engine": "chatterbox"}}))
        meminfo, lock, out = self.home / "meminfo", self.home / ".voice.lock", self.home / "out.log"

        def memory(gb):
            (self.home / "meminfo.new").write_text(f"MemAvailable: {gb * 1048576} kB\n")
            os.replace(self.home / "meminfo.new", meminfo)

        def lock_is_free():
            with open(lock, "a") as f:
                try:
                    fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
                except BlockingIOError:
                    return False
                return True

        memory(1)
        env = {**os.environ, "HOME": str(self.home), "VOICE_MEMINFO": str(meminfo), "VOICE_MEM_POLL_S": "0.2"}
        with open(out, "w") as log:
            p = subprocess.Popen(["bash", str(VOICE_CHAIN), "2026-12-24-c"], stdout=log, stderr=subprocess.STDOUT, env=env)
            try:
                time.sleep(1.5)
                self.assertTrue(lock_is_free(), "memory is short: it waits without the lock")
                with open(lock, "a") as held:  # memory is back, but another job has the lock
                    fcntl.flock(held, fcntl.LOCK_EX)
                    memory(8)
                    time.sleep(1.5)
                    memory(1)  # short again by the time our turn comes
                time.sleep(1.5)
                self.assertTrue(lock_is_free(), "memory is short: the lock is given back")
                self.assertIsNone(p.poll())
                self.assertNotIn("fake analysis/tts_kokoro.py", out.read_text())
                memory(8)
                self.assertEqual(p.wait(timeout=60), 0, out.read_text())
            finally:
                p.kill()
        self.assertIn("the lock is given back", out.read_text())
        self.assertIn("fake analysis/tts_kokoro.py", out.read_text())
        memory(1)  # wrapped in flock the lock cannot be given back, so it stops at once instead of waiting
        r = subprocess.run(["flock", str(lock), "bash", str(VOICE_CHAIN), "2026-12-24-c"], capture_output=True, text=True, env=env, timeout=60)
        self.assertEqual(r.returncode, 1, r.stdout)
        self.assertNotIn("fake analysis/tts_kokoro.py", r.stdout)

    def test_a_carried_chain_that_breaks_is_refused_even_without_a_run(self):
        self.episode("x-short", [CHAIN[0], {"text": "Nothing happens here at all."}, CHAIN[-1]])
        r = self.chain("x-short", "")
        self.assertEqual(r.returncode, 1, r.stdout)

    def test_a_long_voice_is_sliced_under_the_shared_lock_and_a_killed_one_is_tried_again(self):
        self.episode("2026-12-24-d", [{"text": "Hi."}])
        codes = self.home / "codes"
        codes.write_text("75\n143\n")  # a slice is done, then the next run is killed for memory, then it finishes
        py = self.home / "hermes-run/venv-media/bin/python"
        py.write_text(f'#!/bin/sh\necho "fake $1"\ncase "$1" in *tts_kokoro.py) c=$(head -n 1 "{codes}"); sed -i 1d "{codes}"; exit ${{c:-0}};; esac\n')
        fakebin = self.home / "fakebin"
        fakebin.mkdir()
        (fakebin / "sleep").write_text("#!/bin/sh\n")
        (fakebin / "sleep").chmod(0o755)
        env = {**os.environ, "HOME": str(self.home), "PATH": f"{fakebin}:{os.environ['PATH']}"}
        r = subprocess.run(["bash", str(VOICE_CHAIN), "2026-12-24-d"], capture_output=True, text=True, env=env, timeout=120)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(r.stdout.count("fake analysis/tts_kokoro.py"), 3)
        self.assertEqual(r.stdout.count("fake analysis/audio_vo.py"), 1)  # only the finished voice is mastered
        self.assertTrue((self.home / ".voice.lock").exists())

    def test_a_voice_job_waits_its_turn_for_the_shared_lock(self):
        self.episode("2026-12-24-e", [{"text": "Hi."}])
        lock = self.home / ".voice.lock"
        with open(lock, "w") as held:
            fcntl.flock(held, fcntl.LOCK_EX)
            p = subprocess.Popen(["bash", str(VOICE_CHAIN), "2026-12-24-e"], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, env={**os.environ, "HOME": str(self.home)})
            time.sleep(2)
            self.assertIsNone(p.poll(), "it must wait while another job holds the lock")
        out, _ = p.communicate(timeout=60)  # released: it runs (and leaves no process holding the pipe)
        self.assertEqual(p.returncode, 0, out)
        self.assertIn("fake analysis/tts_kokoro.py", out)


class RecentLooksTests(unittest.TestCase):
    def test_the_last_three_shorts_are_counted_for_the_kinetic_style(self):
        with tempfile.TemporaryDirectory() as tmp:
            eps = Path(tmp) / "Hermes/Motion_as_kit/episodes"
            for name, imports in (("0000-kinetic-sample-short", "kinetic"), ("2026-12-22-a-short", "_stage"), ("2026-12-23-b-short", "kinetic"), ("2026-12-23-b", "kinetic")):
                (eps / name / "scenes").mkdir(parents=True)
                (eps / name / "episode.json").write_text("{}")
                (eps / name / "scenes/main.ts").write_text(f"import {{ x }} from '@kit/{imports if imports != 'kinetic' else '_kinetic'}';\n")
            r = subprocess.run([sys.executable, str(RECENT_LOOKS)], capture_output=True, text=True, env={**os.environ, "DAILY_HOME": tmp}, timeout=60)
            self.assertIn("KINETIC: 1 of the last 2 Shorts used it (2026-12-23-b-short)", r.stdout, r.stdout + r.stderr)


class SuggestTests(unittest.TestCase):
    def test_suggestions_are_listed_and_a_dead_network_is_not_fatal(self):
        spec = importlib.util.spec_from_file_location("yt_suggest_under_test", BIN / "yt_suggest.py")
        S = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(S)
        self.assertEqual(S.parse('["scrcpy",["scrcpy","scrcpy tutorial"],[],{}]'), ["scrcpy", "scrcpy tutorial"])

        def dead(*a, **k):
            raise OSError("no network")
        real, S.urllib.request.urlopen = S.urllib.request.urlopen, dead
        try:
            self.assertEqual(S.main(["scrcpy"]), 1)
        finally:
            S.urllib.request.urlopen = real


class KineticKitTests(unittest.TestCase):
    """app/src/scenes/_kinetic.ts: a Short's loop tail runs the stage on negative time (M163: Nut huge and upside down)."""
    APP = Path(__file__).resolve().parents[2] / "Hermes/Motion_as_kit/app"

    @unittest.skipUnless(shutil.which("node") and (APP / "node_modules/rolldown").exists(), "node and the app's rolldown (vite's transpiler)")
    def test_the_beat_bounce_stays_small_before_time_zero(self):
        line = next(x for x in (self.APP / "src/scenes/_kinetic.ts").read_text(encoding="utf-8").splitlines() if x.startswith("export const bounce"))
        js = ("const code = require('rolldown/utils').transformSync('k.ts', %s).code.replace(/^export /, ''); const bounce = new Function(code + '; return bounce;')();"
              "console.log(JSON.stringify([-3.1, -0.05, 0.2].map((t) => bounce(t).sy)))") % json.dumps(line)
        r = subprocess.run(["node", "-e", js], cwd=self.APP, capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr)
        for sy in json.loads(r.stdout):
            self.assertTrue(0.9 < sy <= 1.0, r.stdout)


if __name__ == "__main__":
    unittest.main()
