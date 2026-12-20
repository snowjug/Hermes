"""Tests for bin/priority.py (the editor of the owner's PRIORITY-TOPICS.md):  python3 -m unittest discover -s ~/hermes-run/daily/tests -v
Every call is a real CLI call against a throw-away DAILY_HOME: the owner's file must survive every edit."""
import json, os, subprocess, sys, tempfile, unittest
from pathlib import Path

BIN = Path(__file__).resolve().parents[2] / "bin"
FILE = """# Priority topics (owner orders)
Preamble line that must survive.

## P1 | OPEN | Alpha Tool
source: OWNER ORDER
lane: breaking      format: transformation      category: dev-tools      ai: no
repo: acme/alpha  (a thing)

### Facts the owner's assistant read
1. one fact
2. another fact

## P2 | OPEN | Beta
lane: breaking      format: other      category: local-ai-ml      ai: yes
repo: acme/beta
"""


class PriorityTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        (self.home / "daily").mkdir()
        self.file = self.home / "daily" / "PRIORITY-TOPICS.md"
        self.file.write_text(FILE)
        self.env = dict(os.environ, DAILY_HOME=str(self.home))

    def tearDown(self):
        self.tmp.cleanup()

    def run_cli(self, *args):
        p = subprocess.run([sys.executable, str(BIN / "priority.py"), *args], capture_output=True, text=True, env=self.env)
        return p.returncode, p.stdout

    def entries(self):
        return {e["id"]: e for e in json.loads(self.run_cli("list", "--json")[1])}

    def test_list_reads_the_owner_format_and_show_keeps_the_sub_headings(self):
        e = self.entries()
        self.assertEqual((e["P1"]["state"], e["P1"]["lane"], e["P1"]["format"], e["P1"]["category"], e["P1"]["repo"]), ("OPEN", "breaking", "transformation", "dev-tools", "acme/alpha"))
        self.assertEqual((e["P2"]["name"], e["P2"]["ai"]), ("Beta", "yes"))
        self.assertIn("### Facts the owner's assistant read", self.run_cli("show", "P1")[1])  # a ### line belongs to P1, it does not start a new entry
        self.assertEqual(set(e), {"P1", "P2"})

    def test_claim_changes_only_the_header_and_appends_one_line(self):
        code, out = self.run_cli("claim", "P1", "--run", "r1")
        self.assertEqual(code, 0, out)
        old, new = FILE.splitlines(), self.file.read_text().splitlines()
        self.assertEqual(new[:3], old[:3])  # the preamble survives
        self.assertEqual(new[3], "## P1 | CLAIMED r1 | Alpha Tool")
        self.assertEqual([l for l in new if l not in old], ["## P1 | CLAIMED r1 | Alpha Tool", next(l for l in new if l.startswith("claimed: r1 at "))])
        self.assertTrue(set(old) - {"## P1 | OPEN | Alpha Tool"} <= set(new))  # nothing else was lost
        self.assertEqual(self.run_cli("claim", "P1", "--run", "r1")[0], 0)  # idempotent for the same run
        self.assertEqual(sum(l.startswith("claimed: r1") for l in self.file.read_text().splitlines()), 1)

    def test_a_claimed_entry_belongs_to_its_run_and_unknown_ids_fail(self):
        self.run_cli("claim", "P1", "--run", "r1")
        code, out = self.run_cli("claim", "P1", "--run", "r2")
        self.assertEqual(code, 2)
        self.assertIn("CLAIMED r1", out)
        self.assertEqual(self.run_cli("claim", "P9", "--run", "r1")[0], 2)
        self.assertEqual(self.entries()["P1"]["state"], "CLAIMED")

    def test_done_writes_both_urls_and_needs_the_claiming_run(self):
        self.run_cli("claim", "P1", "--run", "r1")
        urls = ("--video-url", "https://youtu.be/AAAAAAAAAAA", "--short-url", "https://youtube.com/shorts/BBBBBBBBBBB")
        self.assertEqual(self.run_cli("done", "P1", "--run", "r2", *urls)[0], 2)
        self.assertEqual(self.run_cli("done", "P1", "--run", "r1", *urls)[0], 0)
        text = self.file.read_text()
        self.assertIn("## P1 | DONE r1 | Alpha Tool", text)
        self.assertIn("VIDEO https://youtu.be/AAAAAAAAAAA   SHORT https://youtube.com/shorts/BBBBBBBBBBB", text)
        self.assertEqual(self.entries()["P2"]["state"], "OPEN")

    def test_skip_and_reopen_keep_the_reason_and_give_the_entry_back(self):
        self.run_cli("claim", "P2", "--run", "r1")
        self.assertEqual(self.run_cli("skip", "P2", "--reason", "cannot be shown faithfully")[0], 0)
        self.assertIn("SKIPPED cannot be shown faithfully", self.file.read_text())
        self.assertEqual(self.run_cli("reopen", "P2", "--reason", "retry after fix")[0], 0)
        self.assertEqual(self.entries()["P2"]["state"], "OPEN")
        self.assertIn("retry after fix", self.run_cli("show", "P2")[1])
        self.assertEqual([i for i, e in self.entries().items() if e["state"] == "OPEN"], ["P1", "P2"])

    def test_add_appends_the_next_free_id_and_marks_auto_entries(self):
        code, out = self.run_cli("add", "--name", "Gamma Tool", "--repo", "acme/gamma", "--category", "creative", "--format", "race", "--source", "trend scan", "--auto", "--note", "n1")
        self.assertEqual(code, 0, out)
        g = self.entries()["P3"]
        self.assertEqual((g["name"], g["state"], g["lane"], g["format"], g["category"], g["repo"], g["auto"]), ("Gamma Tool", "OPEN", "breaking", "race", "creative", "acme/gamma", True))
        self.assertTrue(self.file.read_text().startswith(FILE.rstrip("\n")))  # appended, the owner's text is untouched
        self.run_cli("note", "P3", "one more line")
        self.assertIn("one more line", self.run_cli("show", "P3")[1])

    def test_parallel_adds_never_share_an_id(self):
        procs = [subprocess.Popen([sys.executable, str(BIN / "priority.py"), "add", "--name", f"Tool {i}", "--repo", f"acme/t{i}"], stdout=subprocess.PIPE, text=True, env=self.env)
                 for i in range(5)]
        for p in procs:
            p.communicate()
            self.assertEqual(p.returncode, 0)
        ids = list(self.entries())
        self.assertEqual(sorted(ids), ["P1", "P2", "P3", "P4", "P5", "P6", "P7"])
        self.assertEqual(len({e["repo"] for e in self.entries().values()}), 7)


if __name__ == "__main__":
    unittest.main()
