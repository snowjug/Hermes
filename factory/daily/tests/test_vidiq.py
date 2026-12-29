"""Tests for bin/vidiq.py against a FAKE vidIQ MCP server on 127.0.0.1 (no network, no real key, no credits):
  python3 -m unittest discover -s ~/hermes-run/daily/tests -v"""
import http.server
import json
import os
import subprocess
import sys
import tempfile
import threading
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

BIN = Path(__file__).resolve().parents[2] / "bin"
VIDIQ = BIN / "vidiq.py"
GOOD_KEY = "test-key-0123456789"
IST_TODAY = lambda: datetime.now(ZoneInfo("Asia/Kolkata")).date()  # the client counts days in IST: between 00:00 and 05:30 IST the VM's own date is still yesterday


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _send(self, code, body, ctype="application/json", extra=None):
        data = body if isinstance(body, bytes) else body.encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        st = self.server.state
        n = int(self.headers.get("Content-Length") or 0)
        body = json.loads(self.rfile.read(n) or b"{}")
        st["seen"].append(self.headers.get("Authorization", "") or self.headers.get("X-API-Key", ""))
        got = self.headers.get("Authorization", "")
        if st["style"] == "bearer":
            authed = got == f"Bearer {st['key']}"
        else:
            authed = self.headers.get("X-API-Key", "") == st["key"]
        if not authed:
            return self._send(401, json.dumps({"detail": "Missing Authorization header."}), extra={"WWW-Authenticate": 'Bearer resource_metadata="x"'})
        method, rid = body.get("method"), body.get("id")
        params = body.get("params") or {}
        st["methods"].append(method + (":" + params.get("name", "") if method == "tools/call" else ""))
        if method == "notifications/initialized":
            return self._send(202, b"")
        if method == "initialize":
            result = {"protocolVersion": "2025-06-18", "capabilities": {"tools": {}}, "serverInfo": {"name": "fake-vidiq", "version": "0"}}
        elif method == "tools/list":
            result = {"tools": [{"name": n_, "description": d, "inputSchema": {"type": "object"}} for n_, d in (
                ("get_credit_balance", "Your credit balance."), ("keyword_research", "Keyword volume and competition."),
                ("generate_thumbnail", "Makes a thumbnail."), ("update_video", "Edits a video."), ("video_watch", "Watches a video."),
                ("vidiq_x_trending_post_search", "Search trending X posts (read only)."), ("vidiq_video_change_history", "Title and thumbnail history (read only)."))]}
        elif method == "tools/call":
            name = params.get("name")
            if name == "get_credit_balance":
                result = {"structuredContent": {"credits": st["credits"], "resets_on": (IST_TODAY() + timedelta(days=st["days_to_reset"])).isoformat()}, "content": []}
            elif name in ("keyword_research", "vidiq_x_trending_post_search", "vidiq_video_change_history"):
                st["credits"] -= 5
                result = {"content": [{"type": "text", "text": json.dumps({"keyword": (params.get("arguments") or {}).get("query"), "volume": "high"})}]}
            else:
                st["credits"] -= 25
                result = {"content": [{"type": "text", "text": "done"}]}
        else:
            result = {}
        payload = json.dumps({"jsonrpc": "2.0", "id": rid, "result": result})
        extra = {"Mcp-Session-Id": "sess-1"}
        if st["sse"]:
            return self._send(200, f"event: message\ndata: {payload}\n\n", "text/event-stream", extra)
        return self._send(200, payload, extra=extra)


class VidiqTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.srv.state = {"key": GOOD_KEY, "style": "bearer", "sse": False, "credits": 100, "days_to_reset": 30, "seen": [], "methods": []}
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.env = {**os.environ, "DAILY_HOME": str(self.home), "VIDIQ_MCP_URL": f"http://127.0.0.1:{self.srv.server_address[1]}/mcp", "VIDIQ_API_KEY": GOOD_KEY, "VIDIQ_DAILY_MAX": "15"}
        self.env.pop("VIDIQ_KEY_FILE", None)

    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()
        self.tmp.cleanup()

    def run_cli(self, *args, **env):
        e = {**self.env, **{k: str(v) for k, v in env.items()}}
        r = subprocess.run([sys.executable, str(VIDIQ), *args], capture_output=True, text=True, env=e, timeout=60)
        return r

    def js(self, r):
        return json.loads(r.stdout.strip().splitlines()[-1])

    def calls(self):
        return [m for m in self.srv.state["methods"] if m.startswith("tools/call:") and not m.endswith("get_credit_balance")]

    # ---- keys and hosts
    def test_no_key_exits_3_without_any_network_call(self):
        env = {k: v for k, v in self.env.items() if k != "VIDIQ_API_KEY"}
        r = subprocess.run([sys.executable, str(VIDIQ), "status"], capture_output=True, text=True, env=env, timeout=60)
        self.assertEqual(r.returncode, 3, r.stdout + r.stderr)
        self.assertEqual(self.srv.state["methods"], [])

    def test_key_file_is_used_and_tightened_to_600(self):
        kf = self.home / "secrets/vidiq.key"
        kf.parent.mkdir(parents=True)
        kf.write_text(GOOD_KEY + "\n")
        kf.chmod(0o644)
        env = {k: v for k, v in self.env.items() if k != "VIDIQ_API_KEY"}
        r = subprocess.run([sys.executable, str(VIDIQ), "status"], capture_output=True, text=True, env=env, timeout=60)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(oct(kf.stat().st_mode & 0o777), "0o600")

    def test_the_key_is_only_ever_sent_to_vidiq_or_localhost(self):
        r = self.run_cli("status", VIDIQ_MCP_URL="https://evil.example.com/mcp")
        self.assertEqual(r.returncode, 2, r.stdout)
        self.assertEqual(self.srv.state["methods"], [])
        self.assertNotIn(GOOD_KEY, r.stdout + r.stderr)

    def test_a_rejected_key_exits_5_and_is_never_echoed(self):
        r = self.run_cli("status", VIDIQ_API_KEY="wrong-key-abcdefgh")
        self.assertEqual(r.returncode, 5, r.stdout + r.stderr)
        self.assertEqual(self.js(r)["error"], "auth")
        self.assertNotIn("wrong-key-abcdefgh", r.stdout + r.stderr)

    def test_x_api_key_style_is_tried_when_bearer_is_rejected(self):
        self.srv.state["style"] = "x-api-key"
        r = self.run_cli("status")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(self.js(r)["auth_style"], "x-api-key")

    # ---- status, tools, budget
    def test_status_reads_the_balance_and_the_tool_list(self):
        r = self.run_cli("status")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        j = self.js(r)
        self.assertEqual((j["key"], j["tools"], j["balance"]["credits"]), ("accepted", 7, 100))
        self.assertEqual(j["budget_today"], 15)  # the daily cap (15 in these tests) binds: the rolling week allows int(100 * 0.8 * 7 / 30) = 18

    def test_tools_lists_classes(self):
        r = self.run_cli("tools")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("generate_thumbnail | denied", r.stdout)
        self.assertIn("get_credit_balance | free", r.stdout)
        self.assertIn("keyword_research | paid (est 5)", r.stdout)

    # ---- calls
    def test_a_paid_call_is_measured_logged_and_the_key_never_leaks(self):
        self.srv.state["credits"] = 2000
        r = self.run_cli("call", "keyword_research", "--args", '{"query": "deskdive"}')
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        j = self.js(r)
        self.assertEqual((j["credits_charged"], j["balance_after"], j["spent_today"]), (5, 1995, 5))
        self.assertEqual(j["result"], {"keyword": "deskdive", "volume": "high"})
        everything = r.stdout + r.stderr + "".join(p.read_text() for p in (self.home / "daily/vidiq").glob("*") if p.is_file() and p.name != ".vidiq.lock")
        self.assertNotIn(GOOD_KEY, everything)

    def test_sse_responses_work_too(self):
        self.srv.state.update(sse=True, credits=2000)
        r = self.run_cli("call", "keyword_research", "--args", '{"query": "x"}')
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(self.js(r)["credits_charged"], 5)

    def test_tools_that_publish_edit_or_generate_are_refused_before_any_network_call(self):
        for name in ("generate_thumbnail", "update_video", "publish_post", "reply_to_comment", "generate_clips"):
            r = self.run_cli("call", name)
            self.assertEqual(r.returncode, 2, name + r.stdout)
            self.assertEqual(self.js(r)["error"], "denied")
        self.assertEqual(self.srv.state["methods"], [])

    def test_the_daily_budget_stops_the_second_call(self):
        self.srv.state["credits"] = 2000
        self.assertEqual(self.run_cli("call", "keyword_research", "--args", "{}", VIDIQ_DAILY_MAX=5).returncode, 0)
        r = self.run_cli("call", "keyword_research", "--args", "{}", VIDIQ_DAILY_MAX=5)
        self.assertEqual(r.returncode, 4, r.stdout)
        self.assertEqual(self.js(r)["error"], "budget")
        self.assertEqual(len(self.calls()), 1)  # the refused call never reached the server

    def test_a_low_balance_protects_the_owners_own_credits(self):
        self.srv.state["credits"] = 10  # the rolling week allows int(10 * 0.8 * 7 / 30) = 1 credit
        r = self.run_cli("call", "keyword_research", "--args", "{}")
        self.assertEqual(r.returncode, 4, r.stdout)
        self.assertEqual(self.calls(), [])

    def test_the_rolling_week_paces_a_small_plan_without_starving_it(self):
        self.srv.state["credits"] = 150  # a Free plan: 150 credits a month
        ok = 0
        for _ in range(8):
            r = self.run_cli("call", "keyword_research", "--args", "{}", VIDIQ_DAILY_MAX=100)
            if r.returncode != 0:
                self.assertEqual((r.returncode, self.js(r)["error"]), (4, "budget"))
                break
            ok += 1
        self.assertEqual(ok, 4)  # 4 five-credit calls in the first week = about 13 % of the plan; then it waits for the week to roll

    def test_spending_before_the_last_reset_does_not_count_against_the_new_month(self):
        self.srv.state.update(credits=150, days_to_reset=28)  # this month's credits arrived 0 to 3 days ago
        usage = self.home / "daily/vidiq/usage.json"
        usage.parent.mkdir(parents=True)
        usage.write_text(json.dumps({"days": {(IST_TODAY() - timedelta(days=5)).isoformat(): {"spent": 90}}}))
        r = self.run_cli("call", "keyword_research", "--args", "{}")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_two_read_only_searches_the_word_list_would_block_are_allowed(self):
        r = self.run_cli("tools")
        self.assertIn("vidiq_x_trending_post_search | paid (est 5)", r.stdout)
        self.assertIn("vidiq_video_change_history | paid (est 5)", r.stdout)
        self.srv.state["credits"] = 2000
        r = self.run_cli("call", "vidiq_x_trending_post_search", "--args", '{"query": "open source"}')
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(self.js(r)["credits_charged"], 5)

    def test_expensive_tools_need_an_explicit_ceiling(self):
        self.srv.state["credits"] = 100000
        r = self.run_cli("call", "video_watch", "--args", "{}", VIDIQ_DAILY_MAX=100)
        self.assertEqual((r.returncode, self.js(r)["error"]), (2, "expensive"))
        r = self.run_cli("call", "video_watch", "--max-credits", "25", "--args", "{}", VIDIQ_DAILY_MAX=100)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(self.js(r)["credits_charged"], 25)

    def test_the_word_credit_is_not_mistaken_for_edit_and_the_free_balance_tool_works(self):
        r = self.run_cli("tools")
        self.assertIn("get_credit_balance | free", r.stdout)
        r = self.run_cli("call", "get_credit_balance")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        j = self.js(r)
        self.assertEqual((j["credits_charged"], j["result"]["credits"]), (0, 100))

    def test_unknown_tool_lists_the_known_ones(self):
        r = self.run_cli("call", "no_such_tool")
        self.assertEqual((r.returncode, self.js(r)["error"]), (2, "unknown_tool"))
        self.assertIn("keyword_research", self.js(r)["known"])

    def test_bad_arguments_are_refused(self):
        r = self.run_cli("call", "keyword_research", "--args", "[1,2]")
        self.assertEqual((r.returncode, self.js(r)["error"]), (2, "bad_arguments"))
        self.assertEqual(self.srv.state["methods"], [])

    def test_budget_command_needs_no_network_or_key(self):
        env = {k: v for k, v in self.env.items() if k != "VIDIQ_API_KEY"}
        r = subprocess.run([sys.executable, str(VIDIQ), "budget"], capture_output=True, text=True, env=env, timeout=60)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual((self.js(r)["spent_today"], self.js(r)["daily_max"]), (0, 15))
        self.assertEqual(self.srv.state["methods"], [])


if __name__ == "__main__":
    unittest.main()
