"""studio_retire.py: retire an old, never-public upload in YouTube Studio (Visibility -> Private), or roll a replacement back to Private, against a fake Studio. The browser driver is checked by its --dry-run on
the real page; how long it waits for each part of the page, and that it never presses a Save in a dry-run, is checked here against a fake page.  cd ~/hermes-run/daily/tests && python3 -m unittest test_retire

MUTATION CHECKS: the tool was broken one line at a time on a copy (41 breaks; the copies are deleted) and every break made a test fail. interlock | the break | the test that failed (the first one, or the dedicated one):
  1 kill switch | switched_off() is never true            | test_the_kill_switch_stops_every_mode_by_file_and_by_environment_before_any_browser
  1 kill switch | no re-check before the first Save        | test_a_kill_switch_touched_while_the_tool_runs_stops_it_before_the_first_save
  2 never delete| a delete selector in the code            | test_no_string_of_the_code_names_a_delete_or_remove_control
  2 never delete| click() lets a Delete/Remove element by  | test_an_element_named_delete_or_remove_is_never_clicked
  2 never delete| an unguarded .click()                    | test_nothing_is_clicked_or_typed_except_through_the_guarded_click_helper_and_one_escape_key
  3 refuse      | a Public card read as Scheduled; no refusal of a card that is not Scheduled | test_a_public_video_is_refused_with_its_state_in_the_answer
  3 refuse      | slot margin 30 -> 0 minutes              | test_a_slot_in_the_past_or_less_than_30_minutes_away_is_refused
  3 refuse      | an unreadable slot is not refused        | test_a_slot_that_cannot_be_read_is_refused
  3 refuse      | the slot read in UTC, not in IST         | test_the_slot_is_read_in_the_factory_time_zone_and_survives_no_break_spaces
  3 refuse      | a dry-run of an already Private video opens the gate | test_an_already_private_video_still_needs_the_journal_and_a_dry_run_does_not_count_it_as_proof
  4 journal     | a replacement retired in any state (the rollback rule gone) | test_a_replacement_upload_is_retired_only_when_its_piece_is_in_state_rollback
  4 journal     | "rollback" misspelled (the replacement of a rollback piece refused); which says old for a replacement; which not reported | the same test
  4 journal     | the old upload of a piece in state rollback may be retired | test_the_old_upload_of_a_piece_in_state_rollback_is_never_retired_and_an_old_id_still_needs_its_states
  4 journal     | every state may retire an old upload; a video that is in no piece passes | test_a_real_run_needs_a_journal_entry_in_the_right_state
  4 journal     | a journal that contradicts itself passes | test_a_journal_that_contradicts_itself_never_retires_a_replacement
  4 journal     | the journal is skipped in a real run     | test_a_dry_run_needs_no_journal_but_a_named_journal_replaces_the_default
  4 journal     | the tool writes the journal              | test_the_tool_only_reads_the_journal
  5 gate        | no gate; any driver version opens it     | test_a_real_run_needs_a_successful_dry_run_of_the_same_driver_version
  6 dry-run     | the dry-run presses Save (flow)          | test_a_dry_run_selects_private_closes_without_saving_and_proves_nothing_changed
  6 dry-run     | the dry-run's close presses the dialog's Save (driver) | test_a_dialog_that_cannot_be_closed_at_all_is_an_error
  6 dry-run     | a change after the reload is not noticed; no ALERT file; the gate stays open | test_a_dry_run_that_changes_the_video_says_so_writes_the_alert_and_closes_the_gate
  7 real run    | no fresh page load before the read-back  | test_a_real_run_saves_private_and_reads_it_back_after_a_fresh_page_load
  7 real run    | a read-back that is not Private succeeds | test_a_save_that_does_not_stick_is_a_failure_even_though_studio_showed_private_for_a_moment
  7 real run    | the page Save pressed while disabled     | test_a_page_save_that_never_enables_is_never_pressed
  7 real run    | no settle pause after the page Save      | test_after_the_page_save_the_driver_lets_the_request_settle_before_anything_reloads
  7 real run    | a page Save that never greys out is no error | test_a_page_save_that_does_not_grey_out_after_it_was_pressed_is_an_error_that_names_the_dialogs_on_screen
  7 real run    | the breaker never opens                  | test_two_failed_real_runs_in_a_row_open_the_breaker_until_reset
  8 signed out  | exit 4 becomes a plain failure           | test_a_signed_out_browser_a_captcha_or_a_verification_prompt_stop_everything_with_exit_4
  8 robot lock  | busy is exit 1, not 75                   | test_a_busy_robot_is_exit_75_and_changes_nothing
  guards        | the radio need not read selected; the dialog button label is not guarded | test_a_dry_run_fails_when_the_radio_or_the_dialog_button_is_not_what_it_should_be
  M22 ids       | plain parse_args instead of ytid.dash_ids | test_an_id_that_starts_with_a_dash_is_refused_by_an_interlock_never_by_argparse
  fake Studio   | RETIRE_FAKE honoured without a scratch DAILY_HOME | test_the_fake_studio_only_runs_against_a_relocated_daily_directory
  waiting       | the page budget 60 s -> 5 s              | test_a_card_that_never_names_a_state_is_returned_as_it_is_for_the_caller_to_refuse
"""
import ast, importlib.util, json, os, re, subprocess, sys, tempfile, types, unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock
from zoneinfo import ZoneInfo

sys.dont_write_bytecode = True
BIN = Path(__file__).resolve().parents[2] / "bin"
TOOL = Path(os.environ.get("DAILY_TEST_RETIRE") or (BIN / "studio_retire.py"))  # DAILY_TEST_RETIRE: test a working copy before it replaces the live file
NOW = datetime(2026, 12, 21, 12, 0, tzinfo=timezone.utc)  # 17:30 in the factory's zone (IST)
IST = ZoneInfo("Asia/Kolkata")
OLD, NEW, OTHER = "AAAAAAAAAAA", "BBBBBBBBBBB", "CCCCCCCCCCC"
DASH = "-KoOo8d6u10"  # a real id that starts with a dash (the Ladybird video)
FORBIDDEN_WORDS = r"delete|remove|trash|forever|erase|destroy"


def studio_date(dt):
    local = dt.astimezone(IST)
    return f"{local.strftime('%b')} {local.day}, {local.year}"


def studio_time(dt):
    local = dt.astimezone(IST)
    return f"{local.hour % 12 or 12}:{local.minute:02} {'AM' if local.hour < 12 else 'PM'}"


def load_tool():
    """the tool as a module (its paths follow DAILY_HOME, which the caller has pointed at a scratch directory)"""
    spec = importlib.util.spec_from_file_location("studio_retire_under_test", TOOL)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


# ==== the command line against the fake Studio =======================================================================================
class RetireCase(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.daily = self.home / "daily"
        self.daily.mkdir()
        self.fake, self.journal = self.home / "fake-studio.json", self.daily / "replace.json"
        self.env = {**os.environ, "DAILY_HOME": str(self.home), "RETIRE_FAKE": str(self.fake), "RETIRE_DRIVER_VERSION": "t1"}
        self.env.pop("DAILY_NO_REPLACE", None)
        self.fake.write_text(json.dumps({"videos": {OLD: self.scheduled()}}))
        self.write_journal()

    def tearDown(self):
        self.tmp.cleanup()

    # ---- the world ----------------------------------------------------------------------------------------------------------------
    def scheduled(self, hours=48, **kw):
        slot = NOW + timedelta(hours=hours)
        return {"state": "scheduled", "date": studio_date(slot), "time": studio_time(slot), **kw}

    def piece(self, state="scheduled_new", old=OLD, new=NEW):
        return {"state": state, "old": {"job": "20261220-old", "video_id": old, "slot": "2026-12-23 22:00"}, "new": {"job": "20261221-new", "video_id": new}}

    def write_journal(self, pieces=None, version=1):
        self.journal.write_text(json.dumps({"version": version, "pieces": {"2026-12-19-cloudlab": self.piece()} if pieces is None else pieces}))

    def studio(self):
        return json.loads(self.fake.read_text())

    def set_studio(self, **kw):
        d = self.studio()
        d.update(kw)
        self.fake.write_text(json.dumps(d))

    def set_video(self, vid=OLD, **kw):
        d = self.studio()
        d["videos"].setdefault(vid, self.scheduled()).update(kw)
        self.fake.write_text(json.dumps(d))

    def actions(self, prefix=None):
        return [a for a in self.studio().get("log", []) if prefix is None or a.startswith(prefix)]

    def state(self):
        return json.loads((self.daily / "retire.json").read_text())

    def tool(self, *args, **env):
        r = subprocess.run([sys.executable, "-B", str(TOOL), "--now", NOW.isoformat(), *args], capture_output=True, text=True, env={**self.env, **{k: str(v) for k, v in env.items()}}, timeout=180)
        lines = [l for l in r.stdout.splitlines() if l.strip()]
        out = json.loads(lines[-1]) if lines and lines[-1].startswith("{") else None
        return r.returncode, out, r

    def dry(self, vid=OLD, **env):
        rc, out, r = self.tool("--dry-run", vid, **env)
        self.assertEqual(rc, 0, (out, r.stderr))
        return out

    def real(self, vid=OLD, *flags, **env):
        rc, out, r = self.tool(*flags, vid, **env)
        return rc, out

    def ready(self):
        """a successful dry-run is recorded (the gate is open) and the fake's log is empty again"""
        self.dry()
        self.set_studio(log=[])


class InterlockTests(RetireCase):
    # ---- 1. the kill switch -------------------------------------------------------------------------------------------------------
    def test_the_kill_switch_stops_every_mode_by_file_and_by_environment_before_any_browser(self):
        self.ready()
        for how in ("file", "env"):
            if how == "file":
                (self.daily / "NO-REPLACE").write_text("")
                env = {}
            else:
                (self.daily / "NO-REPLACE").unlink()
                env = {"DAILY_NO_REPLACE": 1}
            for args in (("--dry-run", OLD), (OLD,)):
                rc, out, r = self.tool(*args, **env)
                self.assertEqual(rc, 3, (how, args))
                self.assertFalse(out["ok"])
                self.assertIn("switched off", out["refused"])
            self.assertEqual(self.actions(), [], how)  # no browser was started
        rc, out, r = self.tool("--status", DAILY_NO_REPLACE=1)
        self.assertIn("retire: SWITCHED OFF", r.stdout)
        self.assertEqual(len(self.state()["attempts"]), 1)  # only the dry-run of ready(): a switched-off run records nothing

    def test_a_kill_switch_touched_while_the_tool_runs_stops_it_before_the_first_save(self):
        self.ready()
        self.set_studio(touch_kill_switch_during_select=True)
        rc, out = self.real()
        self.assertEqual(rc, 3)
        self.assertIn("switched off while it was running", out["refused"])
        self.assertEqual(self.actions(), ["open_edit " + OLD, "read_card", "select_private", "discard"])  # the dialog was closed, nothing saved
        self.assertEqual(self.studio()["videos"][OLD]["state"], "scheduled")
        self.assertEqual(self.state()["breaker"]["fails_in_a_row"], 0)

    # ---- 3. only a Scheduled upload that is not about to publish ------------------------------------------------------------------
    def test_a_card_that_is_not_scheduled_or_private_is_refused_and_nothing_is_touched(self):
        self.ready()
        for text in ("Visibility Public", "Visibility Unlisted", "Visibility Draft", "Visibility", "", "Visibility Something Else", "Visibility Public Scheduled", "Visibility Private Unlisted"):
            for args in (("--dry-run", OLD), (OLD,)):
                self.set_video(OLD, card_text=text)
                self.set_studio(log=[])
                rc, out, r = self.tool(*args)
                self.assertEqual(rc, 2, (text, args, out))
                self.assertFalse(out["ok"])
                self.assertIn("only a Scheduled upload is retired", out["refused"], text)
                self.assertEqual(self.actions(), ["open_edit " + OLD, "read_card"], (text, args))  # never as far as the dialog
        self.assertEqual(self.state()["breaker"]["fails_in_a_row"], 0)

    def test_a_public_video_is_refused_with_its_state_in_the_answer(self):
        self.ready()
        self.set_video(OLD, state="public", card_text=None)
        rc, out = self.real()
        self.assertEqual((rc, out["before"]["state"]), (2, "Public"))
        self.assertIn("'Visibility Public'", out["refused"])
        self.assertEqual(self.studio()["videos"][OLD]["state"], "public")
        self.assertEqual(self.state()["breaker"]["fails_in_a_row"], 0)  # a refusal is no failure of the driver

    def test_a_slot_in_the_past_or_less_than_30_minutes_away_is_refused(self):
        for minutes, refused in ((-5, True), (0, True), (20, True), (29, True), (31, False), (600, False)):
            self.set_video(OLD, **self.scheduled(hours=minutes / 60))
            self.set_studio(log=[])
            rc, out, r = self.tool("--dry-run", OLD)
            self.assertEqual(rc, 2 if refused else 0, (minutes, out))
            if refused:
                self.assertIn("could publish while we work", out["refused"])
                self.assertEqual(self.actions("select_private"), [], minutes)
            else:
                self.assertTrue(out["ok"])
        self.set_video(OLD, **self.scheduled(hours=-0.1))
        self.assertIn("is in the past", self.tool("--dry-run", OLD)[1]["refused"])

    def test_a_slot_that_cannot_be_read_is_refused(self):
        for date, time in (("", ""), ("Dec 23, 2026", ""), ("soon", "10:00 PM"), ("Dec 23, 2026", "late"), (None, None)):
            self.set_video(OLD, state="scheduled", date=date, time=time)
            self.set_studio(log=[])
            rc, out, r = self.tool("--dry-run", OLD)
            self.assertEqual(rc, 2, (date, time))
            self.assertIn("cannot be read from Studio", out["refused"])
            self.assertEqual(self.actions("select_private"), [])

    def test_the_slot_is_read_in_the_factory_time_zone_and_survives_no_break_spaces(self):
        local = NOW.astimezone(IST)  # 17:30 IST: a slot at 17:50 IST is 20 minutes away (read as UTC it would be nearly six hours away)
        self.set_video(OLD, state="scheduled", date=studio_date(NOW), time="5:50 PM")
        rc, out, r = self.tool("--dry-run", OLD)
        self.assertEqual(rc, 2, (local, out))
        self.assertIn("20 minutes away", out["refused"])
        self.set_video(OLD, state="scheduled", date=studio_date(NOW + timedelta(days=2)), time="10:00\u202fPM")  # Studio's time field can hold a narrow no-break space
        self.assertEqual(self.tool("--dry-run", OLD)[0], 0)

    def test_an_already_private_video_is_success_when_the_journal_allows_it_and_changes_nothing(self):
        self.ready()
        self.set_video(OLD, state="private")
        for state in ("scheduled_new", "retired_old"):
            self.write_journal({"ep": self.piece(state)})
            self.set_studio(log=[])
            rc, out = self.real()
            self.assertEqual((rc, out["ok"], out.get("already")), (0, True, True), out)
            self.assertEqual(out["before"]["state"], "Private")
            self.assertEqual(self.actions(), ["open_edit " + OLD, "read_card"])  # looked at, never opened the dialog
        self.assertEqual(self.state()["breaker"]["fails_in_a_row"], 0)

    def test_an_already_private_video_still_needs_the_journal_and_a_dry_run_does_not_count_it_as_proof(self):
        self.set_video(OLD, state="private")
        out = self.dry()
        self.assertEqual((out["ok"], out["already"]), (True, True))
        self.assertIn("gate is NOT opened", out["note"])
        self.assertEqual(self.state()["dry_runs"], {})
        self.set_video(OLD, state="scheduled")
        self.ready()
        self.set_video(OLD, state="private")
        self.write_journal({"ep": self.piece("done")})
        rc, out = self.real()
        self.assertEqual(rc, 2)  # even though there is nothing left to do, the journal says this piece is past retiring
        self.assertIn("only scheduled_new or retired_old", out["refused"])

    # ---- 4. the journal -----------------------------------------------------------------------------------------------------------
    def test_a_real_run_needs_a_journal_entry_in_the_right_state(self):
        self.ready()
        refused = [
            ("no journal file", lambda: self.journal.unlink(), "cannot be read"),
            ("not json", lambda: self.journal.write_text("{oops"), "not valid JSON"),
            ("a list", lambda: self.journal.write_text("[]"), "does not have the shape"),
            ("version 2", lambda: self.write_journal(version=2), "does not have the shape"),
            ("version missing", lambda: self.journal.write_text(json.dumps({"pieces": {"ep": self.piece()}})), "does not have the shape"),
            ("version true", lambda: self.journal.write_text(json.dumps({"version": True, "pieces": {"ep": self.piece()}})), "does not have the shape"),
            ("pieces missing", lambda: self.journal.write_text(json.dumps({"version": 1})), "does not have the shape"),
            ("another piece", lambda: self.write_journal({"ep": self.piece(old=OTHER)}), "is not the old upload of any piece"),
            ("no pieces", lambda: self.write_journal({}), "is not the old upload of any piece"),
            ("a malformed piece", lambda: self.write_journal({"ep": "scheduled_new"}), "malformed"),
            ("a malformed old", lambda: self.write_journal({"ep": {"state": "scheduled_new", "old": "x"}}), "malformed"),
            ("no replacement recorded", lambda: self.write_journal({"ep": {"state": "scheduled_new", "old": {"video_id": OLD}, "new": {}}}), "records no replacement video id"),
        ]
        refused += [(f"state {s}", lambda s=s: self.write_journal({"ep": self.piece(s)}), f"state {s!r}") for s in ("remixed", "gated", "uploaded_new", "registries_updated", "done", "failed", "skipped", "rollback")]
        for what, setup, why in refused:
            self.write_journal()
            setup()
            self.set_studio(log=[])
            rc, out = self.real()
            self.assertEqual(rc, 2, (what, out))
            self.assertIn(why, out["refused"], what)
            self.assertIsNone(out["which"], what)
            self.assertEqual(self.actions(), [], what)  # refused before any browser
        for state in ("scheduled_new", "retired_old"):
            self.write_journal({"ep": self.piece(state)})
            self.set_video(OLD, **self.scheduled())
            rc, out = self.real()
            self.assertEqual((rc, out["ok"], out["which"]), (0, True, "old"), state)

    def test_a_replacement_upload_is_retired_only_when_its_piece_is_in_state_rollback(self):
        self.ready()
        self.set_video(NEW, **self.scheduled())
        for state in ("remixed", "gated", "uploaded_new", "scheduled_new", "retired_old", "registries_updated", "done", "failed", "skipped", "Rollback", "rollback ", "rolled_back", "", None):
            self.write_journal({"ep": self.piece(state)})
            self.set_studio(log=[])
            rc, out = self.real(NEW)
            self.assertEqual(rc, 2, state)
            self.assertIn("is the replacement upload of piece ep", out["refused"], state)
            self.assertIn("'rollback'", out["refused"], state)
            self.assertIsNone(out["which"], state)
            self.assertEqual(self.actions(), [], state)  # refused before any browser
        self.assertEqual(self.studio()["videos"][NEW]["state"], "scheduled")
        self.write_journal({"ep": self.piece("rollback")})  # the pair cannot be completed: the unwanted replacement goes back to Private
        rc, out = self.real(NEW)
        self.assertEqual((rc, out["ok"], out["which"], out["video"]), (0, True, "new", NEW), out)
        self.assertIn("rolled back", out["note"])
        self.assertEqual(self.studio()["videos"][NEW]["state"], "private")
        self.assertEqual(self.studio()["videos"][OLD]["state"], "scheduled")  # the old upload stays scheduled
        self.assertEqual(self.actions(), [f"open_edit {NEW}", "read_card", "select_private", "save_dialog", "save_page", "reload", "read_card"])

    def test_the_old_upload_of_a_piece_in_state_rollback_is_never_retired_and_an_old_id_still_needs_its_states(self):
        self.ready()
        self.write_journal({"ep": self.piece("rollback")})
        rc, out = self.real(OLD)
        self.assertEqual(rc, 2)
        self.assertIn("only scheduled_new or retired_old", out["refused"])
        self.assertEqual(self.actions(), [])
        self.assertEqual(self.studio()["videos"][OLD]["state"], "scheduled")
        for state in ("scheduled_new", "retired_old"):
            self.write_journal({"ep": self.piece(state)})
            self.set_video(OLD, **self.scheduled())
            rc, out = self.real(OLD)
            self.assertEqual((rc, out["which"]), (0, "old"), state)

    def test_a_journal_that_contradicts_itself_never_retires_a_replacement(self):
        self.ready()
        self.set_video(NEW, **self.scheduled())
        for what, pieces in (("new of one piece and old of another", {"ep": self.piece("rollback"), "other": self.piece("scheduled_new", old=NEW, new=OTHER)}),
                             ("new of two pieces, one of them done", {"ep": self.piece("rollback"), "dup": self.piece("done", old=OTHER, new=NEW)}),
                             ("old and new of one piece", {"ep": self.piece("rollback", old=NEW, new=NEW)})):
            self.write_journal(pieces)
            self.set_studio(log=[])
            rc, out = self.real(NEW)
            self.assertEqual(rc, 2, what)
            self.assertIsNone(out["which"], what)
            self.assertEqual(self.actions(), [], what)
        self.assertEqual(self.studio()["videos"][NEW]["state"], "scheduled")

    def test_a_rollback_keeps_every_other_interlock(self):
        self.write_journal({"ep": self.piece("rollback")})
        self.set_video(NEW, **self.scheduled())
        rc, out = self.real(NEW)
        self.assertEqual((rc, out["which"]), (3, "new"))  # the dry-run gate
        self.assertIn("no successful --dry-run", out["refused"])
        self.ready()
        (self.daily / "NO-REPLACE").write_text("")  # the kill switch
        self.assertEqual(self.real(NEW)[0], 3)
        (self.daily / "NO-REPLACE").unlink()
        self.assertEqual(self.actions(), [])
        self.set_video(NEW, state="public")  # a Public video is never touched
        rc, out = self.real(NEW)
        self.assertEqual((rc, out["before"]["state"], out["which"]), (2, "Public", "new"))
        self.set_video(NEW, **self.scheduled(hours=0.3))  # neither one that is about to publish
        rc, out = self.real(NEW)
        self.assertEqual(rc, 2)
        self.assertIn("could publish while we work", out["refused"])
        self.assertEqual(self.actions("select_private"), [])
        self.set_video(NEW, **self.scheduled())
        self.set_studio(save_does_not_stick=True)  # the read-back after a fresh page load decides
        rc, out = self.real(NEW)
        self.assertEqual((rc, out["clicked_save"]), (1, True))
        self.assertIn("not Private", out["note"])
        self.assertEqual(self.state()["breaker"]["fails_in_a_row"], 1)
        self.set_studio(save_does_not_stick=False)
        rc, out = self.real(NEW)
        self.assertEqual((rc, out["which"], self.state()["breaker"]["fails_in_a_row"]), (0, "new", 0))
        rc, out = self.real(NEW)  # again: idempotent
        self.assertEqual((rc, out["already"], out["which"]), (0, True, "new"))
        self.assertEqual(self.studio()["videos"][OLD]["state"], "scheduled")
        self.assertEqual(self.dry(NEW)["which"], None)  # a dry-run never asks the journal

    def test_a_dry_run_needs_no_journal_but_a_named_journal_replaces_the_default(self):
        self.journal.unlink()
        self.ready()
        other = self.home / "elsewhere.json"
        other.write_text(json.dumps({"version": 1, "pieces": {"ep": self.piece()}}))
        rc, out = self.real()
        self.assertEqual(rc, 2)  # the default journal does not exist
        rc, out = self.real(OLD, "--journal", str(other))
        self.assertEqual((rc, out["ok"]), (0, True), out)

    def test_the_tool_only_reads_the_journal(self):
        self.ready()
        before = (self.journal.read_bytes(), self.journal.stat().st_mtime_ns)
        self.assertEqual(self.real()[0], 0)
        self.assertEqual((self.journal.read_bytes(), self.journal.stat().st_mtime_ns), before)

    # ---- 5. the dry-run gate ------------------------------------------------------------------------------------------------------
    def test_a_real_run_needs_a_successful_dry_run_of_the_same_driver_version(self):
        rc, out = self.real()
        self.assertEqual(rc, 3)
        self.assertIn("no successful --dry-run of driver t1 yet", out["refused"])
        self.assertEqual(out["which"], "old")  # the journal had its say before the gate did
        self.assertEqual(self.actions(), [])
        self.dry()
        st = self.state()
        self.assertEqual(st["driver_version"], "t1")
        self.assertEqual(list(st["dry_runs"]), ["t1"])
        self.assertEqual((st["dry_runs"]["t1"]["video"], bool(st["dry_runs"]["t1"]["ok_utc"])), (OLD, True))
        self.assertEqual(self.real()[0], 0)
        self.assertEqual(self.real(OLD, RETIRE_DRIVER_VERSION="t2")[0], 3)  # a new driver version needs its own dry-run
        self.set_video(OLD, **self.scheduled())
        self.dry(RETIRE_DRIVER_VERSION="t2")
        self.assertEqual(sorted(self.state()["dry_runs"]), ["t1", "t2"])
        self.assertEqual(self.real(OLD, RETIRE_DRIVER_VERSION="t2")[0], 0)

    def test_a_dry_run_that_failed_does_not_open_the_gate(self):
        self.set_studio(fail={"select": "no radio"})
        rc, out, r = self.tool("--dry-run", OLD)
        self.assertEqual(rc, 1)
        self.assertEqual(self.state()["dry_runs"], {})
        self.assertEqual(self.real()[0], 3)

    # ---- 6. the dry-run -----------------------------------------------------------------------------------------------------------
    def test_a_dry_run_selects_private_closes_without_saving_and_proves_nothing_changed(self):
        out = self.dry()
        self.assertEqual(self.actions(), [f"open_edit {OLD}", "read_card", "select_private", "discard", "reload", "read_card"])
        self.assertEqual((self.actions("save_dialog"), self.actions("save_page")), ([], []))
        self.assertEqual((out["ok"], out["mode"], out["driver"], out["refused"], out["clicked_save"], out["which"]), (True, "dry-run", "t1", None, False, None))  # a dry-run never asks the journal
        v = self.studio()["videos"][OLD]
        self.assertEqual(out["before"], {"state": "Scheduled", "date": v["date"], "time": v["time"]})
        self.assertEqual(out["after"], out["before"])
        self.assertEqual((out["closed_by"], out["dialog_button"]), ("x", "Save"))
        self.assertEqual(v["state"], "scheduled")
        self.assertFalse((self.home / "ALERT-retire.md").exists())

    def test_a_dry_run_fails_when_the_radio_or_the_dialog_button_is_not_what_it_should_be(self):
        for what, fake, why in (("radio", {"radio_not_checked": True}, "does not read selected"),
                                ("publish", {"button": "Publish"}, "says 'Publish'"), ("schedule", {"button": "Schedule"}, "says 'Schedule'"),
                                ("unreadable", {"button": ""}, "no readable label"), ("unknown", {"button": "Continue"}, "does not know")):
            self.set_studio(log=[], **{"radio_not_checked": False, "button": "Save", **fake})
            rc, out, r = self.tool("--dry-run", OLD)
            self.assertEqual(rc, 1, what)
            self.assertIn(why, out["note"], what)
            self.assertEqual(self.actions("save_dialog") + self.actions("save_page"), [], what)
            self.assertEqual(self.state()["dry_runs"], {}, what)
        self.assertEqual(self.state()["breaker"]["fails_in_a_row"], 0)  # dry-run failures never open the breaker

    def test_a_dry_run_that_changes_the_video_says_so_writes_the_alert_and_closes_the_gate(self):
        self.ready()
        self.assertEqual(list(self.state()["dry_runs"]), ["t1"])
        for what, fake in (("state", {"discard_saves": True}), ("time", {"discard_moves_slot": True})):
            self.set_video(OLD, **self.scheduled())
            self.set_studio(**{"discard_saves": False, "discard_moves_slot": False, **fake})
            (self.home / "ALERT-retire.md").unlink(missing_ok=True)
            rc, out, r = self.tool("--dry-run", OLD)
            self.assertEqual(rc, 1, what)
            self.assertFalse(out["ok"])
            self.assertIn("DRY-RUN CHANGED THE VIDEO", out["note"], what)
            self.assertIn("DRY-RUN CHANGED THE VIDEO", r.stderr)
            alert = (self.home / "ALERT-retire.md").read_text()
            for fact in (OLD, "driver version: t1", "'Scheduled'", out["before"]["time"], "changed:"):
                self.assertIn(fact, alert, what)
            self.assertEqual(self.state()["dry_runs"], {}, what)  # the success of ready() is void
            self.assertFalse(self.state()["attempts"][-1]["ok"])
            self.assertEqual(self.real()[0], 3, what)
            self.set_studio(discard_saves=False, discard_moves_slot=False)
            self.ready()

    def test_a_dry_run_that_fails_after_the_dialog_was_opened_still_looks_for_a_change(self):
        self.ready()
        self.set_studio(fail={"discard": "the close button vanished"}, discard_saves=True)  # it fails, and the video changed anyway
        rc, out, r = self.tool("--dry-run", OLD)
        self.assertEqual(rc, 1)
        self.assertIn("DRY-RUN CHANGED THE VIDEO", out["note"])
        self.assertEqual(self.state()["dry_runs"], {})
        self.assertEqual(self.actions()[-2:], ["reload", "read_card"])

    # ---- 7. a real run ------------------------------------------------------------------------------------------------------------
    def test_a_real_run_saves_private_and_reads_it_back_after_a_fresh_page_load(self):
        self.ready()
        rc, out = self.real()
        self.assertEqual((rc, out["ok"], out["mode"], out["refused"], out["clicked_save"], out["which"]), (0, True, "real", None, True, "old"), out)
        self.assertEqual(self.actions(), [f"open_edit {OLD}", "read_card", "select_private", "save_dialog", "save_page", "reload", "read_card"])  # the read-back is a second, fresh read
        v = self.studio()["videos"][OLD]
        self.assertEqual((out["before"]["state"], out["before"]["date"], out["before"]["time"]), ("Scheduled", v["date"], v["time"]))
        self.assertEqual(out["after"], {"state": "Private", "date": None, "time": None})
        self.assertEqual(v["state"], "private")
        st = self.state()
        self.assertEqual((st["attempts"][-1]["mode"], st["attempts"][-1]["ok"], st["breaker"]["fails_in_a_row"]), ("real", True, 0))
        self.assertTrue(os.stat(self.daily / "retire.json").st_mode & 0o004)  # the dashboard reads it
        rc, out = self.real()  # again: idempotent
        self.assertEqual((rc, out["already"]), (0, True))
        self.assertEqual(self.actions("save_dialog"), ["save_dialog"])

    def test_a_save_that_does_not_stick_is_a_failure_even_though_studio_showed_private_for_a_moment(self):
        self.ready()
        self.set_studio(save_does_not_stick=True)
        rc, out = self.real()
        self.assertEqual(rc, 1)
        self.assertFalse(out["ok"])
        self.assertIn("after a fresh page load Studio's card reads 'Scheduled', not Private", out["note"])
        self.assertIn("the Save was pressed", out["note"])
        self.assertTrue(out["clicked_save"])
        self.assertEqual(self.actions()[-2:], ["reload", "read_card"])

    def test_a_dialog_that_does_not_save_and_a_card_that_never_says_private_are_failures(self):
        self.ready()
        self.set_studio(fail={"save_dialog": "the dialog stayed open"})
        rc, out = self.real()
        self.assertEqual(rc, 1)
        self.assertIn("the dialog stayed open", out["note"])
        self.assertEqual(self.actions("save_page"), [])  # the page Save is never pressed after a dialog that did not save
        self.set_studio(fail={}, card_never_private=True, log=[])
        rc, out = self.real()
        self.assertEqual(rc, 1)
        self.assertIn("not Private", out["note"])

    def test_a_failure_before_the_first_save_says_that_nothing_was_pressed(self):
        self.ready()
        self.set_studio(fail={"select": "no radio"})
        rc, out = self.real()
        self.assertEqual((rc, out["clicked_save"]), (1, False))
        self.assertNotIn("the Save was pressed", out["note"])
        self.assertEqual(self.actions("save"), [])

    def test_two_failed_real_runs_in_a_row_open_the_breaker_until_reset(self):
        self.ready()
        self.set_studio(fail={"save_dialog": "boom"})
        self.assertEqual(self.real()[0], 1)
        self.assertEqual(self.state()["breaker"]["fails_in_a_row"], 1)
        self.assertEqual(self.real()[0], 1)
        self.assertEqual(self.state()["breaker"]["fails_in_a_row"], 2)
        self.set_studio(fail={}, log=[])
        rc, out = self.real()  # the cause is gone, the breaker still holds
        self.assertEqual(rc, 3)
        self.assertIn("the breaker is open", out["refused"])
        self.assertEqual(self.actions(), [])
        self.assertIn("breaker: OPEN after 2 failed real runs", self.tool("--status")[2].stdout)
        self.assertEqual(self.tool("--dry-run", OLD)[0], 0)  # a dry-run is not stopped by it
        self.set_studio(log=[])
        rc, out, r = self.tool("--reset")
        self.assertEqual((rc, out["breaker"]), (0, {"fails_in_a_row": 0}))
        self.assertEqual(list(self.state()["dry_runs"]), ["t1"])  # the reset forgets the breaker only
        self.assertEqual(self.real()[0], 0)

    def test_a_success_in_between_resets_the_count_and_only_failed_real_runs_count(self):
        self.ready()
        self.set_studio(fail={"save_dialog": "boom"})
        self.real()
        self.set_studio(fail={})
        self.assertEqual(self.real()[0], 0)
        self.assertEqual(self.state()["breaker"]["fails_in_a_row"], 0)
        self.set_video(OLD, **self.scheduled())
        self.set_studio(fail={"save_dialog": "boom"})
        self.assertEqual(self.real()[0], 1)
        self.assertEqual(self.state()["breaker"]["fails_in_a_row"], 1)  # not 2: the success came between
        for _ in range(3):  # dry-run failures, refusals and sign-outs are not failures of a real run
            self.set_studio(fail={"select": "x"})
            self.tool("--dry-run", OLD)
        self.set_studio(fail={}, signed_out=True)
        self.assertEqual(self.real()[0], 4)
        self.set_studio(signed_out=False)
        self.set_video(OLD, state="public")
        self.assertEqual(self.real()[0], 2)
        self.assertEqual(self.state()["breaker"]["fails_in_a_row"], 1)

    # ---- 8. signed out, busy, ids --------------------------------------------------------------------------------------------------
    def test_a_signed_out_browser_a_captcha_or_a_verification_prompt_stop_everything_with_exit_4(self):
        self.ready()
        for fake in (True, "Google shows a captcha", "Google asks: verify it's you"):
            self.set_studio(signed_out=fake, log=[])
            for args in (("--dry-run", OLD), (OLD,)):
                rc, out, r = self.tool(*args)
                self.assertEqual(rc, 4, (fake, args))
                self.assertFalse(out["ok"])
                self.assertIn("STOP", out["note"])
                self.assertIn("ytauto login", out["note"])
                self.assertEqual(self.actions("select_private") + self.actions("save"), [])
        self.assertEqual(self.state()["breaker"]["fails_in_a_row"], 0)
        self.assertIn("Google asks: verify it's you", out["note"])

    def test_a_busy_robot_is_exit_75_and_changes_nothing(self):
        self.ready()
        before = self.state()
        self.set_studio(busy=True)
        for args in (("--dry-run", OLD), (OLD,)):
            rc, out, r = self.tool(*args)
            self.assertEqual((rc, out["ok"]), (75, False))
            self.assertIn("busy", out["note"])
        self.assertEqual(self.state(), before)  # no attempt, no failure recorded
        self.assertEqual(self.actions(), [])

    def test_an_id_that_starts_with_a_dash_works_with_and_without_the_double_dash(self):
        two = "--KoOo8d6u1"  # an id can even start with two dashes
        self.set_studio(videos={DASH: self.scheduled(), two: self.scheduled()})
        self.write_journal({"ep": self.piece(old=DASH), "ep2": self.piece(old=two, new=OTHER)})
        for args in (("--dry-run", "--", DASH), ("--dry-run", DASH), (DASH, "--dry-run"), ("--dry-run", two), ("--dry-run", "--", two)):
            rc, out, r = self.tool(*args)
            self.assertEqual((rc, out and out["video"]), (0, DASH if DASH in args else two), (args, r.stderr))
        for args in (("--", DASH), (DASH,), ("--journal", str(self.journal), DASH), (two,)):
            rc, out, r = self.tool(*args)
            self.assertEqual((rc, out and out["video"]), (0, two if two in args else DASH), (args, r.stderr))

    def test_an_id_that_starts_with_a_dash_is_refused_by_an_interlock_never_by_argparse(self):
        """MISTAKES M22: argparse reads -KoOo8d6u10 as an option; the tool must answer with the refusal of its own interlock, not with 'usage'"""
        self.set_video(DASH, **self.scheduled(state="public"))  # DASH is in no piece of the journal, and its card reads Public
        self.write_journal({"ep": self.piece()})  # the journal knows OLD and NEW, not DASH
        self.ready()
        forms = [("a real run", (DASH,), 2, "is not the old upload of any piece"),
                 ("behind --", ("--", DASH), 2, "is not the old upload of any piece"),
                 ("a journal named before it", ("--journal", str(self.journal), DASH), 2, "is not the old upload of any piece"),
                 ("a dry-run, id last", ("--dry-run", DASH), 2, "only a Scheduled upload is retired"),
                 ("a dry-run, id first", (DASH, "--dry-run"), 2, "only a Scheduled upload is retired")]
        for what, args, want_rc, why in forms:
            rc, out, r = self.tool(*args)
            self.assertEqual(rc, want_rc, (what, r.stdout, r.stderr))
            self.assertIn(why, out["refused"], what)
            self.assertNotIn("usage", (r.stdout + r.stderr).lower(), what)
            self.assertEqual(out["video"], DASH, what)
        (self.daily / "NO-REPLACE").write_text("")  # and the kill switch is answered for it, too
        rc, out, r = self.tool("--dry-run", DASH)
        self.assertEqual((rc, out["video"]), (3, DASH))
        self.assertIn("switched off", out["refused"])

    def test_the_fake_studio_only_runs_against_a_relocated_daily_directory(self):
        """a RETIRE_FAKE left in some shell must never let the fake open the real gate or pretend that a real upload was retired"""
        fake_home = self.home / "fakehome"
        for daily_home in (None, str(fake_home / "hermes-run")):  # DAILY_HOME unset, or set to the real place (here: under the HOME of this process)
            env = {k: v for k, v in self.env.items() if k != "DAILY_HOME"}
            env["HOME"] = str(fake_home)
            if daily_home:
                env["DAILY_HOME"] = daily_home
            for args in (("--dry-run", OLD), (OLD,)):
                r = subprocess.run([sys.executable, "-B", str(TOOL), "--now", NOW.isoformat(), *args], capture_output=True, text=True, env=env, timeout=180)
                out = json.loads(r.stdout.splitlines()[-1])
                self.assertEqual((r.returncode, out["ok"]), (2, False), (daily_home, args, r.stdout))
                self.assertIn("RETIRE_FAKE", out["refused"])
        self.assertEqual(self.actions(), [])  # the fake was never used
        self.assertFalse((fake_home / "hermes-run/daily/retire.json").exists())  # and nothing was written where the real state file would be

    def test_a_studio_or_watch_url_is_taken_for_its_id_and_a_bad_id_is_refused(self):
        for arg in (f"https://studio.youtube.com/video/{OLD}/edit", f"https://youtu.be/{OLD}", f"https://youtube.com/shorts/{OLD}"):
            self.assertEqual(self.tool("--dry-run", arg)[1]["video"], OLD, arg)
        self.set_studio(log=[])
        for bad in ("short", "has spaces!", "AAAAAAAAAAAAAAAA"):
            rc, out, r = self.tool("--dry-run", bad)
            self.assertEqual(rc, 2, bad)
            self.assertIn("is not a YouTube video id", out["refused"])
        self.assertEqual(self.actions(), [])

    def test_a_video_that_studio_does_not_show_is_a_failure_not_a_refusal(self):
        rc, out, r = self.tool("--dry-run", OTHER)
        self.assertEqual(rc, 1)
        self.assertIn("shows no Visibility card", out["note"])

    def test_a_tool_that_cannot_start_a_session_fails_without_counting_against_the_driver(self):
        self.ready()
        rc, out, r = self.tool("--dry-run", OLD, RETIRE_FAKE=str(self.home / "missing.json"))
        self.assertEqual(rc, 1)
        self.assertIn("could not run", out["note"])
        self.assertEqual(len(self.state()["attempts"]), 1)  # only the dry-run of ready()

    # ---- the answer and the files -------------------------------------------------------------------------------------------------
    def test_every_exit_prints_exactly_one_json_line_with_the_agreed_keys(self):
        self.ready()
        cases = [("dry-run ok", ("--dry-run", OLD), {}), ("real ok", (OLD,), {}), ("kill", (OLD,), {"DAILY_NO_REPLACE": 1}), ("bad id", ("nope",), {}),
                 ("usage", (), {}), ("busy", ("--dry-run", OLD), {"RETIRE_FAKE": '{"busy": true}'}), ("not in journal", (OTHER,), {})]
        for what, args, env in cases:
            rc, out, r = self.tool(*args, **env)
            lines = [l for l in r.stdout.splitlines() if l.strip()]
            self.assertEqual(len(lines), 1, (what, r.stdout))
            for key in ("ok", "video", "mode", "driver", "which", "before", "after", "refused", "note"):
                self.assertIn(key, out, what)
            for side in ("before", "after"):
                self.assertEqual(sorted(out[side]), ["date", "state", "time"], what)
            self.assertEqual(out["driver"], "t1")
            self.assertEqual(out["ok"], rc == 0, what)
            if what == "dry-run ok":
                self.set_video(OLD, **self.scheduled())

    def test_the_state_file_has_the_agreed_shape_is_written_atomically_and_survives_garbage(self):
        self.dry()
        st = self.state()
        self.assertEqual(sorted(st), ["attempts", "breaker", "driver_version", "dry_runs"])
        self.assertEqual(sorted(st["attempts"][0]), ["error", "mode", "ok", "utc", "video"])
        self.assertEqual((st["attempts"][0]["video"], st["attempts"][0]["mode"], st["attempts"][0]["ok"]), (OLD, "dry-run", True))
        self.assertEqual(sorted(p.name for p in self.daily.iterdir() if p.name.startswith(".retire.json")), [])  # no temporary file is left behind
        (self.daily / "retire.json").write_text("{not json")
        rc, out, r = self.tool("--status")
        self.assertEqual(rc, 0)
        self.assertIn("dry-run: NOT YET", r.stdout)
        self.assertEqual(self.dry()["ok"], True)  # and it is rewritten
        self.assertEqual(list(self.state()["dry_runs"]), ["t1"])

    def test_the_attempt_list_is_kept_short(self):
        for _ in range(55):
            self.set_video(OLD, state="public")
            self.tool("--dry-run", OLD)
        self.assertEqual(len(self.state()["attempts"]), 50)

    def test_the_status_line_says_whether_it_is_on_what_is_proven_what_happened_last_and_the_breaker(self):
        rc, out, r = self.tool("--status")
        self.assertEqual(r.stdout.strip(), "retire: on; driver t1; dry-run: NOT YET (run --dry-run on a Scheduled upload first); last: none yet; breaker: closed (0 failed real run(s) in a row)")
        self.ready()
        self.real()
        line = self.tool("--status")[2].stdout
        self.assertIn(f"dry-run: passed on {OLD} at 2026-12-21T12:00:00+00:00", line)
        self.assertIn(f"last: real ok {OLD} at 2026-12-21T12:00:00+00:00", line)
        self.assertIn("breaker: closed (0 failed", line)
        self.assertEqual(len(line.strip().splitlines()), 1)


# ==== the pure parts ===================================================================================================================
class PureFunctionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.saved = os.environ.get("DAILY_HOME")
        os.environ["DAILY_HOME"] = cls.tmp.name  # whatever the module might write goes to a scratch directory
        cls.M = load_tool()

    @classmethod
    def tearDownClass(cls):
        os.environ.pop("DAILY_HOME", None) if cls.saved is None else os.environ.__setitem__("DAILY_HOME", cls.saved)
        cls.tmp.cleanup()

    def test_the_card_text_names_one_state_or_none(self):
        for text, want in (("Visibility Scheduled", "Scheduled"), ("Visibility\nPublic", "Public"), ("Visibility Private", "Private"), ("visibility UNLISTED", "Unlisted"), ("Visibility Draft", "Draft"),
                           ("Visibility", "Unknown"), ("", "Unknown"), (None, "Unknown"), ("Visibility Public Scheduled", "Unknown"), ("Visibility Publicly", "Unknown"), ("Scheduled to publish", "Scheduled")):
            self.assertEqual(self.M.classify_state(text), want, text)

    def test_a_dialog_button_is_pressed_only_when_it_says_save_or_done(self):
        for label, bad in (("Save", False), ("Done", False), ("  save ", False), ("Publish", True), ("Schedule", True), ("Save and publish", True), ("", True), (None, True), ("Continue", True), ("Delete", True)):
            self.assertEqual(self.M.bad_dialog_label(label) is not None, bad, label)

    def test_the_video_id_of_an_id_or_a_url(self):
        v = self.M.video_id
        self.assertEqual((v(OLD), v(DASH), v(f"https://studio.youtube.com/video/{DASH}/edit"), v(f"https://www.youtube.com/watch?v={OLD}&t=3"), v("nope"), v(None)), (OLD, DASH, DASH, OLD, None, None))


# ==== the source: the tool never deletes, and clicks only through its guard =========================================================
class SourceInterlockTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tree = ast.parse(TOOL.read_text())

    def strings(self):
        """every string of the code that is not a docstring and not one of the guard's own word lists"""
        skip = set()
        for node in ast.walk(self.tree):
            if isinstance(node, (ast.Module, ast.ClassDef, ast.FunctionDef)) and node.body and isinstance(node.body[0], ast.Expr) and isinstance(node.body[0].value, ast.Constant):
                skip.add(id(node.body[0].value))
            if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id in ("FORBIDDEN", "BAD_LABEL") for t in node.targets):
                skip.update(id(n) for n in ast.walk(node.value))
        return [n.value for n in ast.walk(self.tree) if isinstance(n, ast.Constant) and isinstance(n.value, str) and id(n) not in skip]

    def calls(self):
        """(function name, call node) of every method call in the code"""
        found = []

        class V(ast.NodeVisitor):
            stack = []

            def visit_FunctionDef(self, node):
                self.stack.append(node.name)
                self.generic_visit(node)
                self.stack.pop()

            def visit_Call(self, node):
                if isinstance(node.func, ast.Attribute):
                    found.append((self.stack[-1] if self.stack else None, node))
                self.generic_visit(node)

        V().visit(self.tree)
        return found

    def test_no_string_of_the_code_names_a_delete_or_remove_control(self):
        for s in self.strings():
            self.assertIsNone(re.search(FORBIDDEN_WORDS, s, re.I), f"the code contains {s!r}")

    def test_nothing_is_clicked_or_typed_except_through_the_guarded_click_helper_and_one_escape_key(self):
        acting = {"click", "dblclick", "tap", "check", "uncheck", "set_checked", "fill", "type", "select_option", "dispatch_event", "set_input_files", "drag_to", "press", "insert_text", "press_sequentially"}
        seen = 0
        for fn, call in self.calls():
            name = call.func.attr
            if name not in acting:
                continue
            seen += 1
            if name == "click":
                self.assertTrue(fn == "click" or (isinstance(call.func.value, ast.Name) and call.func.value.id == "self"), f"line {call.lineno}: an unguarded click in {fn}")
            elif name == "press":
                self.assertEqual([a.value for a in call.args if isinstance(a, ast.Constant)], ["Escape"], f"line {call.lineno}: only Escape may be pressed")
            else:
                self.fail(f"line {call.lineno}: {name}() is not something this tool does")
        self.assertGreater(seen, 5)  # the scan looks at something

    def test_the_scripts_it_runs_in_the_page_only_read(self):
        for s in self.strings():
            if "=>" in s:
                self.assertIsNone(re.search(r"\.click\(|\.submit\(|dispatchEvent|\.remove\(|removeChild|innerHTML\s*=|\.value\s*=|\.checked\s*=|fetch\(|XMLHttp", s), s[:80])


# ==== the real driver against a fake page: how long it waits, and what it presses ====================================================
class L:
    """just enough of a Playwright locator: it finds something or not (by the page clock), reads text and attributes, and records a click"""

    def __init__(self, page, count=lambda: 0, text=lambda: "", value=lambda: "", attrs=None, click=None, name="?"):
        self.page, self._count, self._text, self._value, self._attrs, self._click, self.name, self.clicked = page, count, text, value, attrs or {}, click, name, 0

    def count(self):
        return self._count()

    @property
    def first(self):
        return self

    def locator(self, sel):
        return self if sel == "visible=true" else self.page.lookup(sel)

    def filter(self, **kw):
        return self

    def get_by_role(self, role, name=None):
        return self.page.lookup("role-button:" + (name.pattern if hasattr(name, "pattern") else str(name)))

    def click(self, timeout=None):
        self.clicked += 1
        self.page.clicks.append(self.name)
        if self._click:
            self._click()

    def inner_text(self, timeout=None):
        return self._text()

    def all_inner_texts(self):
        return [self._text()] if self._count() else []

    def input_value(self, timeout=None):
        return self._value()

    def get_attribute(self, name, timeout=None):
        v = self._attrs.get(name)
        return v() if callable(v) else v


class FakePage:
    """Studio's edit page on a slow machine: the clock only counts (wait_for_timeout never sleeps); the card, the dialog, its radio, the pickers and the Save buttons show up after the given number of seconds"""

    def __init__(self, M, **kw):
        self.M = M
        self.t, self.loaded_at = 0.0, 0.0
        self.committed, self.page_state = "Scheduled", "Scheduled"
        self.card_after_s = self.text_after_s = self.dialog_after_s = self.expand_after_s = self.pickers_after_s = self.save_enabled_after_s = self.private_after_s = 0
        self.expanded, self.x_selector, self.x_closes, self.escape_closes, self.discard_prompt = True, None, True, True, False
        self.label, self.date, self.time, self.body, self.url = "Save", "Dec 23, 2026", "10:00 PM", "", "https://studio.youtube.com/video/X/edit"
        self.flicker, self.dialog_stays_after_save, self.never_private, self.always_save_button, self.picker_flicker = None, False, False, False, None
        self.save_stays_enabled, self.save_lost, self.modal = False, False, False
        self.__dict__.update(kw)
        self.clicks, self.gotos, self.reloads, self.keys, self.handlers = [], [], 0, [], []
        self.opened_at = self.expanded_at = None
        self.closed = False
        self.selected = self.dirty = self.saved = self.prompt = False
        self.save_enabled_at = None
        self.keyboard = types.SimpleNamespace(press=self.press)

    # -- the page's own state ----------------------------------------------------------------------------------------------------------
    def card_present(self):
        return self.t - self.loaded_at >= self.card_after_s

    def dialog_visible(self):
        return self.opened_at is not None and not self.closed and self.t >= self.opened_at + self.dialog_after_s

    def radio_visible(self):
        return self.dialog_visible() and (self.expanded or (self.expanded_at is not None and self.t >= self.expanded_at + self.expand_after_s))

    def save_enabled(self):
        return self.dirty and not self.saved and self.save_enabled_at is not None and self.t >= self.save_enabled_at

    def picker_values(self):
        if self.picker_flicker and self.t < self.opened_at + self.picker_flicker[2]:
            return self.picker_flicker[0], self.picker_flicker[1]  # the fields show a default for a moment
        return self.date, self.time

    def card_text(self):
        if self.t - self.loaded_at < self.text_after_s:
            return "Visibility"
        if self.flicker and self.t - self.loaded_at < self.flicker[1]:
            return f"Visibility {self.flicker[0]}"
        if self.saved and not self.never_private and self.t >= self.private_at:
            return "Visibility Private"
        return f"Visibility {self.page_state}"

    def open_dialog(self):
        self.opened_at, self.closed, self.selected, self.expanded_at = self.t, False, False, None

    def close_dialog(self):
        self.closed = True

    def click_dialog_save(self):
        if not self.dialog_stays_after_save:
            self.closed = True
        self.dirty, self.save_enabled_at = True, self.t + self.save_enabled_after_s

    def click_page_save(self):
        if not self.save_enabled():
            raise AssertionError("the page's Save was pressed while it was disabled")
        self.saved, self.private_at, self.page_save_at = True, self.t + self.private_after_s, self.t
        if not self.save_lost:  # a save that never reaches the server leaves the card saying Private on this page only
            self.committed = "Private"

    def click_x(self):
        if self.discard_prompt:
            self.prompt = True
        elif self.x_closes:
            self.close_dialog()

    def click_discard(self):
        self.prompt = False
        self.close_dialog()

    def press(self, key):
        self.keys.append(key)
        if key == "Escape" and self.escape_closes and self.dialog_visible():
            self.close_dialog()

    # -- Playwright's page ------------------------------------------------------------------------------------------------------------
    def wait_for_timeout(self, ms):
        self.t += ms / 1000

    def goto(self, url, wait_until=None, timeout=None):
        self.gotos.append(url)
        self.loaded_at, self.page_state, self.opened_at = self.t, self.committed, None

    def reload(self, wait_until=None, timeout=None):
        self.reloads += 1
        self.loaded_at, self.page_state, self.opened_at, self.prompt = self.t, self.committed, None, False
        self.saved = self.dirty = False

    def screenshot(self, path=None):
        pass

    def evaluate(self, js):
        return {"dialog": "tp-yt-paper-dialog", "text": "Visibility", "buttons": [], "radios": []}

    def on(self, event, handler):
        self.handlers.append((event, handler))

    def get_by_text(self, text, exact=False):
        return self.lookup("text:" + text)

    def locator(self, sel):
        return self.lookup(sel)

    def lookup(self, sel):
        M = self.M
        if sel == M.CARD:
            return L(self, lambda: 1 if self.card_present() else 0, self.card_text, click=self.open_dialog, name="card")
        if sel == M.TITLE_SELS[0]:
            return L(self, lambda: 1 if self.card_present() else 0)
        if sel == M.DIALOG_SAVE:
            return L(self, lambda: 1 if (self.always_save_button or self.dialog_visible()) else 0, lambda: self.label, click=self.click_dialog_save, name="dialog-save")
        if sel == M.RADIO_PRIVATE:
            return L(self, lambda: 1 if self.radio_visible() else 0, lambda: "Private", attrs={"aria-checked": lambda: "true" if self.selected else "false"}, click=lambda: setattr(self, "selected", True), name="radio")
        if sel == "text:" + M.OPTIONS_HEADING:
            return L(self, lambda: 1 if (self.dialog_visible() and not self.radio_visible()) else 0, lambda: M.OPTIONS_HEADING, click=lambda: setattr(self, "expanded_at", self.t), name="options-heading")
        if sel == M.DATE_TRIGGER:
            return L(self, lambda: 1 if self.dialog_visible() and self.t >= self.opened_at + self.pickers_after_s else 0, lambda: self.picker_values()[0])
        if sel == M.TIME_SELS[0]:
            return L(self, lambda: 1 if self.dialog_visible() and self.t >= self.opened_at + self.pickers_after_s else 0, value=lambda: self.picker_values()[1])
        if sel == M.PAGE_SAVE:
            return L(self, lambda: 1, lambda: "Save", attrs={"aria-disabled": lambda: None if (self.save_enabled() or (self.save_stays_enabled and self.saved)) else "true"}, click=self.click_page_save, name="page-save")
        if sel == M.DIALOG_BOX:
            return L(self, lambda: 1 if self.dialog_visible() else 0)
        if self.x_selector is not None and sel == M.CLOSE_SELS[self.x_selector]:
            return L(self, lambda: 1 if self.dialog_visible() else 0, click=self.click_x, name="x")
        if sel == M.PROMPT_BOX:
            return L(self, lambda: 1 if (self.prompt or self.modal) else 0, lambda: "Discard changes? You have unsaved changes" if self.prompt else "Are you sure you want to make this video private?")
        if sel.startswith("role-button:"):
            discard = "Discard" in sel
            return L(self, lambda: 1 if self.prompt else 0, lambda: "Discard" if discard else "Keep editing", click=self.click_discard if discard else None, name="prompt-discard" if discard else "prompt-keep")
        if sel == "body":
            return L(self, text=lambda: self.body)
        return L(self)  # anything else is not on the page


class RealDriverWaitingTests(unittest.TestCase):
    """StudioDriver against a fake page. Studio's real pages are only checked by --dry-run, but how long the driver waits for each part of them (a loaded machine delivers them late) and which buttons it
    presses is logic"""

    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.saved = os.environ.get("DAILY_HOME")
        os.environ["DAILY_HOME"] = cls.tmp.name
        cls.M = load_tool()
        cls.M.log = lambda msg: None  # the driver's progress lines go to stderr

    @classmethod
    def tearDownClass(cls):
        os.environ.pop("DAILY_HOME", None) if cls.saved is None else os.environ.__setitem__("DAILY_HOME", cls.saved)
        cls.tmp.cleanup()

    def driver(self, page):
        class NeedsLogin(Exception):
            pass

        def signed_in(p):
            if "accounts.google.com" in p.url:
                raise NeedsLogin("YouTube is signed out in the automation profile; run `ytauto login`")

        d = self.M.StudioDriver()
        d.page = page
        d.shots = Path(self.tmp.name) / "logs"
        d.uploader = types.SimpleNamespace(_check_signed_in=signed_in, _dismiss_interstitials=lambda p: None, NeedsLogin=NeedsLogin)
        return d

    def page(self, **kw):
        return FakePage(self.M, **kw)

    # ---- the edit page ------------------------------------------------------------------------------------------------------------
    def test_a_save_button_that_is_visible_before_the_dialog_opens_stops_the_run_before_any_click(self):
        page = self.page(always_save_button=True)  # then the dialog could not be told from the page, and 'the dialog is gone' would never be true
        with self.assertRaises(self.M.RetireError) as cm:
            self.driver(page).select_private("X")
        self.assertIn("cannot be told from the page", str(cm.exception))
        self.assertEqual(page.clicks, [])

    def test_an_id_that_starts_with_a_dash_is_opened_in_studio_as_it_is(self):
        page = self.page()
        self.driver(page).open_edit(DASH)
        self.assertEqual(page.gotos, [f"https://studio.youtube.com/video/{DASH}/edit"])

    def test_a_card_that_renders_late_is_waited_for_and_the_page_is_opened_once(self):
        page = self.page(card_after_s=17)
        self.driver(page).open_edit("X")
        self.assertGreaterEqual(page.t, 17)
        self.assertEqual(page.gotos, ["https://studio.youtube.com/video/X/edit"])
        quick = self.page()
        self.driver(quick).open_edit("X")
        self.assertLess(quick.t, 8)  # an immediate card costs the settle pause, not the whole budget

    def test_an_edit_page_that_never_shows_the_card_fails_after_the_whole_budget_and_says_where_it_was(self):
        page = self.page(card_after_s=10_000, body="Video not found")
        with self.assertRaises(self.M.RetireError) as cm:
            self.driver(page).open_edit("X")
        self.assertIn("no Visibility card after 60 s", str(cm.exception))
        self.assertIn("Video not found", str(cm.exception))
        self.assertGreaterEqual(page.t, 60)

    def test_a_sign_in_page_a_captcha_and_a_verification_prompt_end_the_wait_as_signed_out(self):
        for what, kw in (("sign-in url", {"url": "https://accounts.google.com/v3/signin", "card_after_s": 10_000}),
                         ("verify it's you", {"body": "Verify it\u2019s you\nTo keep your account safe, Google needs to verify it\u2019s you", "card_after_s": 10_000}),
                         ("captcha", {"body": "Please show you are not a robot", "card_after_s": 10_000}),
                         ("unusual traffic", {"body": "Our systems have detected unusual traffic from your computer network", "card_after_s": 10_000})):
            page = self.page(**kw)
            with self.assertRaises(self.M.SignedOut, msg=what):
                self.driver(page).open_edit("X")
            self.assertLess(page.t, 5, what)  # at once, not after the budget

    def test_a_video_whose_text_mentions_a_captcha_is_no_wall_when_the_card_is_there(self):
        page = self.page(body="How to solve a captcha: verify it's you")
        self.driver(page).open_edit("X")  # no exception

    def test_the_card_is_trusted_only_when_it_names_a_state_twice_in_a_row(self):
        late = self.page(text_after_s=5)
        card = self.driver(late).read_card()
        self.assertEqual(self.M.classify_state(card["text"]), "Scheduled")
        self.assertGreaterEqual(late.t, 5)
        flicker = self.page(flicker=("Public", 0.5))  # a first paint with another word is not believed
        card = self.driver(flicker).read_card()
        self.assertEqual(self.M.classify_state(card["text"]), "Scheduled")

    def test_a_card_that_never_names_a_state_is_returned_as_it_is_for_the_caller_to_refuse(self):
        page = self.page(text_after_s=10_000)
        card = self.driver(page).read_card()
        self.assertEqual(self.M.classify_state(card["text"]), "Unknown")
        self.assertGreaterEqual(page.t, 60)

    def test_a_scheduled_card_is_read_with_its_slot_and_the_dialog_is_closed_without_saving(self):
        page = self.page(dialog_after_s=7, pickers_after_s=9, x_selector=1)
        card = self.driver(page).read_card()
        self.assertEqual((card["date"], card["time"]), ("Dec 23, 2026", "10:00 PM"))
        self.assertEqual(page.clicks, ["card", "x"])
        self.assertGreaterEqual(page.t, 9)
        self.assertFalse(page.dialog_visible())
        self.assertEqual(page.committed, "Scheduled")

    def test_a_slot_whose_fields_first_show_a_default_is_read_again_before_it_is_believed(self):
        page = self.page(picker_flicker=("Dec 21, 2026", "12:00 AM", 0.5), x_selector=0)
        card = self.driver(page).read_card()
        self.assertEqual((card["date"], card["time"]), ("Dec 23, 2026", "10:00 PM"))
        unreadable = self.page(date="", time="", x_selector=0)
        card = self.driver(unreadable).read_card()
        self.assertEqual((card["date"] or None, card["time"] or None), (None, None))  # the caller refuses a slot it cannot read
        self.assertGreaterEqual(unreadable.t, 45)

    def test_a_card_that_is_not_scheduled_is_read_without_opening_the_dialog(self):
        for state in ("Public", "Private", "Unlisted"):
            page = self.page(committed=state, page_state=state)
            card = self.driver(page).read_card()
            self.assertEqual((card["date"], card["time"], page.clicks), (None, None, []), state)

    def test_a_part_of_the_page_that_is_being_rendered_is_just_not_there_yet(self):
        page = self.page(card_after_s=4)
        real = page.lookup
        calls = {"n": 0}

        def flaky(sel):
            calls["n"] += 1
            if calls["n"] < 8:
                raise RuntimeError("Element is not attached to the DOM")
            return real(sel)

        page.lookup = flaky
        self.driver(page).open_edit("X")  # the first calls raised, and it went on polling
        self.assertGreater(page.t, 0)
        crashed = self.page()
        crashed.lookup = lambda sel: (_ for _ in ()).throw(RuntimeError("Target page, context or browser has been closed"))
        with self.assertRaises(RuntimeError):
            self.driver(crashed).open_edit("X")  # a closed browser is not waited for 60 s

    # ---- choosing Private ---------------------------------------------------------------------------------------------------------
    def test_the_private_radio_is_found_after_expanding_save_or_publish_and_pressed_once(self):
        page = self.page(dialog_after_s=6, expanded=False, expand_after_s=8)
        picked = self.driver(page).select_private("X")
        self.assertEqual(page.clicks, ["card", "options-heading", "radio"])
        self.assertEqual(picked, {"checked": True, "button": "Save"})
        self.assertGreaterEqual(page.t, 14)
        again = self.page(expanded=True)  # radios already visible: nothing to expand
        self.driver(again).select_private("X")
        self.assertEqual(again.clicks, ["card", "radio"])
        self.assertEqual(again.committed, "Scheduled")

    def test_a_dialog_that_never_opens_and_a_radio_that_never_shows_fail_with_a_reason(self):
        with self.assertRaises(self.M.RetireError) as cm:
            self.driver(self.page(dialog_after_s=10_000)).select_private("X")
        self.assertIn("dialog did not open within 45 s", str(cm.exception))
        page = self.page(expanded=False, expand_after_s=10_000)
        with self.assertRaises(self.M.RetireError) as cm:
            self.driver(page).select_private("X")
        self.assertIn("PRIVATE radio is not visible", str(cm.exception))
        self.assertNotIn("page-save", page.clicks)

    def test_the_dialog_button_label_is_reported_for_the_guard(self):
        self.assertEqual(self.driver(self.page(label="Done")).select_private("X")["button"], "Done")

    # ---- closing the dialog without saving ----------------------------------------------------------------------------------------
    def closed_with(self, **kw):
        page = self.page(**kw)
        d = self.driver(page)
        d.select_private("X")
        how = d.discard()
        self.assertFalse(page.dialog_visible())
        self.assertNotIn("dialog-save", page.clicks)  # whatever way it closed, no Save, Done or page Save was pressed
        self.assertNotIn("page-save", page.clicks)
        self.assertNotIn("prompt-keep", page.clicks)
        self.assertEqual(page.committed, "Scheduled")
        return how, page

    def test_the_dry_run_closes_the_dialog_by_its_x_and_never_presses_a_save(self):
        for index in range(4):  # whichever of the close selectors Studio has
            how, page = self.closed_with(x_selector=index)
            self.assertEqual((how, page.clicks[-1]), ("x", "x"), index)

    def test_without_an_x_it_presses_escape_and_without_that_it_reloads(self):
        how, page = self.closed_with(x_selector=None)
        self.assertEqual((how, page.keys), ("escape", ["Escape"]))
        how, page = self.closed_with(x_selector=None, escape_closes=False)
        self.assertEqual((how, page.keys, page.reloads), ("reload", ["Escape", "Escape"], 1))
        how, page = self.closed_with(x_selector=0, x_closes=False)  # an X that does nothing is followed by Escape
        self.assertEqual((how, page.clicks.count("x")), ("escape", 1))

    def test_a_discard_prompt_is_answered_with_discard_and_never_with_keep_editing(self):
        how, page = self.closed_with(x_selector=0, discard_prompt=True)
        self.assertEqual(how, "x")
        self.assertIn("prompt-discard", page.clicks)

    def test_a_dialog_that_cannot_be_closed_at_all_is_an_error(self):
        page = self.page(x_selector=None, escape_closes=False)
        page.reload = lambda **kw: None  # even a reload leaves it (cannot happen; the driver must not claim success)
        d = self.driver(page)
        d.select_private("X")
        with self.assertRaises(self.M.RetireError) as cm:
            d.discard()
        self.assertIn("still open", str(cm.exception))
        self.assertNotIn("dialog-save", page.clicks)

    # ---- the real run's saves -----------------------------------------------------------------------------------------------------
    def test_the_real_save_presses_the_dialog_save_then_waits_for_the_page_save_to_enable_then_for_private(self):
        page = self.page(save_enabled_after_s=12, private_after_s=7)
        d = self.driver(page)
        d.select_private("X")
        t0 = page.t
        text = d.save_private("X")
        self.assertEqual(page.clicks[-2:], ["dialog-save", "page-save"])
        self.assertGreaterEqual(page.t - t0, 12 + 7)
        self.assertEqual(text, "Visibility Private")
        self.assertEqual(page.committed, "Private")

    def test_after_the_page_save_the_driver_lets_the_request_settle_before_anything_reloads(self):
        page = self.page(save_enabled_after_s=2, private_after_s=0)  # the card says Private at once and the button greys out at once: only the pause is left to wait for
        d = self.driver(page)
        d.select_private("X")
        d.save_private("X")
        self.assertGreaterEqual(page.t - page.page_save_at, 4)
        self.assertEqual(page.reloads, 0)  # the reload is the caller's, after the pause

    def test_a_page_save_that_does_not_grey_out_after_it_was_pressed_is_an_error_that_names_the_dialogs_on_screen(self):
        page = self.page(save_stays_enabled=True, modal=True)  # Studio asks something that this driver does not know, and the button stays enabled
        d = self.driver(page)
        d.select_private("X")
        with self.assertRaises(self.M.RetireError) as cm:
            d.save_private("X")
        self.assertIn("still enabled after 60 s", str(cm.exception))
        self.assertIn("Are you sure you want to make this video private?", str(cm.exception))  # what the dialog says is in the message
        self.assertEqual(page.clicks[-2:], ["dialog-save", "page-save"])  # nothing else was pressed
        self.assertEqual(page.reloads, 0)

    def test_a_page_save_that_never_enables_is_never_pressed(self):
        page = self.page(save_enabled_after_s=10_000)
        d = self.driver(page)
        d.select_private("X")
        with self.assertRaises(self.M.RetireError) as cm:
            d.save_private("X")
        self.assertIn("is not enabled 60 s after the dialog's Save", str(cm.exception))
        self.assertNotIn("page-save", page.clicks)

    def test_a_dialog_that_stays_open_after_its_save_stops_before_the_page_save(self):
        page = self.page(dialog_stays_after_save=True)
        d = self.driver(page)
        d.select_private("X")
        with self.assertRaises(self.M.RetireError) as cm:
            d.save_private("X")
        self.assertIn("still open 45 s after its Save", str(cm.exception))
        self.assertNotIn("page-save", page.clicks)

    def test_a_card_that_never_says_private_after_the_save_is_an_error(self):
        page = self.page(never_private=True)
        d = self.driver(page)
        d.select_private("X")
        with self.assertRaises(self.M.RetireError) as cm:
            d.save_private("X")
        self.assertIn("not Private", str(cm.exception))

    def test_a_dialog_button_that_says_publish_or_schedule_is_never_pressed(self):
        for label in ("Publish", "Schedule", "", "Continue"):
            page = self.page(label=label)
            d = self.driver(page)
            d.select_private("X")
            with self.assertRaises(self.M.RetireError, msg=label):
                d.save_private("X")
            self.assertNotIn("dialog-save", page.clicks, label)

    def test_an_element_named_delete_or_remove_is_never_clicked(self):
        page = self.page()
        d = self.driver(page)
        for text, attrs in (("Delete forever", {}), ("", {"aria-label": "Remove from channel"}), ("x", {"id": "trash-button"}), ("Move to Trash", {}), ("", {"title": "Delete video"})):
            loc = L(page, lambda: 1, lambda t=text: t, attrs=attrs, name="danger")
            with self.assertRaises(self.M.RetireError, msg=(text, attrs)) as cm:
                d.click(loc, "something")
            self.assertEqual(loc.clicked, 0)
            self.assertIn("refusing to click", str(cm.exception))
        fine = L(page, lambda: 1, lambda: "Save", attrs={"id": "save-button"}, name="fine")
        d.click(fine, "the Save")
        self.assertEqual(fine.clicked, 1)

    def test_the_browsers_leave_page_prompt_is_accepted_and_any_other_dialog_dismissed(self):
        calls = []
        mk = lambda kind: types.SimpleNamespace(type=kind, accept=lambda: calls.append(("accept", kind)), dismiss=lambda: calls.append(("dismiss", kind)))
        self.M.StudioDriver.on_native_dialog(mk("beforeunload"))
        self.M.StudioDriver.on_native_dialog(mk("alert"))
        self.assertEqual(calls, [("accept", "beforeunload"), ("dismiss", "alert")])

    # ---- the whole run (the tool's flow and the real driver) on a page that looks like the real one ------------------------------------
    def realistic(self, **kw):
        """the page as the first dry-run saw it: the dialog opens with 'Save or publish' collapsed, has no X, its button says Done, and Escape closes it"""
        defaults = dict(label="Done", expanded=False, expand_after_s=1, dialog_after_s=2, pickers_after_s=1, x_selector=None, save_enabled_after_s=2, private_after_s=1,
                        date=studio_date(NOW + timedelta(days=2)), time="10:00\u202fPM")
        return self.page(**{**defaults, **kw})

    def run_whole(self, page, dry):
        out = self.M.new_result("X", "dry-run" if dry else "real")
        with mock.patch.object(self.M, "switched_off", return_value=False):
            code, changed = self.M.execute(self.driver(page), types.SimpleNamespace(dry_run=dry), "X", lambda: NOW, out)
        return code, out

    def test_a_whole_dry_run_through_the_real_driver_opens_selects_closes_with_escape_and_saves_nothing(self):
        page = self.realistic()
        code, out = self.run_whole(page, dry=True)
        self.assertEqual((code, out["ok"], out["closed_by"], out["dialog_button"]), (0, True, "escape", "Done"), out)
        self.assertEqual((out["before"]["state"], out["before"]["time"]), ("Scheduled", "10:00 PM"))
        self.assertEqual(out["after"], out["before"])
        self.assertEqual(page.clicks, ["card", "card", "options-heading", "radio", "card"])  # read the slot, select Private, (reload,) read the slot again
        self.assertEqual(page.keys, ["Escape", "Escape", "Escape"])
        self.assertEqual((page.reloads, page.committed), (1, "Scheduled"))

    def test_a_whole_real_run_presses_done_then_save_reloads_and_reads_private(self):
        page = self.realistic()
        code, out = self.run_whole(page, dry=False)
        self.assertEqual((code, out["ok"], out["clicked_save"]), (0, True, True), out)
        self.assertEqual(page.clicks, ["card", "card", "options-heading", "radio", "dialog-save", "page-save"])
        self.assertEqual(out["after"], {"state": "Private", "date": None, "time": None})
        self.assertEqual((page.reloads, page.committed), (1, "Private"))

    def test_a_whole_real_run_whose_save_never_reaches_the_server_fails_on_the_fresh_page_load(self):
        page = self.realistic(save_lost=True)  # the card says Private on this page, the server never heard of it
        code, out = self.run_whole(page, dry=False)
        self.assertEqual((code, out["ok"], out["clicked_save"]), (1, False, True))
        self.assertIn("after a fresh page load Studio's card reads 'Scheduled', not Private", out["note"])
        self.assertIn("the Save was pressed", out["note"])
        self.assertEqual(page.committed, "Scheduled")

    def test_a_whole_run_refuses_a_slot_that_is_too_near_before_it_opens_the_dialog_to_choose(self):
        page = self.realistic(date=studio_date(NOW), time="5:50 PM")  # 17:30 IST now, the slot is 17:50 IST
        code, out = self.run_whole(page, dry=False)
        self.assertEqual((code, out["clicked_save"]), (2, False))
        self.assertIn("20 minutes away", out["refused"])
        self.assertNotIn("radio", page.clicks)  # it only opened the dialog to read the slot
        self.assertNotIn("options-heading", page.clicks)


# ==== the real driver's browser and lock are never left behind =======================================================================
class RealDriverLifecycleTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.saved = os.environ.get("DAILY_HOME")
        os.environ["DAILY_HOME"] = cls.tmp.name
        cls.M = load_tool()

    @classmethod
    def tearDownClass(cls):
        os.environ.pop("DAILY_HOME", None) if cls.saved is None else os.environ.__setitem__("DAILY_HOME", cls.saved)
        cls.tmp.cleanup()

    def world(self, busy=False, launch_fails=False):
        """stand-ins for ytauto and playwright that write down what is opened and closed"""
        events = []

        class AlreadyRunning(RuntimeError):
            pass

        class Lock:
            def __enter__(self_):
                if busy:
                    raise AlreadyRunning("another ytauto tick is running")
                events.append("lock")

            def __exit__(self_, *exc):
                events.append("unlock")

        class Ctx:
            pages = [types.SimpleNamespace(on=lambda *a: None)]

            def set_default_timeout(self_, ms):
                pass

            def close(self_):
                events.append("browser closed")

        class Pw:
            def stop(self_):
                events.append("playwright stopped")

        def launch(pw, cfg, profile, tz):
            events.append("browser launched")
            if launch_fails:
                raise RuntimeError("chrome would not start")
            return Ctx()

        uploader = types.ModuleType("ytauto.uploader")
        uploader._launch = launch
        uploader.ensure_channel = lambda page, cfg: events.append("channel checked")  # the channel guard (test_channel_tools.py tests what it decides)
        uploader.WrongChannel, uploader.NeedsLogin = type("WrongChannel", (RuntimeError,), {}), type("NeedsLogin", (RuntimeError,), {})
        config = types.ModuleType("ytauto.config")
        config.load_config = lambda path: types.SimpleNamespace(uploader={}, path=lambda name: Path(self.tmp.name) / name, tz=None)
        pipeline = types.ModuleType("ytauto.pipeline")
        pipeline.AlreadyRunning, pipeline.lock_path, pipeline.single_instance = AlreadyRunning, (lambda cfg: Path(self.tmp.name) / ".lock"), (lambda path: Lock())
        pkg = types.ModuleType("ytauto")
        pkg.uploader, pkg.config, pkg.pipeline = uploader, config, pipeline
        sync_api = types.ModuleType("playwright.sync_api")
        sync_api.sync_playwright = lambda: types.SimpleNamespace(start=lambda: Pw())
        modules = {"ytauto": pkg, "ytauto.uploader": uploader, "ytauto.config": config, "ytauto.pipeline": pipeline, "playwright": types.ModuleType("playwright"), "playwright.sync_api": sync_api}
        return events, mock.patch.dict(sys.modules, modules)

    def test_a_busy_robot_is_busy_and_no_browser_is_started(self):
        events, patch = self.world(busy=True)
        with patch, self.assertRaises(self.M.Busy):
            with self.M.StudioDriver():
                self.fail("the body must not run")
        self.assertEqual(events, [])

    def test_the_browser_is_closed_and_then_the_lock_is_released_after_the_work_and_after_a_failure(self):
        for fail in (False, True):
            events, patch = self.world()
            with patch:
                try:
                    with self.M.StudioDriver():
                        events.append("work")
                        if fail:
                            raise ValueError("boom")
                except ValueError:
                    pass
            self.assertEqual(events, ["lock", "browser launched", "channel checked", "work", "browser closed", "playwright stopped", "unlock"], fail)

    def test_a_browser_that_will_not_start_does_not_keep_the_lock(self):
        events, patch = self.world(launch_fails=True)
        with patch, self.assertRaises(RuntimeError):
            with self.M.StudioDriver():
                self.fail("the body must not run")
        self.assertEqual(events, ["lock", "browser launched", "playwright stopped", "unlock"])


class ApiDriverTests(unittest.TestCase):
    """upload_method: api: the same flow over videos.list and videos.update (a fake of ytauto's Api)"""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        with mock.patch.dict(os.environ, {"DAILY_HOME": self.tmp.name}):
            self.T = load_tool()
        self.calls, self.state, self.stale = [], "Scheduled", 0

    def tearDown(self):
        self.tmp.cleanup()

    def run_flow(self, dry, signed_out=False):
        test = self

        class NeedsLogin(RuntimeError):
            pass

        class Api:
            def read_back(self, vid):
                test.calls.append("read")
                if signed_out:
                    raise NeedsLogin("run `ytauto api-login`")
                state = "Scheduled" if test.stale else test.state
                test.stale = max(0, test.stale - 1)
                slot = (NOW + timedelta(hours=48)).astimezone(IST).strftime("%Y-%m-%d %H:%M")
                return {"found": True, "state": state, "publish_at": slot if state == "Scheduled" else None}

            def read_back_when(self, vid, ready):
                info = self.read_back(vid)
                while not ready(info):
                    info = self.read_back(vid)
                return info

            def set_visibility(self, vid, visibility, altered_content=True):
                test.calls.append((visibility, altered_content))
                test.state, test.stale = visibility.capitalize(), 1  # videos.list is a moment behind

        out = self.T.new_result(OLD, "dry-run" if dry else "real")
        driver = self.T.ApiDriver(api=Api())
        code, _ = self.T.execute(driver, types.SimpleNamespace(dry_run=dry), OLD, lambda: NOW, out)
        return code, out

    def test_a_dry_run_only_reads(self):
        code, out = self.run_flow(dry=True)
        self.assertEqual((code, out["ok"], out["before"]["state"], self.calls), (0, True, "Scheduled", ["read", "read"]))
        self.assertIn("nothing sent", out["note"])

    def test_a_real_run_sets_private_once_with_the_disclosure_and_reads_it_back(self):
        code, out = self.run_flow(dry=False)
        self.assertEqual((code, out["after"]["state"]), (0, "Private"), out)
        self.assertEqual(self.calls, ["read", ("private", True), "read", "read"])  # the second read after the save catches up

    def test_a_refused_token_is_exit_4(self):
        code, out = self.run_flow(dry=False, signed_out=True)
        self.assertEqual(code, 4)
        self.assertIn("ytauto api-login", out["note"])


if __name__ == "__main__":
    unittest.main()
