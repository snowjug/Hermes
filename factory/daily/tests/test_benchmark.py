"""MISTAKES M131: a disk cleanup deleted the critics' benchmark stills (batch/benchmark/*/detail and bench.jpg), so the art critics scored
vs_benchmark without them. Any cleanup must leave them; rebuild with bin/critic_sheets.py <episode> batch/benchmark/<episode> --bench."""
import unittest
from pathlib import Path

BENCH = Path.home() / "hermes-run/batch/benchmark"


@unittest.skipUnless(BENCH.is_dir(), "no batch folder here")
class BenchmarkTests(unittest.TestCase):
    def test_every_benchmark_has_its_stills(self):
        sets = sorted(p for p in BENCH.iterdir() if (p / "index.md").exists())
        self.assertTrue(sets, "no benchmark set at all")
        missing = [d.name for d in sets if not ((d / "bench.jpg").is_file() and len(list((d / "detail").glob("*.jpg"))) >= 5)]
        self.assertEqual(missing, [], "rebuild: bin/critic_sheets.py <episode> batch/benchmark/<episode> --bench")


if __name__ == "__main__":
    unittest.main()
