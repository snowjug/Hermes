"""bin/replace_pairs.sh: the driver of Phase 2 of the sound re-mix (DAILY-ADDENDUM-sound.md R8) against a fake bin/sound_replace.py in a throw-away home.
It runs the pairs in order, waits only for the 8-uploads-in-24-h limit, stops on any other stop, honours daily/NO-REPLACE and deletes daily/REPLACE-DRIVER when it stops or is done.
  python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import json, os, subprocess, tempfile, unittest
from pathlib import Path

BIN = Path(__file__).resolve().parents[2] / "bin"
DRIVER = Path(os.environ.get("DAILY_TEST_REPLACE_PAIRS") or BIN / "replace_pairs.sh")
FAKE_TOOL = """#!/usr/bin/env python3
# fake sound_replace.py: `run PAIR` answers with the next (exit code, message) of $FAKE_DIR/cfg.json[PAIR] (the last one repeats); every call is logged
import json, os, sys
d = os.environ["FAKE_DIR"]
pair = sys.argv[2]
n = int(open(f"{d}/{pair}.n").read()) if os.path.exists(f"{d}/{pair}.n") else 0
open(f"{d}/{pair}.n", "w").write(str(n + 1))
open(f"{d}/calls.log", "a").write(pair + "\\n")
cfg = json.load(open(f"{d}/cfg.json")) if os.path.exists(f"{d}/cfg.json") else {}
seq = cfg.get(pair, [[0, "done"]])
rc, msg = seq[min(n, len(seq) - 1)]
print(msg)
sys.exit(rc)
"""
LIMIT = "cloudlab: STOP: cloudlab: 8 replacement uploads in the last 24 h and this pair needs 2 more (limit 8): wait"


class ReplacePairsTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        (self.home / "daily").mkdir()
        self.fake = self.home / "fake"
        self.fake.mkdir()
        tool = self.home / "fake_tool.py"
        tool.write_text(FAKE_TOOL, encoding="utf-8")
        tool.chmod(0o755)
        self.marker = self.home / "daily/REPLACE-DRIVER"
        self.marker.write_text("meshtastic cloudlab", encoding="utf-8")
        self.env = {**os.environ, "DAILY_HOME": str(self.home), "REPLACE_TOOL": str(tool), "FAKE_DIR": str(self.fake), "REPLACE_WAIT_S": "0"}

    def tearDown(self):
        self.tmp.cleanup()

    def cfg(self, **kw):
        (self.fake / "cfg.json").write_text(json.dumps(kw), encoding="utf-8")

    def run_driver(self, *pairs):
        return subprocess.run(["bash", str(DRIVER), *pairs], capture_output=True, text=True, env=self.env, timeout=120)

    def calls(self):
        f = self.fake / "calls.log"
        return f.read_text(encoding="utf-8").split() if f.exists() else []

    def test_every_pair_in_order_and_the_request_goes_away_when_all_are_done(self):
        r = self.run_driver("meshtastic", "cloudlab")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(self.calls(), ["meshtastic", "cloudlab"])
        self.assertFalse(self.marker.exists())
        self.assertIn("all pairs done", (self.home / "daily/replace.log").read_text(encoding="utf-8"))

    def test_only_the_upload_limit_is_waited_for(self):
        self.cfg(cloudlab=[[2, LIMIT], [2, LIMIT], [0, "done"]])
        r = self.run_driver("meshtastic", "cloudlab")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(self.calls(), ["meshtastic", "cloudlab", "cloudlab", "cloudlab"])  # retried twice, then done
        log = (self.home / "daily/replace.log").read_text(encoding="utf-8")
        self.assertEqual(log.count("waiting for the 24 h upload limit"), 2)

    def test_any_other_stop_ends_the_run_and_the_request(self):
        for rc, msg in ((1, "meshtastic: STOP: studio_retire exit 1"), (2, "meshtastic: STOP: the slot is 2.1 h away: too late, the original stays scheduled"),
                        (3, "sound_replace: no journal (run init)"), (4, "Studio asks for a sign-in")):
            for f in self.fake.iterdir():
                f.unlink()
            self.marker.write_text("meshtastic cloudlab", encoding="utf-8")
            self.cfg(meshtastic=[[rc, msg]])
            r = self.run_driver("meshtastic", "cloudlab")
            self.assertEqual(r.returncode, 1, (rc, r.stdout + r.stderr))
            self.assertEqual(self.calls(), ["meshtastic"], rc)  # cloudlab is not tried behind a pair that stopped; a 'too late' is not waited for either
            self.assertFalse(self.marker.exists(), rc)  # the supervisor must not restart a pair that failed

    def test_the_kill_switch_stops_before_any_pair_and_keeps_the_request(self):
        (self.home / "daily/NO-REPLACE").write_text("stop", encoding="utf-8")
        r = self.run_driver("meshtastic", "cloudlab")
        self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
        self.assertEqual(self.calls(), [])
        self.assertTrue(self.marker.exists())  # removing the switch lets the supervisor start it again


if __name__ == "__main__":
    unittest.main()
