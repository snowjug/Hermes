"""Contract between the repo README and the factory tools that edit it (bin/readme_publish.py and bin/topic_claim.py).

The tools find the table by the heading prefix "## Published" and the first "|---" line after it, so the heading must stay
plain, the table must keep its header and separator, a new row must land at the top, and the pictures the README links in
docs/ must exist. Works on a temp copy; skipped when the repo README is absent.
python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import os
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

BIN = Path(__file__).resolve().parents[2] / "bin"
HOME = Path(os.environ.get("DAILY_HOME") or (Path.home() / "hermes-run"))
README = HOME / "Hermes" / "README.md"
sys.path.insert(0, str(BIN))
import topic_claim  # noqa: E402


@unittest.skipUnless(README.exists(), "no repo README on this machine")
class ReadmeContract(unittest.TestCase):
    def setUp(self):
        self.text = README.read_text(encoding="utf-8")
        self.lines = self.text.split("\n")

    def table_start(self):
        heads = [i for i, l in enumerate(self.lines) if l.startswith("## Published")]
        self.assertEqual(len(heads), 1, "exactly one heading starting with '## Published'")
        self.assertEqual(self.lines[heads[0]], "## Published", "the heading must be plain: an emoji or a suffix breaks nothing today but hides it from a stricter reader")
        sep = next(i for i in range(heads[0], len(self.lines)) if self.lines[i].startswith("|---"))
        return heads[0], sep

    def test_heading_header_and_separator(self):
        _, sep = self.table_start()
        self.assertEqual(self.lines[sep - 1].replace(" ", ""), "|Date|Video|Short|Tool|")
        self.assertEqual(self.lines[sep], "|---|---|---|---|")

    def test_rows_parse_and_are_a_clean_block(self):
        h, sep = self.table_start()
        rows = topic_claim._readme_tools(README)
        self.assertGreaterEqual(len(rows), 21)
        block = []
        for l in self.lines[sep + 1:]:
            if not l.startswith("|"):
                break
            block.append(l)
        self.assertEqual(len(block), len(rows), "every row of the table block parses as a tool row")

    def test_publish_adds_one_row_at_the_top_and_is_idempotent(self):
        with tempfile.TemporaryDirectory() as d:
            tmp = Path(d) / "README.md"
            tmp.write_text(self.text, encoding="utf-8")
            env = dict(os.environ, README_MD=str(tmp), DAILY_HOME=d)
            args = ["--date", "30 Dec 2026", "--video-title", "Contract Test: a video", "--video-url", "https://youtu.be/CONTRACT001",
                    "--short-title", "Contract Test short", "--short-url", "https://youtube.com/shorts/CONTRACT002", "--tool", "Contract Test",
                    "--tool-url", "https://github.com/example/contract-test", "--video-ep", "2026-12-30-contracttest", "--short-ep", "2026-12-30-contracttest-short"]
            for expect in ("row added", "already exists"):
                r = subprocess.run([sys.executable, str(BIN / "readme_publish.py"), *args], env=env, capture_output=True, text=True)
                self.assertEqual(r.returncode, 0, r.stderr)
                self.assertIn(expect, r.stdout)
            new = tmp.read_text(encoding="utf-8").split("\n")
            self.assertEqual(len(new), len(self.lines) + 1)
            _, sep = self.table_start()
            self.assertIn("CONTRACT001", new[sep + 1])
            self.assertEqual(new[:sep + 1], self.lines[:sep + 1])
            self.assertEqual(new[sep + 2:], self.lines[sep + 1:])

    def test_a_short_of_its_own_gets_a_row_without_a_video(self):
        with tempfile.TemporaryDirectory() as d:
            tmp = Path(d) / "README.md"
            tmp.write_text(self.text, encoding="utf-8")
            r = subprocess.run([sys.executable, str(BIN / "readme_publish.py"), "--date", "31 Dec 2026", "--short-title", "Solo short", "--short-url", "https://youtube.com/shorts/SOLO0000001",
                                "--tool", "Solo Tool", "--tool-url", "https://github.com/example/solo", "--short-ep", "2026-12-31-solo-short"],
                               env=dict(os.environ, README_MD=str(tmp), DAILY_HOME=d), capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn("Solo Tool", [name for name, *_ in topic_claim._readme_tools(tmp)])
            _, sep = self.table_start()
            self.assertIn("| — | [Solo short]", tmp.read_text(encoding="utf-8").split("\n")[sep + 1])

    def test_linked_pictures_exist(self):
        refs = sorted(set(re.findall(r'(?:src|href)="(docs/[^"]+)"', self.text)))
        self.assertTrue(refs, "the README links its pictures from docs/")
        missing = [r for r in refs if not (README.parent / r).exists()]
        self.assertEqual(missing, [])


if __name__ == "__main__":
    unittest.main()
