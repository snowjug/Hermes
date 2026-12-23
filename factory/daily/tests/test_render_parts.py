"""MISTAKES M75: a 2-frame last part has no B-frame delay and the DTS jumps at the join. app/scripts/partition.mjs (used by render-node's
fanout) joins a tail under half a second to the part before it."""
import json, shutil, subprocess, unittest
from pathlib import Path

PARTITION = Path(__file__).resolve().parents[2] / "Hermes/Motion_as_kit/app/scripts/partition.mjs"


@unittest.skipUnless(shutil.which("node") and PARTITION.exists(), "no node")
class PartitionTests(unittest.TestCase):
    def cut(self, total, per, fps=30):
        code = f"import {{ partition }} from '{PARTITION.as_uri()}'; console.log(JSON.stringify(partition({total}, {per}, {fps}).map((p) => [p.n0, p.n1])));"
        r = subprocess.run(["node", "--input-type=module", "-e", code], capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr)
        return json.loads(r.stdout)

    def test_a_tail_under_half_a_second_joins_the_part_before_it(self):
        self.assertEqual(self.cut(302, 150), [[0, 150], [150, 302]])
        self.assertEqual(self.cut(315, 150), [[0, 150], [150, 300], [300, 315]])  # half a second is long enough
        self.assertEqual(self.cut(17, 15), [[0, 17]])  # half-second parts (kinetic Shorts)
        self.assertEqual(self.cut(30, 15), [[0, 15], [15, 30]])
        self.assertEqual(self.cut(100, 150), [[0, 100]])


if __name__ == "__main__":
    unittest.main()
