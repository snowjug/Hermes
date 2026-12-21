"""MISTAKES M23: the Ladybird Short's music bed was a near-clone of the Stellarium Short's (spectrum correlation 0.984, chroma 0.992) and only the sound critic of round 2 noticed. bin/bed_compare.py compares a
new bed with the last beds BEFORE the mix is built; synthetic beds here, the calibration on the 22 real beds of 21 Dec is in its docstring.  python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import os, subprocess, sys, tempfile, unittest, wave
from pathlib import Path

try:
    import numpy as np
except ImportError:
    np = None

BIN = Path(__file__).resolve().parents[2] / "bin"
TOOL = Path(os.environ.get("DAILY_TEST_BED_COMPARE") or BIN / "bed_compare.py")
SR = 48000


def pad(freqs, seconds=12, seed=0, tilt=1.0, noise=0.0):
    """a bed: sine partials (freq -> amplitude) with a slow swell, plus noise filtered to a tilt"""
    rng = np.random.default_rng(seed)
    t = np.arange(int(seconds * SR)) / SR
    x = sum(a * np.sin(2 * np.pi * f * t) for f, a in freqs.items()) * (0.7 + 0.3 * np.sin(2 * np.pi * 0.2 * t))
    if noise:
        n = rng.normal(0, 1, len(t))
        spec = np.fft.rfft(n) * (np.fft.rfftfreq(len(t), 1 / SR) + 1.0) ** tilt
        x = x + noise * np.fft.irfft(spec, len(t)) / 1e4
    return x / (np.abs(x).max() + 1e-9) * 0.5


C_MINOR = {130.8: 1.0, 155.6: 0.8, 196.0: 0.8, 261.6: 0.5, 311.1: 0.4, 392.0: 0.4, 523.3: 0.2}
F_SHARP = {92.5: 1.0, 138.6: 0.8, 185.0: 0.8, 277.2: 0.5, 369.99: 0.4, 554.4: 0.3}


def write_bed(kit, ep, x):
    d = kit / "episodes" / ep / "audio"
    d.mkdir(parents=True)
    with wave.open(str(d / "music_raw.wav"), "wb") as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR)
        f.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())


@unittest.skipIf(np is None, "numpy missing")
class BedCompareTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.kit = Path(self.tmp.name)
        python = Path.home() / "hermes-run/venv-media/bin/python"
        self.py = str(python if python.exists() else sys.executable)

    def tearDown(self):
        self.tmp.cleanup()

    def run_tool(self, *args):
        return subprocess.run([self.py, str(TOOL), *args], capture_output=True, text=True, env={**os.environ, "BED_KIT": str(self.kit)}, timeout=120)

    def test_a_near_clone_of_a_recent_bed_fails_and_names_it(self):
        write_bed(self.kit, "2026-12-19-old-short", pad(C_MINOR, seed=1, noise=0.5))
        write_bed(self.kit, "2026-12-20-new-short", pad(C_MINOR, seed=2, noise=0.5))  # the same chord and the same timbre, other noise
        r = self.run_tool("2026-12-20-new-short")
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        self.assertIn("CLONE", r.stdout)
        self.assertIn("2026-12-19-old-short", r.stdout.split("FAIL")[1])

    def test_another_key_and_another_timbre_passes(self):
        write_bed(self.kit, "2026-12-19-old-short", pad(C_MINOR, seed=1, noise=0.5))
        write_bed(self.kit, "2026-12-20-new-short", pad(F_SHARP, seed=3, noise=3.0, tilt=-0.6))
        r = self.run_tool("2026-12-20-new-short")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("PASS", r.stdout)

    def test_the_same_key_in_another_timbre_is_not_a_clone(self):
        write_bed(self.kit, "2026-12-19-old-short", pad(C_MINOR, seed=1, noise=0.5))
        write_bed(self.kit, "2026-12-20-new-short", pad({f: a for f, a in C_MINOR.items() if f > 250}, seed=3, noise=4.0, tilt=0.8))
        self.assertEqual(self.run_tool("2026-12-20-new-short").returncode, 0)

    def test_it_looks_only_at_the_last_n_beds_and_only_at_other_episodes(self):
        write_bed(self.kit, "2026-12-01-ancient", pad(C_MINOR, seed=1, noise=0.5))
        write_bed(self.kit, "2026-12-19-recent", pad(F_SHARP, seed=3, noise=3.0, tilt=-0.6))
        write_bed(self.kit, "2026-12-20-new", pad(C_MINOR, seed=2, noise=0.5))  # a clone of the ancient bed only
        self.assertEqual(self.run_tool("2026-12-20-new", "--last", "1").returncode, 0)  # only the newest other bed is compared
        self.assertEqual(self.run_tool("2026-12-20-new", "--last", "2").returncode, 1)
        self.assertEqual(self.run_tool("2026-12-20-new", "--against", "2026-12-20-new,2026-12-19-recent").returncode, 0)  # never against itself

    def test_no_bed_is_an_error_not_a_pass(self):
        r = self.run_tool("2026-12-20-nothing")
        self.assertEqual(r.returncode, 2)
        self.assertIn("make_music", r.stderr)


if __name__ == "__main__":
    unittest.main()
