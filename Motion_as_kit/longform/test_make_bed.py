"""Pure parts of longform/make_bed.py: where the long bed is cut and how its edges are lifted."""
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import make_bed  # noqa: E402


class MakeBedTest(unittest.TestCase):
    def test_cuts_are_short_parts_on_bar_lines(self):
        total, bar, d0 = 546.58, 240 / 82, 0.3
        marks = make_bed.cuts(total, bar, d0)
        self.assertEqual((marks[0], marks[-1], len(marks)), (0.0, total, 4))
        for a, b in zip(marks, marks[1:]):
            self.assertLess(b - a, make_bed.PART_S + bar)
        for t in marks[1:-1]:
            self.assertAlmostEqual((t - d0) / bar, round((t - d0) / bar), places=6)

    def test_short_piece_is_one_part(self):
        self.assertEqual(make_bed.cuts(60.0, 2.0, 0.0), [0.0, 60.0])

    def test_lift_covers_the_opening_and_the_end_card(self):
        t, db = make_bed.edge_lift(546.58, 543.48, 4.0)
        self.assertEqual(t, sorted(t))
        self.assertEqual((db[0], db[1], db[-1]), (4.0, 4.0, 4.0))


if __name__ == "__main__":
    unittest.main()
