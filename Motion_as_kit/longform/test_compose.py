"""python test_compose.py: the pure parts of compose.py (camera, keys, cursor, wrapping, shot coverage)."""
import unittest

import compose as c


class Camera(unittest.TestCase):
    def test_interp_holds_outside_and_eases_between(self):
        keys = [[0.2, [0.0, 100.0]], [0.6, [10.0, 200.0]]]
        self.assertEqual(c.interp(keys, 0.0), [0.0, 100.0])
        self.assertEqual(c.interp(keys, 1.0), [10.0, 200.0])
        mid = c.interp(keys, 0.4)
        self.assertAlmostEqual(mid[0], 5.0)
        self.assertLess(c.interp(keys, 0.25)[0], 10 * 0.125)  # eased: slow at the start

    def test_drift_never_holds_still_and_keeps_the_centre(self):
        view = (0.0, 0.0, 1440.0, 810.0)
        steps = [c.drift(view, k / 30) for k in range(31)]
        self.assertEqual(steps[0], view)
        self.assertTrue(all(a != b for a, b in zip(steps, steps[1:])))
        x0, y0, x1, y1 = steps[-1]
        self.assertAlmostEqual((x0 + x1) / 2, 720.0)
        self.assertGreaterEqual(x0, 0.0)

    def test_view_rect_keeps_aspect_and_stays_inside(self):
        x0, y0, x1, y1 = c.view_rect([1430, 800, 640], 16 / 9, (1440, 810))
        self.assertAlmostEqual((x1 - x0) / (y1 - y0), 16 / 9)
        self.assertLessEqual(x1, 1440 + 1e-9)
        self.assertLessEqual(y1, 810 + 1e-9)
        # a view wider than the source shrinks to fit it (a 16:10 page shown 16:9)
        x0, y0, x1, y1 = c.view_rect([640, 400, 2000], 16 / 9, (1280, 800))
        self.assertAlmostEqual(x1 - x0, 1280)
        self.assertGreaterEqual(y0, 0)

    def test_to_out_maps_view_corners(self):
        view = (100, 50, 300, 162.5)
        self.assertEqual(c.to_out((100, 50), view, (1600, 900)), (0, 0))
        self.assertEqual(c.to_out((300, 162.5), view, (1600, 900)), (1600, 900))


class Frames(unittest.TestCase):
    def test_key_at_picks_the_last_started_key(self):
        keys = [[0.0, 5], [0.5, 9]]
        self.assertEqual(c.key_at(keys, 0.49), 0)
        self.assertEqual(c.key_at(keys, 0.5), 1)
        self.assertEqual(c.key_at(keys, -1), 0)

    def test_spread_gives_equal_slots(self):
        self.assertEqual(c.spread([3, 4], 0.2, 0.6), [[0.2, 3], [0.4, 4]])

    def test_cursor_moves_towards_the_next_frame_and_hides(self):
        events = [{"cursor": [0, 0]}, {"cursor": [100, 0]}, {"cursor": None}]
        keys = [[0.0, 0], [0.5, 1], [0.8, 2]]
        self.assertEqual(c.cursor_at(keys, events, 0.25), [50.0, 0.0])
        self.assertEqual(c.cursor_at(keys, events, 0.6), [100, 0])  # the next frame hides it: stay put
        self.assertIsNone(c.cursor_at(keys, events, 0.9))


class Layout(unittest.TestCase):
    def test_wrap_breaks_on_width(self):
        self.assertEqual(c.wrap("one two three four", len, 8), ["one two", "three", "four"])

    def test_timing_problems_finds_backwards_keys_and_unseen_rings(self):
        ok = {"t0": 0, "t1": 4, "frames": [[0.0, 1], [0.5, 2]], "highlights": [{"box": [0, 0, 1, 1], "in": 0.2}]}
        bad = {"t0": 4, "t1": 8, "frames": [[0.0, 1], [0.6, 2], [0.5, 3]], "highlights": [{"box": [0, 0, 1, 1], "in": 0.7, "out": 0.6}],
               "tags": [{"text": "Press ]", "in": 0.1, "out": 0.2}]}
        self.assertEqual(c.timing_problems([ok]), [])
        self.assertEqual(len(c.timing_problems([bad])), 3)

    def test_check_shots_rejects_gaps_overlaps_and_short_end(self):
        ok = [{"t0": 0, "t1": 2}, {"t0": 2, "t1": 5}]
        c.check_shots(ok, 5)
        for bad in ([{"t0": 0, "t1": 2}, {"t0": 2.5, "t1": 5}], [{"t0": 0, "t1": 3}, {"t0": 2, "t1": 5}], [{"t0": 0, "t1": 4}]):
            with self.assertRaises(ValueError):
                c.check_shots(bad, 5)


if __name__ == "__main__":
    unittest.main()
