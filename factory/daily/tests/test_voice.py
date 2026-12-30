"""The Chatterbox house voice (owner, 25 Dec): tts_kokoro.py reads an episode with "engine": "chatterbox" through chatterbox_worker.py with the October
settings, never loads Kokoro, and caches takes by those settings. The model is replaced by a fake worker behind a fake Chatterbox env (no model is loaded)."""
import ast, json, os, re, subprocess, sys, tempfile, textwrap, unittest
from pathlib import Path

HOME = Path(__file__).resolve().parents[2]
ANALYSIS = Path(os.environ.get("DAILY_TEST_ANALYSIS") or HOME / "Hermes/Motion_as_kit/analysis")
VENV_PY = HOME / "venv-media/bin/python"

FAKE_WORKER = """
import json, math, struct, sys, wave
for line in sys.stdin:
    job = json.loads(line)
    with open(sys.argv[1], "a") as log:
        log.write(line)
    with wave.open(job["out"], "wb") as w:
        w.setparams((1, 2, 24000, 0, "NONE", ""))
        w.writeframes(b"".join(struct.pack("<h", int(8000 * math.sin(2 * math.pi * 220 * i / 24000))) for i in range(24000)))
    print(json.dumps({"ok": True}), flush=True)
"""
DRIVER = """
import sys
sys.path.insert(0, sys.argv[1])
import tts_kokoro as T
T.load_whisper = lambda threads=None: None
T.hear = lambda wm, a, sr: "Hello there."


def no_kokoro(*a, **k):
    raise AssertionError("Kokoro was loaded for a Chatterbox episode")


T.load_kokoro = no_kokoro
sys.argv = ["tts_kokoro.py"]
sys.exit(T.main())
"""


@unittest.skipUnless(VENV_PY.exists(), "tts_kokoro.py needs scipy (venv-media)")
class ChatterboxVoiceTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = Path(tmp.name)
        self.log = self.tmp / "requests.jsonl"
        (self.tmp / "fake_worker.py").write_text(textwrap.dedent(FAKE_WORKER))
        shim = self.tmp / "cb/venv/bin/python"
        shim.parent.mkdir(parents=True)
        shim.write_text(f'#!/bin/sh\nexec "{sys.executable}" "{self.tmp}/fake_worker.py" "{self.log}"\n')
        shim.chmod(0o755)
        self.ep = self.tmp / "episode"
        self.ep.mkdir()
        (self.ep / "script.json").write_text(json.dumps({"lines": [{"text": "a", "say": ["Hello there.", "Hello there."]}, {"text": "b", "say": ["Hello there."]}]}))

    def voice(self, **settings):
        (self.ep / "episode.json").write_text(json.dumps({"voice": {"engine": "chatterbox", **settings}}))
        env = {**os.environ, "EPISODE": str(self.ep), "CHATTERBOX_DIR": str(self.tmp / "cb"), "VOICE_LOCK": "0"}
        r = subprocess.run([str(VENV_PY), "-c", DRIVER, str(ANALYSIS)], capture_output=True, text=True, env=env, timeout=120)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        sent = [json.loads(x) for x in self.log.read_text().splitlines()] if self.log.exists() else []
        self.log.unlink(missing_ok=True)
        return sent

    def test_a_voice_slice_keeps_its_takes_and_asks_to_be_run_again(self):
        (self.ep / "episode.json").write_text(json.dumps({"voice": {"engine": "chatterbox"}}))
        env = {**os.environ, "EPISODE": str(self.ep), "CHATTERBOX_DIR": str(self.tmp / "cb"), "VOICE_LOCK": "0", "VOICE_SLICE_S": "0.001"}
        codes = [subprocess.run([str(VENV_PY), "-c", DRIVER, str(ANALYSIS)], capture_output=True, text=True, env=env, timeout=120).returncode for _ in range(3)]
        self.assertEqual(codes, [75, 75, 0])  # one take each time, the finished file the third time
        self.assertEqual(len(self.log.read_text().splitlines()), 3)  # no take read twice
        self.assertTrue((self.ep / "audio/voiceover.wav").exists())

    def test_the_worker_reads_with_the_october_settings_and_takes_are_cached_by_them(self):
        sent = self.voice()
        self.assertEqual([(j["exaggeration"], j["cfg"], j["temperature"], j["seed"]) for j in sent],
                         [(0.65, 0.4, 0.8, 1000), (0.65, 0.4, 0.8, 1010), (0.65, 0.4, 0.8, 2000)])
        self.assertTrue((self.ep / "audio/voiceover.wav").exists())
        self.assertEqual(len(json.loads((self.ep / "work/vo/manifest.json").read_text())), 3)
        self.assertEqual(self.voice(), [], "the same settings must reuse the takes")
        self.assertEqual({j["exaggeration"] for j in self.voice(exaggeration=0.7)}, {0.7}, "new settings must read every sentence again")

    def test_a_line_may_carry_its_own_delivery_and_the_episode_a_reference_voice(self):
        self.voice()
        script = json.loads((self.ep / "script.json").read_text())
        script["lines"][1]["delivery"] = {"exaggeration": 0.85, "cfg": 0.3}
        (self.ep / "script.json").write_text(json.dumps(script))
        sent = self.voice()  # only the line whose delivery changed is read again
        self.assertEqual([(j["exaggeration"], j["cfg"], j["temperature"]) for j in sent], [(0.85, 0.3, 0.8)])
        (self.ep / "ref.wav").write_bytes(b"a licensed clip")
        sent = self.voice(ref="ref.wav")  # a new voice reads every sentence again, with it
        self.assertEqual({j["ref"] for j in sent}, {str(self.ep / "ref.wav")})
        self.assertEqual(len(sent), 3)


@unittest.skipUnless(VENV_PY.exists(), "tts_kokoro.py needs scipy (venv-media)")
class TakeCheckTests(unittest.TestCase):
    """The take check of tts_kokoro.py: whole-number spellings (M182), words whisper never heard (M192) and words it heard that nobody wrote (M224)."""

    def test_an_added_filler_is_reported_and_a_misheard_word_is_not(self):
        code = ("import json, sys; sys.path.insert(0, sys.argv[1]); import tts_kokoro as T\n"
                "print(json.dumps([T.added_words(a, b) for a, b in (('Google gave away a head.', 'Ew.  Google gave away a head.'),"
                " ('It is G N M Head.', \"It's G&M Head.\"), ('Two hundred fifty three controls', '253 controls'), ('up to a lot', 'up to lot'))]))")
        r = subprocess.run([str(VENV_PY), "-c", code, str(ANALYSIS)], capture_output=True, text=True, timeout=120)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(json.loads(r.stdout), [["ew"], [], [], []])

    def test_digit_spellings_match_whole_numbers_and_lost_words_are_reported(self):
        code = ("import json, sys; sys.path.insert(0, sys.argv[1]); import tts_kokoro as T\n"
                "print(json.dumps([T.norm_text(s) for s in ('75000 users', 'up to 45%', '7500 lines')] + [T.dropped_words(a, b) for a, b in ("
                "('and it asks your phone', 'and ask your phone'), ('It is on GitHub.', 'It is on git hub.'), ('a hundred and twenty thousand stars', '120,000 stars'))]))")
        r = subprocess.run([str(VENV_PY), "-c", code, str(ANALYSIS)], capture_output=True, text=True, timeout=120)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(json.loads(r.stdout), ["seventy five thousand users", "up to forty five percent", "seven thousand five hundred lines", ["it asks"], [], []])


class AlignSpokenTests(unittest.TestCase):
    def test_a_lower_case_spoken_value_is_aligned_in_upper_case(self):
        src = (ANALYSIS / "align_vo.py").read_text(encoding="utf-8")  # align_vo loads an episode at import: compile the one function
        fn = next(n for n in ast.parse(src).body if isinstance(n, ast.FunctionDef) and n.name == "spoken")
        ns = {"re": re, "SPOKEN": {"7,000": ["seven", "thousand"]}}
        exec(compile(ast.Module([fn], []), "align_vo", "exec"), ns)
        self.assertEqual(ns["spoken"]("7,000"), ["SEVEN", "THOUSAND"])


if __name__ == "__main__":
    unittest.main()
