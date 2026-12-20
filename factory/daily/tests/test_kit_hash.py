"""Tests for the render's source-hash rule for engine/palette.ts (Hermes/Motion_as_kit/app/scripts/palette-hash.mjs and render-node.mjs `hash` mode).
A theme registered by another builder must not change the hash of an episode that is rendering; a change to the episode's own theme or to the palette logic must.
  python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import json, os, subprocess, unittest
from pathlib import Path

APP = Path(__file__).resolve().parents[2] / "Hermes/Motion_as_kit/app"
HELPER = Path(os.environ.get("PALETTE_HASH_HELPER") or (APP / "scripts/palette-hash.mjs"))

PALETTE = """import { hexToLinear } from './util';
const THEMES = {
  // the fallback
  signal: {
    ink: '#0A0A0B', halation: [1.0, 0.18, 0.04],
  },
  // this episode's look
  zenith: {
    ink: '#02040C', halation: [0.55, 0.65, 1.0],
  },
  // somebody else's look
  beam: {
    ink: '#06070B', halation: [1.0, 0.42, 0.1],
  },
} as const;

export const THEME_NAME = (EPISODE.theme in THEMES ? EPISODE.theme : 'signal');
"""


def hashable(text, theme):
    code = ("import { hashablePalette } from %s; import { readFileSync } from 'node:fs';"
            "const [t, th] = JSON.parse(readFileSync(0, 'utf8')); process.stdout.write(hashablePalette(t, th));" % json.dumps(HELPER.as_uri()))
    r = subprocess.run(["node", "--input-type=module", "-e", code], input=json.dumps([text, theme]), capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr
    return r.stdout


class PaletteHashTests(unittest.TestCase):
    def test_another_episodes_theme_does_not_change_the_hash_but_this_ones_does(self):
        base = hashable(PALETTE, "zenith")
        added = PALETTE.replace("} as const;", "  newtheme: {\n    ink: '#FFFFFF', halation: [1, 0, 0],\n  },\n} as const;")
        self.assertEqual(hashable(added, "zenith"), base)  # a theme registered by the next builder
        self.assertEqual(hashable(PALETTE.replace("#06070B", "#06070C"), "zenith"), base)  # somebody else's colours edited
        self.assertEqual(hashable(PALETTE.replace("// somebody else's look", "// another comment"), "zenith"), base)
        self.assertNotEqual(hashable(PALETTE.replace("#02040C", "#02040D"), "zenith"), base)  # this episode's own colours
        self.assertNotEqual(hashable(PALETTE.replace("#0A0A0B", "#0A0A0C"), "zenith"), base)  # the fallback theme counts for everybody
        self.assertNotEqual(hashable(PALETTE.replace("'signal')", "'blood')"), "zenith"), base)  # the logic after the THEMES literal
        self.assertIn("zenith: {", base)
        self.assertNotIn("beam: {", base)

    def test_an_unexpected_file_is_hashed_whole(self):
        self.assertEqual(hashable("export const X = 1;\n", "zenith"), "export const X = 1;\n")

    def test_when_in_doubt_about_the_episodes_theme_the_whole_file_counts(self):
        odd = PALETTE.replace("} as const;", "  odd: { ink: '#000000' },\n} as const;")  # a layout the rule does not parse
        self.assertEqual(hashable(odd, "odd"), odd)  # the episode's own theme is defined in it: raw text, so any change counts
        base = hashable(PALETTE, "typo")  # an unknown theme falls back to `signal` exactly like palette.ts does
        self.assertIn("signal: {", base)
        self.assertNotIn("zenith: {", base)
        self.assertEqual(hashable(PALETTE.replace("#02040C", "#02040D"), "typo"), base)
        self.assertEqual(hashable(PALETTE, None), base)

    def test_render_node_hash_mode_reports_both_rules_on_a_real_episode(self):
        ep = "2026-12-19-stellarium"
        if not (APP.parent / "episodes" / ep / "episode.json").exists():
            self.skipTest("episode not on this machine")
        r = subprocess.run(["node", str(APP / "scripts/render-node.mjs"), "hash"], env={"EPISODE": ep, "PATH": "/usr/bin:/bin:/usr/local/bin"}, capture_output=True, text=True, timeout=120)
        self.assertEqual(r.returncode, 0, r.stderr)
        out = json.loads(r.stdout.strip().splitlines()[-1])
        self.assertEqual(out["episode"], ep)
        self.assertRegex(out["hash"], r"^[0-9a-f]{16}$")
        self.assertRegex(out["legacy"], r"^[0-9a-f]{16}$")
        self.assertNotEqual(out["hash"], out["legacy"])  # the palette rule really changed the value


if __name__ == "__main__":
    unittest.main()
