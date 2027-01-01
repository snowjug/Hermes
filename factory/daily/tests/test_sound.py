"""Tests for the SPARSE SOUND profile (RUNBOOK section 18, DAILY-ADDENDUM-sound.md): fewer, better effects.

What must hold: (1) every sound of the catalogue has a role; (2) analysis/sfx_sparse.py measures S1-S3 and thins a cue sheet to the policy, deterministically and idempotently, only ever REMOVING cues or making them
QUIETER, keeping a transition per cut > impacts > risers > the hook hit > the end-card sound and dropping micro sounds first; (3) the three real dense pieces of 21 Dec FAIL the density gate and PASS after the profile
(the numbers below are measured on their real cue lists); (4) S5 (voice over effects) is measured only where the voice speaks and an effect is audible; (5) the cue-sheet helpers emit ONE cue per burst unless
each=True / SFX_PROFILE=dense; (6) sfx_mix.py applies all of it and writes out/sound_report.json, qa_audio.py turns it into the `sfx_density` and `voice>sfx` gates, gate_report.py shows them in gates.json;
(7) bin/upload_piece.py refuses an unheld upload until ~/hermes-run/daily/SOUND-READY exists.
Working copies are tested before they replace the live files: DAILY_TEST_SFX_MIX, DAILY_TEST_CUES_LIB, DAILY_TEST_QA_AUDIO, DAILY_TEST_GATE_REPORT, DAILY_TEST_UPLOAD.
  python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import importlib.util, json, os, shutil, subprocess, sys, tempfile, unittest, wave
from pathlib import Path

HOME = Path(__file__).resolve().parents[2]
KIT = HOME / "Hermes/Motion_as_kit"
ANALYSIS = KIT / "analysis"
BIN = HOME / "bin"
FIX = Path(__file__).resolve().parent / "fixtures/sound"
VENV_PY = HOME / "venv-media/bin/python"
SFX_MIX = Path(os.environ.get("DAILY_TEST_SFX_MIX") or ANALYSIS / "sfx_mix.py")
CUES_LIB = Path(os.environ.get("DAILY_TEST_CUES_LIB") or ANALYSIS / "cues_lib.py")
QA_AUDIO = Path(os.environ.get("DAILY_TEST_QA_AUDIO") or ANALYSIS / "qa_audio.py")
GATE_REPORT = Path(os.environ.get("DAILY_TEST_GATE_REPORT") or BIN / "gate_report.py")
UPLOAD = Path(os.environ.get("DAILY_TEST_UPLOAD") or BIN / "upload_piece.py")

SFX_SPARSE = Path(os.environ.get("DAILY_TEST_SFX_SPARSE") or ANALYSIS / "sfx_sparse.py")
MUSIC_POLICY = Path(os.environ.get("DAILY_TEST_MUSIC_POLICY") or ANALYSIS / "music_policy.py")
MAKE_MUSIC = Path(os.environ.get("DAILY_TEST_MAKE_MUSIC") or ANALYSIS / "make_music.py")

sys.path.insert(0, str(ANALYSIS))
_spec = importlib.util.spec_from_file_location("sfx_sparse", SFX_SPARSE)
S = importlib.util.module_from_spec(_spec)
sys.modules["sfx_sparse"] = S
_spec.loader.exec_module(S)

try:
    import numpy as np
except ImportError:  # the level tests need numpy; the venv-media one always has it
    np = None


def load_music_policy():
    spec = importlib.util.spec_from_file_location("music_policy_under_test", MUSIC_POLICY)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod

CAT = S.load_catalog()


def load_cues_lib():
    spec = importlib.util.spec_from_file_location("cues_lib_under_test", CUES_LIB)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def cue(t, name, db=-20.0, mode="onset", **kw):
    return {"t": float(t), "name": name, "db": float(db), "pan": 0.0, "rate": 1.0, "mode": mode, **kw}


def fixture(ep):
    d = json.loads((FIX / f"{ep}.json").read_text(encoding="utf-8"))
    return d["cues"], d["duration"], d["beats"]


def names(cues):
    return [c["name"] for c in cues if c.get("mode") != "bed"]


class CatalogRoleTests(unittest.TestCase):
    def test_every_sound_has_a_declared_role(self):
        missing = [n for n in CAT["sounds"] if S.catalog_role(n, CAT) not in S.ROLES]
        self.assertEqual(missing, [], "add the sound's category to role_by_category or the sound to role_overrides in analysis/sfx_catalog.json")
        self.assertGreaterEqual(len(CAT["sounds"]), 123)  # a rebuild must not drop sounds; builders add their own

    def test_the_role_tables_name_only_real_sounds_and_categories(self):
        cats = {v["category"] for v in CAT["sounds"].values()}
        self.assertEqual(sorted(cats - set(CAT["role_by_category"])), [])
        self.assertEqual([n for n in CAT["role_overrides"] if n not in CAT["sounds"]], [])
        self.assertTrue(set(CAT["role_overrides"].values()) | set(CAT["role_by_category"].values()) <= set(S.ROLES))

    def test_the_roles_are_what_the_policy_says(self):
        r = lambda n: S.role_of(n, CAT)
        self.assertEqual([r("whoosh_soft"), r("ui_swipe"), r("paper_slide")], ["transition"] * 3)
        self.assertEqual([r("thunk_stamp"), r("impact_medium"), r("rise_long"), r("success_ding")], ["accent"] * 4)
        self.assertEqual([r("ui_tick"), r("key_click"), r("ticker_tick"), r("hull_knock"), r("paper_rustle")], ["micro"] * 5)
        self.assertEqual([r("room_tone"), r("projector_run"), r("count_roll"), r("rumble")], ["texture"] * 4)

    def test_sounds_an_episode_made_itself_get_a_role_from_their_name(self):
        self.assertEqual([S.role_of(n, CAT) for n in ("rtfeed07", "chalk_tap", "chalk_scratch", "board_slide", "eraser_swipe", "rtbed", "rtstampL", "rtglitch")],
                         ["micro", "micro", "micro", "transition", "transition", "texture", "accent", "accent"])


class MeasureTests(unittest.TestCase):
    def test_a_dense_micro_sheet_breaks_every_density_rule(self):
        cues = [cue(1 + 0.25 * i, "ui_tick") for i in range(100)]
        m = S.measure(cues, 30.0, "short", CAT)
        self.assertFalse(m["ok"])
        for code in ("S1", "S2", "S3"):
            self.assertTrue(any(v.startswith(code) for v in m["violations"]), code)
        self.assertEqual((m["hits"], m["hits_per_min"], m["micro_share"]), (100, 200.0, 1.0))

    def test_a_sparse_sheet_passes(self):
        cues = [cue(2 + 3 * i, n) for i, n in enumerate(["whoosh_soft", "whoosh_fast", "ui_swipe", "paper_slide", "scan_sweep"] * 2)]
        cues += [cue(3.5 + 6 * i, n) for i, n in enumerate(["impact_small", "thunk_stamp", "stamp", "heavy_stamp"])]
        m = S.measure(cues, 30.0, "short", CAT)
        self.assertEqual((m["hits"], m["violations"], m["ok"]), (14, [], True))

    def test_a_video_is_held_to_30_a_minute_and_a_short_to_40(self):
        cues = [cue(1 + 60 * i / 35.0, ["whoosh_soft", "whoosh_fast", "ui_swipe", "paper_slide", "scan_sweep", "whoosh_long", "whoosh_reverse"][i % 7]) for i in range(35)]
        self.assertEqual(S.measure(cues, 60.0, "video", CAT)["ok"], False)
        self.assertEqual(S.measure(cues, 60.0, "short", CAT)["violations"], [])

    def test_the_signature_is_the_one_sound_allowed_more_than_six_a_minute(self):
        cues = [cue(1 + 3 * i, "thump") for i in range(9)]
        self.assertTrue(any(v.startswith("S3") for v in S.measure(cues, 30.0, "short", CAT)["violations"]))
        self.assertEqual(S.measure(cues, 30.0, "short", CAT, signature="thump")["violations"], [])

    def test_sustained_textures_are_counted_apart_from_the_hits(self):
        cues = [cue(2 + 5 * i, "data_stream", mode="raw") for i in range(5)]
        m = S.measure(cues, 30.0, "short", CAT)
        self.assertEqual((m["hits"], m["textures"]), (0, 5))
        self.assertTrue(any("sustained textures" in v for v in m["violations"]))

    def test_the_voice_over_effects_thresholds_are_12_db_median_and_6_db_tenth_percentile(self):
        ok = lambda med, p10: S.level_ok({"median": med, "p10": p10, "windows": 100, "active": 50})
        self.assertTrue(ok(15.0, 7.0))
        self.assertFalse(ok(15.0, 3.0))  # the median is fine, the loudest tenth masks the voice
        self.assertFalse(ok(10.0, 8.0))  # the opposite
        self.assertTrue(S.level_ok(None) and S.level_ok({"median": None, "p10": None, "windows": 100, "active": 0}))  # nothing audible under speech: nothing to mask
        self.assertEqual(S.trim_needed_db({"median": 15.0, "p10": 3.0, "windows": 100, "active": 50}), 3.5)  # 6 - 3 plus half a dB of room
        self.assertEqual(S.trim_needed_db({"median": 9.0, "p10": 8.0, "windows": 100, "active": 50}), 3.5)
        self.assertEqual(S.trim_needed_db({"median": 20.0, "p10": 10.0, "windows": 100, "active": 50}), 0.0)

    def test_beds_are_not_effects(self):
        cues = [cue(0, "room_tone", -40, mode="bed", length=30.0)] + [cue(5 * i, "whoosh_soft") for i in range(1, 4)]
        m = S.measure(cues, 30.0, "short", CAT)
        self.assertEqual((m["beds"], m["hits"], m["textures"], m["ok"]), (1, 3, 0, True))


class SparsifyTests(unittest.TestCase):
    def sp(self, cues, dur, kind="short", **kw):
        return S.sparsify(cues, dur, kind, CAT, **kw)

    def test_a_burst_becomes_one_hit_at_its_start(self):
        counter = [cue(5 + 0.1 * i, "ticker_tick") for i in range(30)]
        kept, rep = self.sp(counter + [cue(2, "whoosh_soft"), cue(12, "whoosh_fast"), cue(20, "impact_small"), cue(26, "thunk_stamp")], 30.0)
        self.assertEqual([(c["name"], c["t"]) for c in kept if c["name"] == "ticker_tick"], [("ticker_tick", 5.0)])
        self.assertEqual(sum(1 for d in rep["dropped"] if d["reason"].startswith("burst")), 29)

    def test_micro_sounds_are_the_first_to_go(self):
        transitions = [cue(3 + 5 * i, ["whoosh_soft", "whoosh_fast", "ui_swipe", "paper_slide", "scan_sweep"][i % 5]) for i in range(10)]
        impacts = [cue(5.5 + 8 * i, n) for i, n in enumerate(["impact_small", "thunk_stamp", "stamp", "heavy_stamp", "block_thud", "thump"])]
        micro = [cue(1 + 1.2 * i, ["ui_tick", "ui_blip", "key_click", "ui_pop"][i % 4], -24) for i in range(46)]
        kept, rep = self.sp(transitions + impacts + micro, 60.0, "video")
        structural = [c for c in kept if S.role_of(c["name"], CAT) != "micro"]
        self.assertEqual(sorted((c["t"], c["name"]) for c in structural), sorted((c["t"], c["name"]) for c in transitions + impacts))  # every transition and impact stays
        self.assertLessEqual(len(kept) - len(structural), 5)  # a quarter of the hits at most: the other 41 of 46 micro sounds went
        self.assertLessEqual(len(kept), 21)  # 70 % of the 30 hits a minute a video may have
        self.assertTrue(rep["after"]["ok"])

    def test_transitions_outrank_impacts_which_outrank_risers_and_the_rest(self):
        T = ["whoosh_soft", "whoosh_fast", "ui_swipe", "paper_slide", "scan_sweep"]
        trans = [cue(2 + 2.7 * i, T[i % 5], -22) for i in range(10)]
        impacts = [cue(3.3 + 4.4 * i, n, -16) for i, n in enumerate(["impact_small", "thunk_stamp", "stamp", "heavy_stamp", "block_thud", "thump"])]
        risers = [cue(10 + 4 * i, n, -14) for i, n in enumerate(["rise_short", "rise_mid", "rise_long", "riser"])]
        other = [cue(12 + 2.2 * i, n, -12) for i, n in enumerate(["confirm_chime", "ui_confirm", "success_ding", "ui_chime", "station_chime", "desk_bell", "level_up", "glass_cascade"])]
        kept, rep = self.sp(trans + impacts + risers + other, 30.0)
        self.assertEqual(len(kept), 14)  # 70 % of the 20 hits a Short may have in 30 s
        self.assertEqual(rep["after"]["by_role"]["transition"], 10)  # a transition per cut first ...
        self.assertEqual(sum(1 for n in names(kept) if n in names(impacts)), 4)  # ... then impacts ...
        self.assertFalse(any(n in names(risers) + names(other) for n in names(kept)))  # ... and risers and the rest only if there is room

    def test_the_hook_hit_and_the_end_card_sound_beat_the_other_accents(self):
        T = ["whoosh_soft", "whoosh_fast", "ui_swipe", "paper_slide", "scan_sweep", "whoosh_long"]
        trans = [cue(3 + 2.2 * i, T[i % 6], -22) for i in range(12)]
        hook, end = cue(0.5, "confirm_chime", -20), cue(29.0, "success_ding", -20)
        mid = [cue(8 + 4 * i, n, -12) for i, n in enumerate(["ui_confirm", "ui_chime", "station_chime", "desk_bell"])]
        kept, _ = self.sp(trans + [hook, end] + mid, 30.0)
        self.assertEqual(len(kept), 14)
        self.assertIn(("confirm_chime", 0.5), [(c["name"], c["t"]) for c in kept])
        self.assertIn(("success_ding", 29.0), [(c["name"], c["t"]) for c in kept])
        self.assertFalse(set(names(mid)) & set(names(kept)))

    def test_one_transition_per_cut_and_layers_of_one_event(self):
        pair = [cue(10.0, "whoosh_soft", -24), cue(10.4, "whoosh_fast", -20), cue(18.0, "ui_swipe", -22)]
        layers = [cue(5.0, "impact_small", -20), cue(5.1, "thump", -17)]
        kept, rep = self.sp(pair + layers, 30.0)
        self.assertEqual(sorted((c["name"], c["t"]) for c in kept), sorted([("whoosh_fast", 10.4), ("ui_swipe", 18.0), ("thump", 5.1)]))  # the louder of each pair stays
        self.assertEqual({d["reason"] for d in rep["dropped"]}, {"one transition per cut", "layer of the same event"})

    def test_micro_sounds_are_a_quarter_of_the_hits_at_most(self):
        accents = [cue(3, "thunk_stamp", -16), cue(9, "impact_small", -16), cue(15, "heavy_stamp", -16), cue(21, "stamp", -16)]
        micro = [cue(5.0, "ui_tick", -24), cue(13.0, "key_click", -20), cue(25.0, "ui_pop", -26)]
        kept, rep = self.sp(accents + micro, 30.0)
        self.assertEqual([c["name"] for c in kept if S.role_of(c["name"], CAT) == "micro"], ["key_click"])  # 1 of 5 hits; the loudest micro sound stays
        self.assertTrue(any(d["reason"].startswith("micro sounds are at most 25 %") for d in rep["dropped"]))

    def test_micro_sounds_keep_their_distance_and_sit_under_the_accents(self):
        accents = [cue(3, "thunk_stamp", -14), cue(8, "impact_small", -16), cue(12, "heavy_stamp", -12), cue(17, "stamp", -14), cue(22, "block_thud", -14), cue(26, "impact_medium", -14)]
        micro = [cue(6.0, "ui_tick", -15), cue(6.85, "ui_tick", -15), cue(15.0, "key_click", -40)]
        kept, rep = self.sp(accents + micro, 30.0)
        ticks = [c for c in kept if c["name"] == "ui_tick"]
        self.assertEqual([c["t"] for c in ticks], [6.0])  # the second tick 0.85 s later is the same micro sound too close to the first
        self.assertEqual(ticks[0]["db"], -14 - 6)  # the median accent is -14: a micro sound sits 6 dB under it
        self.assertEqual([c["db"] for c in kept if c["name"] == "key_click"], [-40])  # already quieter: untouched
        self.assertEqual(rep["level_changes"], [{"t": 6.0, "name": "ui_tick", "from": -15.0, "to": -20.0, "why": "micro sounds sit 6 dB under the accents"}])

    def test_it_never_adds_moves_or_raises_a_cue_and_keeps_the_beds(self):
        cues, dur, beats = fixture("2026-12-20-ladybird-short")
        cues = cues + [cue(0, "room_tone", -38, mode="bed", length=dur)]
        kept, _ = self.sp(cues, dur, beats=beats)
        by = {(c["t"], c["name"]): c for c in cues}
        self.assertTrue(all((c["t"], c["name"]) in by for c in kept))
        self.assertTrue(all(c["db"] <= by[(c["t"], c["name"])]["db"] for c in kept))
        self.assertIn("room_tone", [c["name"] for c in kept])
        self.assertLess(len(kept), len(cues) // 10)

    def test_new_episodes_keep_a_few_soft_effects_and_nothing_drum_like(self):
        self.assertEqual((S.kind_of("2026-12-29-x-short"), S.kind_of("2026-12-30-x-short"), S.kind_of("episodes/2026-12-30-x")), ("short", "short-soft", "video-soft"))
        cues = [cue(1.0, "impact_small"), cue(3.0, "whoosh_soft"), cue(5.0, "ui_tick"), cue(8.0, "mouse_click"), cue(11.0, "success_ding"),
                cue(14.0, "stamp"), cue(20.0, "mouse_click"), cue(30.0, "mouse_click"), cue(40.0, "whoosh_soft"), cue(50.0, "mouse_click"), cue(0.0, "vinyl_crackle", mode="bed")]
        kept, rep = S.sparsify(cues, 60.0, "video-soft")
        self.assertEqual([c["name"] for c in kept], ["mouse_click", "mouse_click"])  # 70 % of 3 a minute, the clicks on screen first
        self.assertTrue(rep["after"]["ok"], rep["after"])
        self.assertTrue(any("drum-like" in v for v in S.measure(cues, 60.0, "video-soft")["violations"]))

    def test_a_short_may_pop_on_its_numbers_while_other_effects_stay_few(self):
        pops = [cue(1.0 + 2.5 * k, "ui_pop") for k in range(12)]
        kept, rep = S.sparsify(pops, 33.0, "short-soft")
        self.assertEqual(len(kept), 7)  # 13 a minute (owner, reel 3: about 10-13 soft pops)
        self.assertTrue(rep["after"]["ok"], rep["after"])
        others = [cue(1.0 + 4.0 * k, "success_ding" if k % 2 else "mouse_click") for k in range(6)]
        self.assertTrue(any("not soft pops" in v for v in S.measure(others, 33.0, "short-soft")["violations"]))
        self.assertEqual(len(S.sparsify(others, 33.0, "short-soft")[0]), 3)  # the old soft budget

    def test_the_profile_is_deterministic_and_idempotent(self):
        cues, dur, beats = fixture("2026-12-21-magnitude-short")
        a, rep = self.sp(cues, dur, beats=beats)
        b, _ = self.sp(cues, dur, beats=beats)
        self.assertEqual(a, b)
        again, rep2 = self.sp(a, dur, beats=beats, signature=rep["signature"]["name"] if rep["signature"]["declared"] else None)
        self.assertEqual(again, a)
        self.assertEqual(rep2["dropped"], [])

    def test_a_dominant_sound_becomes_the_signature_and_the_others_are_capped(self):
        cues = [cue(1 + 3 * i, "whoosh_soft", -22) for i in range(9)] + [cue(2.5 + 3 * i, "impact_small", -16) for i in range(5)]
        kept, rep = self.sp(cues, 30.0)
        self.assertEqual(rep["signature"], {"name": "whoosh_soft", "declared": False})
        self.assertEqual((names(kept).count("whoosh_soft"), names(kept).count("impact_small")), (9, 3))
        kept2, rep2 = self.sp(cues, 30.0, signature="impact_small")
        self.assertEqual(rep2["signature"], {"name": "impact_small", "declared": True})
        self.assertEqual(names(kept2).count("impact_small"), 5)


class RealPieceTests(unittest.TestCase):
    """The cue lists of three pieces as they sat in the queue on 21 Dec (dense), measured with the gate and thinned with the profile."""

    PIECES = {  # episode: (cues, hits, hits per minute, micro share, hits in the busiest window)
        "2026-12-21-magnitude-short": (381, 372, 733.8, 0.81, 368),
        "2026-12-20-ladybird-short": (341, 339, 599.0, 0.51, 310),
        "2026-12-19-deskdive": (444, 429, 273.2, 0.70, 422),
    }

    def test_the_dense_pieces_fail_the_density_gate_with_the_measured_numbers(self):
        for ep, (n, hits, per_min, micro, window) in self.PIECES.items():
            cues, dur, _ = fixture(ep)
            m = S.measure(cues, dur, S.kind_of(ep), CAT)
            self.assertEqual((len(cues), m["hits"], m["hits_per_min"], round(m["micro_share"], 2), m["max_in_window"]), (n, hits, per_min, micro, window), ep)
            self.assertFalse(m["ok"], ep)
            self.assertTrue(any(v.startswith("S1") for v in m["violations"]) and any(v.startswith("S2") for v in m["violations"]), ep)

    def test_the_profile_brings_each_one_inside_the_policy_with_room_to_spare(self):
        for ep in self.PIECES:
            cues, dur, beats = fixture(ep)
            kind = S.kind_of(ep)
            kept, rep = S.sparsify(cues, dur, kind, CAT, beats=beats)
            m = S.measure(kept, dur, kind, CAT, rep["signature"]["name"])
            self.assertTrue(m["ok"], (ep, m["violations"]))
            lim = S.LIMITS[kind]
            self.assertLessEqual(m["hits_per_min"], lim["per_min"] * 0.7 + 0.5, ep)
            self.assertLessEqual(m["max_in_window"], int(lim["window_hits"] * 0.7), ep)
            self.assertGreaterEqual(m["hits"], 10, ep)  # still a piece with sound design, not a silent one
            self.assertGreaterEqual(m["by_role"].get("transition", 0), 5, ep)
            self.assertGreaterEqual(m["by_role"].get("accent", 0), 4, ep)
            self.assertLessEqual(m["micro_share"], 0.25, ep)
            if kind == "short":  # a Short opens with a hit; the order of S4 keeps impacts over the hook hit, so a video may lose one that sat among louder impacts
                self.assertTrue(any(c["t"] <= S.HOOK_S and c.get("mode") != "bed" for c in kept), ep + ": the hook hit in the first 2 s")

    def test_magnitude_short_keeps_its_stamps_and_loses_its_typewriter(self):
        cues, dur, beats = fixture("2026-12-21-magnitude-short")
        kept, rep = S.sparsify(cues, dur, "short", CAT, beats=beats)
        self.assertEqual((rep["before"]["hits"], rep["after"]["hits"]), (372, 14))
        n = names(kept)
        self.assertGreaterEqual(sum(x in ("heavy_stamp", "thunk_stamp", "thump", "paper_slap") for x in n), 5)
        self.assertEqual(sum(x in ("ticker_tick", "key_mech", "key_click", "ui_tick") for x in n), 0)


@unittest.skipIf(np is None, "numpy missing")
class VoiceOverEffectsTests(unittest.TestCase):
    SR = 48000

    def signals(self, effect_gain, in_pauses=False):
        rng = np.random.default_rng(7)
        n = 20 * self.SR
        voice = np.zeros(n)
        for s in range(0, 20, 2):  # 1 s of speech, 1 s of pause
            a = s * self.SR
            voice[a:a + self.SR] = rng.normal(0, 0.1, self.SR)
        sfx = np.zeros(n)
        for s in range(0, 20, 2):  # a 0.2 s burst in the middle of the speech, or in the middle of the pause
            a = int((s + (1.4 if in_pauses else 0.4)) * self.SR)
            sfx[a:a + int(0.2 * self.SR)] = rng.normal(0, effect_gain, int(0.2 * self.SR))
        return voice, sfx

    def test_loud_effects_under_speech_fail_and_trimming_by_the_advised_amount_passes(self):
        voice, sfx = self.signals(0.1)  # an effect burst as loud as the voice itself
        m = S.voice_over_sfx(voice, sfx, self.SR)
        self.assertFalse(S.level_ok(m))
        self.assertLess(m["median"], 8.0)
        need = S.trim_needed_db(m)
        self.assertGreater(need, 3.0)
        self.assertTrue(S.level_ok(S.voice_over_sfx(voice, sfx * 10 ** (-need / 20), self.SR)))

    def test_quiet_effects_pass_without_a_trim(self):
        voice, sfx = self.signals(0.004)  # about 28 dB under the voice
        m = S.voice_over_sfx(voice, sfx, self.SR)
        self.assertTrue(S.level_ok(m))
        self.assertEqual(S.trim_needed_db(m), 0.0)
        self.assertGreater(m["median"], 20.0)

    def test_effects_in_the_pauses_do_not_mask_the_voice(self):
        voice, sfx = self.signals(0.5, in_pauses=True)  # loud, but only where nobody speaks
        m = S.voice_over_sfx(voice, sfx, self.SR)
        self.assertIsNone(m["median"])
        self.assertTrue(S.level_ok(m))

    def test_a_voice_stem_without_speech_is_not_measured(self):
        self.assertIsNone(S.voice_over_sfx(np.zeros(self.SR * 3), np.zeros(self.SR * 3), self.SR))


@unittest.skipUnless(np is not None, "needs numpy")
class MusicPolicyTests(unittest.TestCase):
    """analysis/music_policy.py (RUNBOOK section 18, S9-S11, owner 22 Dec): the music never distracts."""

    SR = 48000

    def signals(self, bed_level):
        """10 s: speech 1-3.0 s and 3.3-5.0 s (a 0.3 s gap between two sentences), a pause to 10 s; a steady bed"""
        rng = np.random.default_rng(1)
        t = np.arange(10 * self.SR) / self.SR
        speech = ((t >= 1) & (t < 3.0)) | ((t >= 3.3) & (t < 5.0))
        voice = (rng.normal(0, 0.1, len(t)) * speech).astype(np.float32)
        bed = rng.normal(0, bed_level, (2, len(t))).astype(np.float32)
        return voice[None, :], bed, t

    def db(self, x, t, a, b):
        return float(10 * np.log10((x[:, (t >= a) & (t < b)].astype(np.float64) ** 2).mean()))

    def test_a_loud_bed_is_levelled_to_the_new_band(self):
        M = load_music_policy()
        voice, bed, t = self.signals(0.1)  # as loud as the voice
        out, info = M.apply(voice, bed, self.SR)
        m = M.measure(voice, out, self.SR)
        self.assertTrue(M.ok(m), m)
        self.assertTrue(13 <= m["median"] <= 18 and m["p10"] >= 8 and 7 <= m["pause"] <= 12, m)
        self.assertTrue(np.all(np.abs(out) <= np.abs(bed) + 1e-9))

    def test_a_bed_that_drops_in_a_pause_is_tamed_there_only(self):
        M = load_music_policy()
        voice, bed, t = self.signals(0.02)
        bed[:, (t >= 6.5) & (t < 7.5)] *= 4  # a drop of 12 dB in the pause
        out, _ = M.apply(voice, bed, self.SR)
        m = M.measure(voice, out, self.SR)
        self.assertTrue(M.ok(m), m)
        self.assertLess(self.db(out, t, 6.6, 7.4) - self.db(out, t, 1.5, 2.5), 10)  # the drop no longer jumps out of the bed

    def test_the_duck_holds_through_the_gap_between_two_sentences_and_opens_in_the_pause(self):
        M = load_music_policy()
        voice, bed, t = self.signals(0.02)
        out, _ = M.apply(voice, bed, self.SR)
        speaking, gap, pause = self.db(out, t, 1.5, 2.5), self.db(out, t, 3.05, 3.25), self.db(out, t, 6.5, 7.5)
        self.assertAlmostEqual(gap, speaking, delta=1.0)  # no swell between words: no pumping
        self.assertGreater(pause, speaking + 3)

    def test_a_bed_too_quiet_to_be_heard_is_raised(self):
        M = load_music_policy()
        voice, bed, _ = self.signals(0.004)  # about 28 dB under the voice
        out, info = M.apply(voice, bed, self.SR)
        m = M.measure(voice, out, self.SR)
        self.assertTrue(M.ok(m), m)
        self.assertGreater(info["speech_gain_db"], 10)

    def test_the_gate_refuses_a_bed_that_is_too_quiet_or_too_loud(self):
        M = load_music_policy()
        good = {"median": 15.0, "p10": 9.0, "pause": 9.0}
        self.assertTrue(M.ok(good))
        for bad in ({"median": 21.0}, {"median": 11.0}, {"p10": 7.0}, {"pause": 17.6}, {"pause": 3.2}, {"opening": 22.0}):
            self.assertFalse(M.ok({**good, **bad}), bad)

    def test_music_missing_under_the_hook_fails_although_the_median_passes(self):
        M = load_music_policy()
        rng = np.random.default_rng(2)
        t = np.arange(30 * self.SR) / self.SR
        voice = (rng.normal(0, 0.1, len(t)) * ((t >= 1) & (t < 29))).astype(np.float32)[None, :]
        bed = rng.normal(0, 0.1 * 10 ** (-15 / 20), (2, len(t))).astype(np.float32)
        bed[:, t < 9] *= 10 ** (-8 / 20)  # a bass-and-ride intro: 23 dB under
        m = M.measure(voice, bed, self.SR)
        self.assertTrue(13 <= m["median"] <= 18, m)
        self.assertGreater(m["opening"], 20)
        self.assertFalse(M.ok(m), m)

    def test_a_short_may_drop_its_music_once_for_a_moment(self):
        M = load_music_policy()
        g = M.drop_gain(self.SR * 3, self.SR, [1.0, 1.5], "2027-01-03-x-short")
        self.assertEqual([float(g[int(t * self.SR)]) for t in (0.99, 1.25, 1.51)], [1.0, 0.0, 1.0])
        for drop, name in (([1.0, 2.0], "x-short"), ([1.0, 1.5], "2027-01-03-x")):  # too long; a long video
            with self.assertRaises(SystemExit):
                M.drop_gain(self.SR * 3, self.SR, drop, name)

    def test_new_episodes_get_a_bed_felt_more_than_heard_with_no_jump_in_the_pauses(self):
        M = load_music_policy()  # owner, 30 Dec (FEEDBACK-30DEC B)
        self.assertFalse(M.quiet("2026-12-29-freewebsites-short"))
        P = M.profile("2026-12-30-freewebsites-v2")
        voice, bed, _ = self.signals(0.1)
        out, _ = M.apply(voice, bed, self.SR, P)
        m = M.measure(voice, out, self.SR)
        self.assertTrue(M.ok(m, P) and m["median"] >= 22 and m["pause"] >= 21, m)
        self.assertFalse(M.ok({"median": 15.0, "p10": 14.0, "pause": 23.0}, P))  # the old level is too loud now


@unittest.skipUnless(VENV_PY.exists(), "the synth needs scipy (venv-media)")
class MusicLeadTests(unittest.TestCase):
    def test_the_bed_is_drum_free_unless_percussion_is_asked_for(self):
        with tempfile.TemporaryDirectory() as d:
            r = subprocess.run([str(VENV_PY), str(MAKE_MUSIC), "--out", d, "--seconds", "12", "--mood", "lofi-warm"], capture_output=True, text=True, timeout=600)
            self.assertEqual(r.returncode, 0, r.stderr[-1500:])
            meta = json.loads((Path(d) / "music_meta.json").read_text(encoding="utf-8"))
            events = json.loads((Path(d) / "music_events.json").read_text(encoding="utf-8"))
        self.assertEqual((meta["percussion"], meta["mood"], meta["requested_mood"]), (False, "warm-pad", "lofi-warm"))
        self.assertEqual(events["kicks"] + events["snares"], [])
        script = f"""
import importlib.util, sys
import numpy as np
sys.path.insert(0, {str(ANALYSIS)!r})
spec = importlib.util.spec_from_file_location("make_music_under_test", {str(MAKE_MUSIC)!r})
M = importlib.util.module_from_spec(spec); spec.loader.exec_module(M)
r = M.render("soft-keys", 12.0, seed=5)
print(r["meta"]["mood"], float(np.abs(r["stems"]["drums"]).max() + np.abs(r["stems"]["fx"]).max()), float(np.abs(r["audio"]).max()))
"""
        r = subprocess.run([str(VENV_PY), "-c", script], capture_output=True, text=True, timeout=600)
        self.assertEqual(r.returncode, 0, r.stderr[-1500:])
        mood, drums, peak = r.stdout.split()[-3:]
        self.assertEqual((mood, float(drums)), ("soft-keys", 0.0))
        self.assertGreater(float(peak), 0.05)

    def test_the_lead_is_silent_under_the_voice(self):
        script = f"""
import importlib.util, sys
import numpy as np
sys.path.insert(0, {str(ANALYSIS)!r})
spec = importlib.util.spec_from_file_location("make_music_under_test", {str(MAKE_MUSIC)!r})
M = importlib.util.module_from_spec(spec); spec.loader.exec_module(M)
plain = M.render("chiptune-arcade", 12.0, seed=5, percussion=True)["stems"]["lead"]  # this lead plays from 5.0 s to 9.6 s
muted = M.render("chiptune-arcade", 12.0, voice_windows=[(6.0, 7.5)], voice_dip_db=0, seed=5, percussion=True)["stems"]["lead"]
sr = 48000
rms = lambda x, a, b: float(np.sqrt((x[:, int(a * sr):int(b * sr)] ** 2).mean()))
print(rms(plain, 6.0, 7.6), rms(muted, 6.0, 7.6), rms(muted, 5.0, 5.7) / rms(plain, 5.0, 5.7), rms(muted, 8.4, 9.6) / rms(plain, 8.4, 9.6))
"""
        r = subprocess.run([str(VENV_PY), "-c", script], capture_output=True, text=True, timeout=600)
        self.assertEqual(r.returncode, 0, r.stderr[-1500:])
        was, under, before, after = map(float, r.stdout.split()[-4:])
        self.assertGreater(was, 1e-2)
        self.assertLess(under, 1e-6)
        for ratio in (before, after):  # before and after the voice the lead plays as it did (only the master gain differs)
            self.assertTrue(0.7 < ratio < 1.5, ratio)

    def test_the_voice_dip_holds_through_a_short_gap_between_two_sentences(self):
        script = f"""
import importlib.util, sys
sys.path.insert(0, {str(ANALYSIS)!r})
spec = importlib.util.spec_from_file_location("make_music_under_test", {str(MAKE_MUSIC)!r})
M = importlib.util.module_from_spec(spec); spec.loader.exec_module(M)
masks = []
M.SP.voice_dip = lambda mix, mask, depth: (masks.append(mask), mix)[1]
M.render("chiptune-arcade", 8.0, voice_windows=[(1.0, 2.0), (2.4, 3.4)], voice_dip_db=3.0, seed=5, percussion=True)
print(float(masks[0][int(2.3 * 48000)]), float(masks[0][int(5.0 * 48000)]))
"""
        r = subprocess.run([str(VENV_PY), "-c", script], capture_output=True, text=True, timeout=600)
        self.assertEqual(r.returncode, 0, r.stderr[-1500:])
        gap, after = map(float, r.stdout.split()[-2:])
        self.assertGreater(gap, 0.9)  # MISTAKES M69: the dip opened in every gap and the music swelled
        self.assertLess(after, 0.1)

    def test_a_bed_under_a_voice_keeps_no_sub_bass_that_phones_cannot_play(self):
        script = f"""
import importlib.util, sys
import numpy as np
sys.path.insert(0, {str(ANALYSIS)!r})
spec = importlib.util.spec_from_file_location("make_music_under_test", {str(MAKE_MUSIC)!r})
M = importlib.util.module_from_spec(spec); spec.loader.exec_module(M)
def low(a):  # share of the energy below 90 Hz, mono
    s = np.abs(np.fft.rfft(a.mean(axis=0))) ** 2
    f = np.fft.rfftfreq(a.shape[1], 1 / 48000)
    return float(s[f < 90].sum() / s.sum())
print(low(M.render("mission-control", 12.0, seed=5, percussion=True)["audio"]), low(M.render("mission-control", 12.0, voice_windows=[(1.0, 11.0)], seed=5, percussion=True)["audio"]))
"""
        r = subprocess.run([str(VENV_PY), "-c", script], capture_output=True, text=True, timeout=600)
        self.assertEqual(r.returncode, 0, r.stderr[-1500:])
        plain, under = map(float, r.stdout.split()[-2:])
        self.assertGreater(plain, 0.2)  # this mood has a deep bass
        self.assertLess(under, 0.08)


class CueHelperTests(unittest.TestCase):
    def sheet(self):
        words = lambda t0: [{"w": w, "start": t0 + 0.3 * i, "end": t0 + 0.3 * i + 0.25} for i, w in enumerate(["one", "two", "three", "four"])]
        lines = [{"text": "one two three four", "start": 1.0 + 3 * k, "end": 2.2 + 3 * k, "words": words(1.0 + 3 * k)} for k in range(4)]
        audio = {"duration": 14.0, "beats": [0.5 * i for i in range(28)], "downbeats": [2.0 * i for i in range(7)], "bpm": 120, "grid_source": "music_meta"}
        return load_cues_lib().Sheet(lines=lines, audio=audio, dur=14.0)

    def test_a_burst_is_one_cue_by_default(self):
        s = self.sheet()
        os.environ.pop("SFX_PROFILE", None)
        s.on_words("one two", ["one", "two", "three"], "ui_blip", -23)
        s.ticks(2.0, 5.0, 30, "ui_tick", -30, 0.9, 1.5)
        s.on_beats(2.0, 8.0, "ui_tick", -30)
        self.assertEqual([c["name"] for c in s.cues], ["ui_blip", "ui_tick", "ui_tick"])

    def test_each_true_or_the_dense_profile_brings_every_item_back(self):
        s = self.sheet()
        s.on_words("one two", ["one", "two", "three"], "ui_blip", -23, each=True)
        s.ticks(2.0, 5.0, 30, "ui_tick", -30, each=True)
        s.on_beats(2.0, 8.0, "ui_tick", -30, each=True)
        self.assertEqual(len(s.cues), 3 + 30 + 12)
        d = self.sheet()
        os.environ["SFX_PROFILE"] = "dense"
        try:
            d.on_words("one two", ["one", "two", "three"], "ui_blip", -23)
            d.ticks(2.0, 5.0, 30, "ui_tick", -30)
        finally:
            os.environ.pop("SFX_PROFILE", None)
        self.assertEqual(len(d.cues), 33)

    def test_one_cue_per_cut_stays_one_cue_per_cut(self):
        s = self.sheet()
        s.at_cuts("whoosh_soft", -24)
        self.assertEqual(len(s.cues), 3)


SHEET = '''
from cues_lib import Sheet
S = Sheet(globals())
for i, name in enumerate(["whoosh_soft", "whoosh_fast", "ui_swipe"]):
    S.hit(S.cuts()[i] + 0.04, name, -22)
S.on_line("one", "impact_small", -16)
S.on_words("two", ["one", "two", "three", "four"], "ui_blip", -23)
S.ticks(S.t("three"), S.t("three") + 1.2, 12, "ui_tick", -28, 0.9, 1.4)
typing("key_click", 7.0, 8.5, -24)
bed("room_tone", 0.0, DUR, -42)
%(extra)s
'''


@unittest.skipUnless((KIT / "audio/sfx").is_dir() and shutil.which("ffmpeg") and np is not None, "needs the sound library, ffmpeg and numpy")
class MixEndToEndTests(unittest.TestCase):
    """sfx_mix.py on a 12 s synthetic Short in a throw-away kit root, then the real qa_audio.py (venv-media) and gate_report.py on the result."""

    EP = "2026-12-22-sparse-test-short"
    SR = 48000

    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.root = Path(cls.tmp.name) / "kit"
        (cls.root / "analysis").mkdir(parents=True)
        (cls.root / "audio").mkdir()
        os.symlink(KIT / "audio/sfx", cls.root / "audio/sfx")
        for src, dst in ((ANALYSIS / "ep.py", "ep.py"), (CUES_LIB, "cues_lib.py"), (SFX_SPARSE, "sfx_sparse.py"), (SFX_MIX, "sfx_mix.py"),
                         (ANALYSIS / "sfx_catalog.json", "sfx_catalog.json"), (QA_AUDIO, "qa_audio.py"), (MUSIC_POLICY, "music_policy.py")):
            shutil.copy(src, cls.root / "analysis" / dst)
        cls.py = str(VENV_PY if VENV_PY.exists() else sys.executable)

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def make_episode(self, name, extra=""):
        ep = self.root / "episodes" / name
        (ep / "data").mkdir(parents=True)
        (ep / "audio").mkdir()
        (ep / "episode.json").write_text("{}", encoding="utf-8")
        words = lambda t0: [{"w": w, "start": round(t0 + 0.3 * i, 3), "end": round(t0 + 0.3 * i + 0.25, 3)} for i, w in enumerate(["one", "two", "three", "four"])]
        lines = [{"text": t, "start": 1.0 + 2.5 * k, "end": 2.2 + 2.5 * k, "words": words(1.0 + 2.5 * k)} for k, t in enumerate(["one two three four", "two one", "three and more", "four last"])]
        (ep / "data/lyrics.json").write_text(json.dumps({"lines": lines}), encoding="utf-8")
        (ep / "data/audio.json").write_text(json.dumps({"duration": 12.0, "beats": [0.5 * i for i in range(24)], "downbeats": [2.0 * i for i in range(6)], "bpm": 120, "grid_source": "music_meta"}), encoding="utf-8")
        rng = np.random.default_rng(3)
        voice = np.zeros(12 * self.SR)
        for k in range(4):  # speech-like noise in the four lines
            a = int((1.0 + 2.5 * k) * self.SR)
            voice[a:a + int(1.2 * self.SR)] = rng.normal(0, 0.1, int(1.2 * self.SR))
        with wave.open(str(ep / "audio/voiceover.mp3"), "wb") as f:  # a wav under the name the kit reads (ffmpeg decodes by content)
            f.setnchannels(1); f.setsampwidth(2); f.setframerate(self.SR)
            f.writeframes((np.clip(voice, -1, 1) * 32767).astype("<i2").tobytes())
        (ep / "sfx_cues.py").write_text(SHEET % {"extra": extra}, encoding="utf-8")
        return ep

    def mix(self, ep, profile=None):
        env = {**os.environ, "EPISODE": ep.name}
        env.pop("SFX_PROFILE", None)
        if profile:
            env["SFX_PROFILE"] = profile
        r = subprocess.run([self.py, str(self.root / "analysis/sfx_mix.py"), "--stems"], cwd=self.root, env=env, capture_output=True, text=True, timeout=300)
        self.assertEqual(r.returncode, 0, r.stdout[-800:] + r.stderr[-800:])
        return r.stdout

    def cues(self, ep):
        return json.loads((ep / "out/sfx_cues.json").read_text(encoding="utf-8"))

    def test_dense_and_sparse_mixes_of_one_sheet(self):
        ep = self.make_episode(self.EP)
        self.mix(ep, "dense")
        dense = self.cues(ep)
        self.assertEqual(json.loads((ep / "out/sound_report.json").read_text())["profile"], "dense")
        count = lambda cues, n: sum(c["name"] == n for c in cues)
        self.assertEqual((count(dense, "ui_blip"), count(dense, "ui_tick")), (4, 12))  # a blip per word, a tick per step: the old helpers
        self.assertGreater(count(dense, "key_click"), 10)  # typing() strikes at every step
        out = self.mix(ep)
        sparse = self.cues(ep)
        rep = json.loads((ep / "out/sound_report.json").read_text())
        self.assertEqual(rep["profile"], "sparse")
        self.assertEqual(rep["before"]["hits"], 7)  # the helpers already cued ONE hit per burst: 3 transitions, 1 impact, 1 blip, 1 tick, 1 key strike
        self.assertLessEqual(rep["after"]["hits"], 5)  # 70 % of the 40 a minute a Short may have, in 12 s
        self.assertEqual(count(sparse, "key_click") + count(sparse, "ui_blip") + count(sparse, "ui_tick"), 1)  # micro sounds: a quarter of the hits at most
        self.assertTrue(S.measure(sparse, 12.0, "short", CAT, rep["signature"]["name"])["ok"])
        self.assertIn("sparse profile", self.mix_dry(ep))
        self.assertIn("room_tone", [c["name"] for c in sparse])
        for stem in ("voice", "sfx", "sfx_hits"):
            self.assertTrue((ep / f"out/stems/{stem}.wav").exists(), stem)
        self.assertIn("wrote out/mix.wav", out)

    def mix_dry(self, ep):
        env = {**os.environ, "EPISODE": ep.name}
        env.pop("SFX_PROFILE", None)
        return subprocess.run([self.py, str(self.root / "analysis/sfx_mix.py"), "--dry"], cwd=self.root, env=env, capture_output=True, text=True, timeout=120).stdout

    def test_a_mix_louder_than_the_policy_is_trimmed_never_raised(self):
        ep = self.make_episode("2026-12-22-loud-test-short", extra='cue(1.3, "impact_large", -1.0)\ncue(3.8, "impact_large", -1.0)\ncue(6.3, "impact_large", -1.0)')
        self.mix(ep)
        lv = json.loads((ep / "out/sound_report.json").read_text())["level"]
        self.assertLess(lv["trim_db"], -1.0)  # only ever a trim, never a boost
        self.assertTrue(S.level_ok(lv["voice_over_sfx_after"]), lv)
        self.assertFalse(S.level_ok(lv["voice_over_sfx_before"]), lv)

    def qa(self, ep):
        r = subprocess.run([self.py, str(self.root / "analysis/qa_audio.py"), str(ep / "out/mix.wav"), "--episode", ep.name, "--no-whisper"], cwd=self.root, capture_output=True, text=True, timeout=300)
        rows = {ln[6:18].strip(): ln[:5].strip() for ln in r.stdout.splitlines() if ln[:5].strip() in ("PASS", "FAIL", "SKIP")}
        return r.returncode, rows, r.stdout

    @unittest.skipUnless(VENV_PY.exists(), "qa_audio.py needs scipy (venv-media)")
    def test_a_loud_music_bed_is_levelled_and_ducked_and_the_music_gate_checks_it(self):
        ep = self.make_episode("2026-12-22-music-test-short")
        rng = np.random.default_rng(9)
        bed = rng.normal(0, 0.2, 12 * self.SR)  # a bed as loud as the voice, in the pauses too
        with wave.open(str(ep / "audio/bed.wav"), "wb") as f:
            f.setnchannels(1); f.setsampwidth(2); f.setframerate(self.SR)
            f.writeframes((np.clip(bed, -1, 1) * 32767).astype("<i2").tobytes())
        (ep / "episode.json").write_text(json.dumps({"music": {"file": "bed.wav", "db": -6, "duck": 6}}), encoding="utf-8")
        self.mix(ep)
        report = json.loads((ep / "out/sound_report.json").read_text())
        self.assertIn(report["loudnorm"], ("linear", "dynamic"))  # MISTAKES M64: a silent fallback to dynamic mode is now written down
        info = report["music"]
        self.assertTrue(13 <= info["median"] <= 18 and info["p10"] >= 8 and (info["pause"] is None or 7 <= info["pause"] <= 12), info)
        rc, rows, out = self.qa(ep)
        self.assertEqual(rows.get("voice>music"), "PASS", out)
        with wave.open(str(ep / "out/stems/music.wav"), "rb") as f:
            params, frames = f.getparams(), np.frombuffer(f.readframes(f.getnframes()), "<i2")
        for change in (8, -8):  # the same bed 8 dB louder (distracting) or 8 dB quieter (nobody hears it)
            with wave.open(str(ep / "out/stems/music.wav"), "wb") as f:
                f.setparams(params)
                f.writeframes(np.clip(frames * 10 ** (change / 20), -32767, 32767).astype("<i2").tobytes())
            rc, rows, out = self.qa(ep)
            self.assertEqual((rc, rows.get("voice>music")), (1, "FAIL"), (change, out))

    @unittest.skipUnless(VENV_PY.exists(), "qa_audio.py needs scipy (venv-media)")
    def test_a_new_episode_needs_a_drum_free_bed(self):
        ep = self.make_episode("2026-12-30-quiet-test-short")
        bed = np.random.default_rng(9).normal(0, 0.05, 12 * self.SR)
        with wave.open(str(ep / "audio/bed.wav"), "wb") as f:
            f.setnchannels(1); f.setsampwidth(2); f.setframerate(self.SR)
            f.writeframes((np.clip(bed, -1, 1) * 32767).astype("<i2").tobytes())
        (ep / "episode.json").write_text(json.dumps({"music": {"file": "bed.wav", "drop": [2.5, 3.0]}}), encoding="utf-8")
        (ep / "audio/music_meta.json").write_text(json.dumps({"percussion": True}), encoding="utf-8")
        self.mix(ep)
        with wave.open(str(ep / "out/stems/music.wav"), "rb") as f:
            music = np.frombuffer(f.readframes(f.getnframes()), "<i2").reshape(-1, f.getnchannels())
        self.assertEqual(int(np.abs(music[int(2.55 * self.SR):int(2.95 * self.SR)]).max()), 0)  # the Short's one drop
        rc, rows, out = self.qa(ep)
        self.assertEqual((rc, rows.get("voice>music"), rows.get("drum-free")), (1, "PASS", "FAIL"), out)
        (ep / "audio/music_meta.json").write_text(json.dumps({"percussion": False}), encoding="utf-8")
        rc, rows, out = self.qa(ep)
        self.assertEqual(rows.get("drum-free"), "PASS", out)
        self.assertNotIn("licence", rows)  # the licence rule starts with episodes of 2 Jan

    @unittest.skipUnless(VENV_PY.exists(), "qa_audio.py needs scipy (venv-media)")
    def test_a_generated_bed_is_not_enough_from_2_january(self):
        ep = self.make_episode("2027-01-02-licence-test-short")
        bed = np.random.default_rng(9).normal(0, 0.05, 12 * self.SR)
        with wave.open(str(ep / "audio/bed.wav"), "wb") as f:
            f.setnchannels(1); f.setsampwidth(2); f.setframerate(self.SR)
            f.writeframes((np.clip(bed, -1, 1) * 32767).astype("<i2").tobytes())
        (ep / "episode.json").write_text(json.dumps({"music": {"file": "bed.wav"}}), encoding="utf-8")
        (ep / "audio/music_meta.json").write_text(json.dumps({"percussion": False, "mood": "warm-pad"}), encoding="utf-8")
        self.mix(ep)
        rc, rows, out = self.qa(ep)
        self.assertEqual((rc, rows.get("licence")), (1, "FAIL"), out)
        (ep / "audio/music_meta.json").write_text(json.dumps({"percussion": False, "license": "https://creativecommons.org/licenses/by/4.0/",
                                                             "source": "Kevin MacLeod, incompetech.com: Morning"}), encoding="utf-8")
        rc, rows, out = self.qa(ep)
        self.assertEqual(rows.get("licence"), "PASS", out)

    @unittest.skipUnless(VENV_PY.exists(), "qa_audio.py needs scipy (venv-media)")
    def test_qa_audio_turns_the_profile_into_two_gates(self):
        ep = self.make_episode("2026-12-22-gate-test-short")
        self.mix(ep)
        rc, rows, out = self.qa(ep)
        self.assertEqual((rows["sfx_density"], rows["voice>sfx"]), ("PASS", "PASS"), out)
        self.assertEqual(rows["sfx_audible"], "PASS", out)  # every hit of the sparse mix was measured and is heard
        (ep / "sfx_cues.py").write_text(SHEET % {"extra": "for i in range(60):\n    cue(1.0 + 0.18 * i, 'ui_tick', -26)"}, encoding="utf-8")  # a really dense sheet, mixed the old way
        self.mix(ep, "dense")
        rc, rows, out = self.qa(ep)
        self.assertEqual(rows["sfx_density"], "FAIL", out)
        self.assertEqual(rows["sfx_audible"], "SKIP", out)  # the dense profile writes no audibility: nothing to judge, and never a pass by accident
        self.assertEqual(rc, 1)
        self.assertIn("S1", out)

    @unittest.skipUnless(VENV_PY.exists(), "qa_audio.py needs scipy (venv-media)")
    def test_qa_audio_fails_effects_that_mask_the_voice_until_they_are_trimmed(self):
        ep = self.make_episode("2026-12-22-masking-test-short", extra='cue(1.3, "impact_large", -1.0)\ncue(3.8, "impact_large", -1.0)\ncue(6.3, "impact_large", -1.0)')
        self.mix(ep, "dense")  # the old mix does not trim
        rc, rows, out = self.qa(ep)
        self.assertEqual(rows["voice>sfx"], "FAIL", out)
        self.assertIn("under the voice (median)", out)
        self.mix(ep)
        rc, rows, out = self.qa(ep)
        self.assertEqual(rows["voice>sfx"], "PASS", out)

    @unittest.skipUnless(VENV_PY.exists(), "qa_audio.py needs scipy (venv-media)")
    def test_a_missing_cue_list_fails_the_density_gate_instead_of_skipping_it(self):
        ep = self.make_episode("2026-12-22-nocues-test-short")
        self.mix(ep)
        (ep / "out/sfx_cues.json").unlink()
        rc, rows, out = self.qa(ep)
        self.assertEqual(rows["sfx_density"], "FAIL", out)

    # a riser cut to its first 0.3 s plays only its quiet start (about 40 dB under its peak): the SolidCraft 'length=0.3' mistake, MISTAKES M30
    SILENT = 'cue(5.0, "rise_long", -18, length=0.3)'

    def test_a_silent_hit_is_found_by_the_dry_run_and_written_to_the_report(self):
        ep = self.make_episode("2026-12-22-silent-test-short", extra=self.SILENT)
        self.assertIn("SILENT rise_long at 5.00s", self.mix_dry(ep))
        self.mix(ep)
        aud = json.loads((ep / "out/sound_report.json").read_text())["audibility"]
        self.assertEqual([(d["name"], d["t"]) for d in aud["dead"]], [("rise_long", 5.0)])
        self.assertLess(aud["dead"][0]["peak_db"], aud["dead_below_db"])
        self.assertGreater(aud["checked"], 3)  # the other hits of the sheet were measured and are heard
        ok = self.make_episode("2026-12-22-audible-test-short", extra='cue(5.0, "rise_long", -18)')
        self.assertNotIn("SILENT", self.mix_dry(ok))
        self.mix(ok)
        self.assertEqual(json.loads((ok / "out/sound_report.json").read_text())["audibility"]["dead"], [])

    @unittest.skipUnless(VENV_PY.exists(), "qa_audio.py needs scipy (venv-media)")
    def test_qa_audio_fails_a_silent_hit_and_passes_once_the_cut_is_gone(self):
        ep = self.make_episode("2026-12-22-silentgate-test-short", extra=self.SILENT)
        self.mix(ep)
        rc, rows, out = self.qa(ep)
        self.assertEqual((rc, rows["sfx_audible"], rows["sfx_density"]), (1, "FAIL", "PASS"), out)  # only the audibility fails
        self.assertIn("SILENT", out)
        (ep / "sfx_cues.py").write_text(SHEET % {"extra": 'cue(5.0, "rise_long", -18)'}, encoding="utf-8")
        self.mix(ep)
        rc, rows, out = self.qa(ep)
        self.assertEqual(rows["sfx_audible"], "PASS", out)
        self.assertEqual(rc, 0, out)

    @unittest.skipUnless(VENV_PY.exists(), "qa_audio.py needs scipy (venv-media)")
    def test_music_that_collapses_on_the_end_card_fails(self):
        for name, stop, want in (("2026-12-22-endok-test-short", 12.0, "PASS"), ("2026-12-22-enddead-test-short", 9.8, "FAIL")):
            ep = self.make_episode(name)
            bed = np.random.default_rng(9).normal(0, 0.1, 12 * self.SR)
            bed[int(stop * self.SR):] = 0
            with wave.open(str(ep / "audio/bed.wav"), "wb") as f:
                f.setnchannels(1); f.setsampwidth(2); f.setframerate(self.SR)
                f.writeframes((np.clip(bed, -1, 1) * 32767).astype("<i2").tobytes())
            (ep / "episode.json").write_text(json.dumps({"music": {"file": "bed.wav", "db": -6, "duck": 6}}), encoding="utf-8")
            self.mix(ep)
            _, rows, out = self.qa(ep)
            self.assertEqual(rows.get("end card"), want, out)

    @unittest.skipUnless(VENV_PY.exists(), "qa_audio.py needs scipy (venv-media)")
    def test_a_bass_only_hook_hit_fails_the_audibility_gate(self):
        # phones barely play impacts: the library's impact_* sounds have under 10 % of their energy above 315 Hz (MISTAKES M112, M125)
        bad = self.make_episode("2026-12-22-phone-test-short", extra='cue(0.0, "impact_medium", -14)')
        self.assertIn("PHONE impact_medium at 0.00s", self.mix_dry(bad))
        self.mix(bad)
        rc, rows, out = self.qa(bad)
        self.assertEqual((rc, rows["sfx_audible"]), (1, "FAIL"), out)
        ok = self.make_episode("2026-12-22-phoneok-test-short", extra='cue(0.0, "camera_shutter", -14)')
        self.assertNotIn("PHONE", self.mix_dry(ok))
        self.mix(ok)
        self.assertEqual(json.loads((ok / "out/sound_report.json").read_text())["audibility"]["phone_fail"], [])

    @unittest.skipUnless(VENV_PY.exists(), "gate_report.py needs the venv-media packages")
    def test_gate_report_shows_both_gates_and_a_failed_one_fails_the_piece(self):
        ep = self.root / "episodes/2026-12-22-report-test-short"
        (ep / "out/gate_logs").mkdir(parents=True)
        (ep / "out/final.mp4").write_bytes(b"x")
        summary = {"pass": False, "lufs": -14.0, "true_peak_db": -1.5, "lra": 2.0, "silence_max_s": 0.1, "similarity": 0.99, "voice_over_music_db": 15.0,
                   "checks": {"loudness": "PASS", "sfx_density": "FAIL", "voice>sfx": "PASS", "sfx_audible": "FAIL"},
                   "sound": {"stem": "sfx_hits.wav", "voice_over_sfx": {"median": 21.5, "p10": 9.1, "windows": 300, "active": 120},
                             "sfx_density": {"kind": "short", "hits": 372, "hits_per_min": 733.8, "max_in_window": 368, "window_s": 30.0, "textures": 8, "micro_share": 0.81, "violations": ["S1 372 hits"]},
                             "sfx_audible": {"checked": 40, "dead": [{"t": 5.0, "name": "rise_long", "peak_db": -60.1}], "quiet": [], "dead_below_db": -55.0, "quiet_below_db": -45.0}}}
        (ep / "out/gate_logs/qa_audio.txt").write_text("FAIL  sfx_density  S1 372 hits\n" + json.dumps(summary) + "\n", encoding="utf-8")
        r = subprocess.run([self.py, str(GATE_REPORT), "assemble", str(ep), "--logs", str(ep / "out/gate_logs"), "--rc-lint", "0", "--rc-audio", "1", "--rc-video", "0"],
                           capture_output=True, text=True, timeout=120)
        self.assertIn("sfx_density   FAIL", r.stdout)
        self.assertIn("voice>sfx     PASS", r.stdout)
        self.assertIn("sfx_audible   FAIL", r.stdout)
        self.assertIn("1 silent", r.stdout)
        self.assertIn("rise_long@5.00s -60 dBFS", r.stdout)
        self.assertIn("372 hits = 733.8 a minute", r.stdout)
        doc = json.loads((ep / "out/gates.json").read_text())
        self.assertEqual((doc["sound"]["sfx_density"], doc["sound"]["voice>sfx"], doc["sound"]["measured"]["stem"], doc["sound"]["measured"]["sfx_density"]["hits"]), ("FAIL", "PASS", "sfx_hits.wav", 372))
        self.assertEqual(doc["sound"]["sfx_audible"], "FAIL")
        self.assertFalse(doc["pass"])
        self.assertEqual(r.returncode, 1)


class UploadHoldTests(unittest.TestCase):
    """bin/upload_piece.py: no unheld upload until daily/SOUND-READY exists (a ytauto job that is not held is uploaded by the tick)."""

    def run_upload(self, home, *args):
        env = {**os.environ, "DAILY_HOME": str(home)}
        return subprocess.run([sys.executable, str(UPLOAD), "no-such-episode-short", "--at", "2099-01-01 10:00", *args], capture_output=True, text=True, env=env, timeout=60)

    def test_an_unheld_upload_is_refused_until_the_file_exists(self):
        with tempfile.TemporaryDirectory() as tmp:
            home = Path(tmp)
            (home / "daily").mkdir()
            r = self.run_upload(home)
            self.assertEqual(r.returncode, 7, r.stdout + r.stderr)
            self.assertIn("HOLD", r.stderr)
            self.assertIn("SOUND-READY", r.stderr)
            (home / "daily/SOUND-READY").write_text("ready", encoding="utf-8")
            r = self.run_upload(home)
            self.assertNotEqual(r.returncode, 7)
            self.assertNotIn("HOLD", r.stderr)
            self.assertIn("missing", r.stderr)  # it went on to the next check: the folder does not exist

    def test_dry_runs_and_held_adds_may_go_on_but_say_so(self):
        with tempfile.TemporaryDirectory() as tmp:
            home = Path(tmp)
            (home / "daily").mkdir()
            for flag in ("--dry-run", "--hold"):
                r = self.run_upload(home, flag)
                self.assertNotEqual(r.returncode, 7, flag)
                self.assertIn("NOTE: HOLD", r.stdout, flag)


FAKE_YTAUTO = """#!/usr/bin/env bash
# a fake ytauto: `status --all` lists the jobs of the test, anything else is not expected
if [ "$1" = status ]; then cat "$FAKE_STATUS"; exit 0; fi
echo "unexpected: $*" >&2; exit 9
"""


class UploadSoundGateTests(unittest.TestCase):
    """After SOUND-READY: a piece goes up only with the sound gates of its current mix; --replace-of lets the one replaced job share the title."""

    TITLE = "Gizmo: A Free Tool That Does Things"

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        (self.home / "hermes-run/Hermes/yt-automation").mkdir(parents=True)  # upload_piece.py runs ytauto from there (HOME is the temp dir)
        (self.home / "daily").mkdir()
        (self.home / "daily/SOUND-READY").write_text("ready", encoding="utf-8")
        self.ep = self.home / "kit/episodes/gizmo-short"
        (self.ep / "out").mkdir(parents=True)
        (self.ep / "publish").mkdir()
        (self.ep / "out/final.mp4").write_bytes(b"x")
        (self.ep / "out/qa").mkdir()
        (self.ep / "out/qa/heard.txt").write_text("[0.0] hello", encoding="utf-8")
        (self.ep / "out/qa/verdict.md").write_text("Scores 8 to 9.\nSHIP\n", encoding="utf-8")
        (self.ep / "publish/metadata.json").write_text(json.dumps({"title": self.TITLE, "description": "d"}), encoding="utf-8")
        self.cli = self.home / "ytauto"
        self.cli.write_text(FAKE_YTAUTO, encoding="utf-8")
        self.cli.chmod(0o755)
        self.status = self.home / "status.txt"
        self.status.write_text("", encoding="utf-8")

    def tearDown(self):
        self.tmp.cleanup()

    def gates(self, sfx="PASS", level="PASS", report="sparse", sound=True, older=False, audible=None, music="PASS", drums=None):
        g = {"pass": True}
        if sound:
            g["sound"] = {"sfx_density": sfx, "voice>sfx": level}
            if drums is not None:
                g["sound"]["drum_free"] = drums
            if audible is not None:
                g["sound"]["sfx_audible"] = audible
            if music is not None:
                g["sound"]["voice>music"] = music
        (self.ep / "out/gates.json").write_text(json.dumps(g), encoding="utf-8")
        (self.ep / "out/sound_report.json").write_text(json.dumps({"profile": report}), encoding="utf-8")
        if older:
            os.utime(self.ep / "out/gates.json", (1_000_000, 1_000_000))

    def upload(self, *args):
        env = {**os.environ, "HOME": str(self.home), "DAILY_HOME": str(self.home), "UPLOAD_KIT": str(self.home / "kit"), "UPLOAD_CLI": str(self.cli), "FAKE_STATUS": str(self.status)}
        return subprocess.run([sys.executable, str(UPLOAD), "gizmo-short", "--at", "2099-01-01 10:00", *args], capture_output=True, text=True, env=env, timeout=60)

    def test_a_piece_without_passing_sound_gates_is_refused(self):
        cases = [("no gates.json", lambda: None, "gates.json is missing"),
                 ("gates of the old kit (no sound block)", lambda: self.gates(sound=False), "no `sound` block"),
                 ("density FAIL", lambda: self.gates(sfx="FAIL"), "sfx_density=FAIL"),
                 ("a bed with percussion", lambda: self.gates(drums="FAIL"), "drum_free=FAIL"),
                 ("level SKIP", lambda: self.gates(level="SKIP"), "voice>sfx=SKIP"),
                 ("the dense profile", lambda: self.gates(report="dense"), "SFX_PROFILE=dense"),
                 ("gates older than the file they judge", lambda: self.gates(older=True), "older than out/final.mp4")]
        for name, setup, text in cases:
            for f in (self.ep / "out/gates.json", self.ep / "out/sound_report.json"):
                f.unlink(missing_ok=True)
            setup()
            r = self.upload()
            self.assertEqual(r.returncode, 8, (name, r.stdout, r.stderr))
            self.assertIn("SOUND GATE", r.stderr, name)
            self.assertIn(text, r.stderr, name)

    def test_while_the_policy_hold_stands_only_an_owner_approved_job_is_replaced(self):
        self.gates()
        (self.home / "daily/POLICY-HOLD").write_text("hold", encoding="utf-8")
        (self.home / "daily/OWNER-APPROVED-REPLACE").write_text("abcdefghijk 20261230-180bbb  # not 20261230-9d6889\n", encoding="utf-8")
        r = self.upload("--replace-of", "20261230-9d6889")
        self.assertEqual(r.returncode, 9, r.stdout + r.stderr)
        self.assertIn("no replacement", r.stdout)
        r = self.upload("--replace-of", "20261230-180bbb")
        self.assertIn("unexpected: add", r.stdout + r.stderr)  # past the hold: it went on to `ytauto add` (the fake refuses it)

    def test_nothing_is_added_while_youtube_is_stopped(self):
        self.gates()
        (self.home / "YOUTUBE-STOPPED").write_text("stop", encoding="utf-8")
        r = self.upload()
        self.assertEqual(r.returncode, 9, r.stdout + r.stderr)
        self.assertIn("YOUTUBE-STOPPED", r.stdout)
        self.assertNotIn("unexpected", r.stdout + r.stderr)  # the fake ytauto was never asked to add

    def test_a_short_sends_its_custom_thumbnail_when_it_has_one(self):
        self.gates()
        self.assertNotIn("--thumbnail", self.upload("--dry-run").stdout)
        (self.ep / "publish/thumbnail.jpg").write_bytes(b"jpg")
        self.assertIn(f"--thumbnail {self.ep / 'publish/thumbnail.jpg'}", self.upload("--dry-run").stdout)

    def test_a_piece_without_the_quality_check_of_this_file_is_refused(self):
        self.gates()
        qa = self.ep / "out/qa"
        cases = [("no verdict", lambda: (qa / "verdict.md").unlink(), "verdict.md is missing"),
                 ("the critic did not finish", lambda: (qa / "verdict.md").write_text("Looking at the sheets"), "no SHIP or FIX"),
                 ("checked before the last render", lambda: os.utime(qa / "verdict.md", (1_000_000, 1_000_000)), "older than out/final.mp4")]
        for name, spoil, text in cases:
            (qa / "verdict.md").write_text("FIX\n", encoding="utf-8")  # a FIX verdict with no "never ship" fault may still go up: the builder's call
            spoil()
            r = self.upload()
            self.assertEqual(r.returncode, 10, (name, r.stdout, r.stderr))
            self.assertIn(text, r.stderr, name)
        (qa / "verdict.md").write_text("FIX\n", encoding="utf-8")
        self.assertNotIn("QUALITY", self.upload("--dry-run").stdout)

    def test_a_piece_with_passing_sound_gates_goes_on_to_the_next_check(self):
        self.gates()
        r = self.upload("--dry-run")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertNotIn("SOUND GATE", r.stdout + r.stderr)
        self.assertIn("ADD:", r.stdout)

    def test_a_silent_hit_is_refused_but_a_gates_json_from_before_the_check_or_a_skip_is_not(self):
        self.gates(audible="FAIL")
        r = self.upload()
        self.assertEqual(r.returncode, 8, r.stdout + r.stderr)
        self.assertIn("sfx_audible=FAIL", r.stderr)
        for audible in (None, "PASS", "SKIP"):  # None: gates.json of a piece gated before 22 Dec (the 10 re-sounded ones have no such key)
            self.gates(audible=audible)
            r = self.upload("--dry-run")
            self.assertEqual(r.returncode, 0, (audible, r.stdout + r.stderr))
            self.assertIn("ADD:", r.stdout)

    def test_a_dry_run_says_what_a_real_upload_would_refuse(self):
        r = self.upload("--dry-run")
        self.assertNotEqual(r.returncode, 8)
        self.assertIn("NOTE: out/gates.json is missing", r.stdout)

    def test_a_new_upload_needs_the_music_gate_and_a_replacement_only_must_not_fail_it(self):
        self.status.write_text(f"20261220-e4879a  done   Tue 22 Dec 2026 14:00 IST    {self.TITLE}\n", encoding="utf-8")
        for music, args, rc in ((None, (), 8), ("FAIL", (), 8), ("PASS", (), 1), ("SKIP", (), 1),  # 1: past the sound gates, then the duplicate title
                                (None, ("--replace-of", "20261220-e4879a"), 0), ("FAIL", ("--replace-of", "20261220-e4879a"), 8)):
            self.gates(music=music)
            r = self.upload(*args, *(("--dry-run",) if rc != 8 else ()))
            self.assertEqual(r.returncode, rc, (music, args, r.stdout + r.stderr))
            if rc == 8:
                self.assertIn(f"voice>music={music}", r.stderr)

    def test_the_replaced_job_alone_may_share_the_title(self):
        self.gates()
        self.status.write_text(f"20261220-e4879a  done   Tue 22 Dec 2026 14:00 IST    {self.TITLE}\n                 https://youtu.be/J0vttallpG8\n", encoding="utf-8")
        refused = self.upload("--dry-run")
        self.assertEqual(refused.returncode, 1)
        self.assertIn("already exists", refused.stderr)
        ok = self.upload("--dry-run", "--replace-of", "20261220-e4879a")
        self.assertEqual(ok.returncode, 0, ok.stdout + ok.stderr)
        self.assertIn("ADD:", ok.stdout)
        other = self.upload("--dry-run", "--replace-of", "20261220-ffffff")
        self.assertEqual(other.returncode, 1)  # not the job that carries the title
        self.status.write_text(self.status.read_text() + f"20261221-123456  done   Wed 23 Dec 2026 14:00 IST    {self.TITLE}\n", encoding="utf-8")
        two = self.upload("--dry-run", "--replace-of", "20261220-e4879a")
        self.assertEqual(two.returncode, 1)  # a third job with the same title is still a duplicate
        self.status.write_text(f"20261219-000001  cancelled Mon 21 Dec 2026 14:00 IST    {self.TITLE}\n20261220-e4879a  done   Tue 22 Dec 2026 14:00 IST    {self.TITLE}\n", encoding="utf-8")
        again = self.upload("--dry-run", "--replace-of", "20261220-e4879a")  # a second replacement: the cancelled first job does not count
        self.assertEqual(again.returncode, 0, again.stdout + again.stderr)
        self.assertEqual(self.upload("--dry-run").returncode, 1)  # without --replace-of even a cancelled job's title is taken

    def test_a_dry_run_leaves_the_pieces_upload_metadata_alone(self):
        self.gates()
        (self.ep / "publish/metadata.json").write_text(json.dumps({"title": self.TITLE, "description": "Full breakdown: {{VIDEO_URL}}"}), encoding="utf-8")
        live = self.ep / "publish/metadata.upload.json"
        r = self.upload("--dry-run", "--video-url", "https://youtu.be/PLACEHOLDER0")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertFalse(live.exists(), "a dry-run wrote the upload metadata into the piece")
        add = next(l for l in r.stdout.splitlines() if l.startswith("ADD:"))
        self.assertIn("PLACEHOLDER0", Path(add.split("--metadata ")[1].split(" ")[0]).read_text(encoding="utf-8"))  # it still shows what a real run would send
        live.write_text('{"title": "live"}', encoding="utf-8")  # the metadata of the Short that is scheduled right now
        self.upload("--dry-run", "--video-url", "https://youtu.be/PLACEHOLDER0")
        self.assertEqual(live.read_text(encoding="utf-8"), '{"title": "live"}')


if __name__ == "__main__":
    unittest.main()
