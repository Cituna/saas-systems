"""Unit tests for outreach.py. Standard library unittest; no network beyond 127.0.0.1."""
import contextlib
import io
import json
import os
import shutil
import smtplib
import sqlite3
import sys
import tempfile
import threading
import unittest
import urllib.request
from datetime import datetime, timedelta, timezone
from email import message_from_bytes, policy
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock

KIT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(KIT))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import outreach  # noqa: E402
from fakes import FakeIMAP, SMTPSink, bounce, reply  # noqa: E402

SENDER = "you@example.com"
A, B, C = "ana@one.example.com", "ben@two.example.com", "cy@three.example.com"
WEDNESDAY_3PM = datetime(2026, 12, 2, 15, 0, tzinfo=timezone.utc)

CAMPAIGN = '''
[[touch]]
subject = "Hello {company}"
body = """
Hi {first_name|there},

{line}

Would a free check help?
"""

[[touch]]
wait_days = 3
body = "Just checking this reached you. Still useful?"
'''

LEADS = f"""email,first_name,company,line
{A},Ana,One Co,You opened a second shop on the high road in November.
{B},Ben,Two Co,Your booking page now takes deposits.
{C},,Three Co,Your menu added a vegan breakfast.
"""


class FakeTerminal(io.StringIO):
    """stdin that says it is a terminal, with the person's typed answer queued."""

    def isatty(self):
        return True


class Kit(unittest.TestCase):
    """A working folder with config, campaign and leads, plus local mail servers."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        self.smtp, self.imap = SMTPSink(), FakeIMAP()
        self.clock = WEDNESDAY_3PM
        for p in (mock.patch.object(outreach, "now", lambda: self.clock),
                  mock.patch.object(outreach, "sleep", lambda s: None),
                  mock.patch.dict(os.environ, {"SMTP_PASSWORD": "test-password", "IMAP_PASSWORD": "test-password"})):
            p.start()
        self.write_config()
        (self.dir / "campaign.toml").write_text(CAMPAIGN)
        (self.dir / "leads.csv").write_text(LEADS)

    def tearDown(self):
        mock.patch.stopall()
        self.smtp.close()
        self.imap.close()
        self.tmp.cleanup()

    def write_config(self, extra: str = "", **schedule):
        s = {"timezone": "UTC", "days": ["mon", "tue", "wed", "thu", "fri", "sat", "sun"], "start": "00:00",
             "end": "24:00", "daily_cap": 20, "pace_seconds": 0, **schedule}
        (self.dir / "outreach.toml").write_text(
            f'[sender]\nname = "Sam"\nemail = "{SENDER}"\n\n'
            f'[smtp]\nhost = "127.0.0.1"\nport = {self.smtp.port}\nsecurity = "none"\n\n'
            f'[imap]\nhost = "127.0.0.1"\nport = {self.imap.port}\nsecurity = "none"\n\n'
            "[schedule]\n" + "".join(f"{k} = {json.dumps(v)}\n" for k, v in s.items()) + extra)

    def approve(self, *args, answer="y"):
        """Approve the way a person does: at a terminal, typing the answer."""
        with mock.patch.object(sys, "stdin", FakeTerminal(answer + "\n")):
            return self.cli("approve", *args)

    def cli(self, *args):
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf), contextlib.redirect_stderr(buf):
            code = outreach.main(["--dir", str(self.dir), *args])
        return code, buf.getvalue()

    def ready(self):
        self.cli("import", str(self.dir / "leads.csv"))
        self.cli("preview")
        code, out = self.approve("--all")
        self.assertIn("Approved 3.", out)

    def row(self, email):
        con = sqlite3.connect(self.dir / "outreach.db")
        con.row_factory = sqlite3.Row
        try:
            return con.execute("SELECT * FROM contacts WHERE email=?", (email,)).fetchone()
        finally:
            con.close()


class Rendering(unittest.TestCase):
    def test_optional_blocks_and_fallbacks(self):
        text = "Hi {first_name|there},[[ I saw {company} on {city}.]] Bye."
        self.assertEqual(outreach.render(text, {"first_name": "Jo", "company": "X", "city": "Main St"}),
                         "Hi Jo, I saw X on Main St. Bye.")
        self.assertEqual(outreach.render(text, {"company": "X"}), "Hi there, Bye.")


class Lint(Kit):
    def lint_touch(self, body, subject="Hello"):
        (self.dir / "campaign.toml").write_text(f'[[touch]]\nsubject = "{subject}"\nbody = """{body}"""\n')
        self.cli("import", str(self.dir / "leads.csv"))
        return self.cli("lint")

    def test_blocks(self):
        code, out = self.lint_touch("Hi {first_name}, {line} TODO add proof. {nope} Ok?")
        self.assertEqual(code, 1)
        self.assertIn("{first_name} is blank for 1 of 3", out)
        self.assertIn("{nope} is not a column", out)
        self.assertIn("Leftover template text: 'TODO'", out)
        code, out = self.lint_touch("Hi {First Name}, {line} Ok?")
        self.assertIn("is not a valid placeholder", out)

    def test_empty_personal_line_blocks_that_contact(self):
        (self.dir / "leads.csv").write_text(LEADS.replace("Your booking page now takes deposits.", ""))
        code, out = self.lint_touch("Hi {first_name|there}, {line} Ok?")
        self.assertEqual(code, 1)
        self.assertIn(f"{B}: The personal line is empty", out)
        self.cli("preview")
        code, out = self.approve("--all")
        self.assertIn(f"skip {B}: blocked by lint", out)
        self.assertIn("Approved 2.", out)

    def test_warnings_do_not_block(self):
        body = ("Hi {first_name|there}, {line} Act now \u2014 only $49 per month at https://a.example.com "
                "and https://b.example.com. " + "word " * 130 + "Ok?")
        code, out = self.lint_touch(body)
        self.assertEqual(code, 0)
        for needle in ("Spam-filter phrases", "A price", "2 links", "long dash", "words."):
            self.assertIn(needle, out)


class ApprovalGate(Kit):
    def test_nothing_sends_without_approval(self):
        self.cli("import", str(self.dir / "leads.csv"))
        code, out = self.cli("send")
        self.assertIn("Held 3: not approved.", out)
        self.assertEqual(self.smtp.messages, [])

    def test_approve_needs_a_current_preview(self):
        self.cli("import", str(self.dir / "leads.csv"))
        code, out = self.approve("--all")
        self.assertIn("Nothing to approve.", out)
        self.cli("preview")
        (self.dir / "leads.csv").write_text(LEADS.replace("takes deposits", "takes deposits and tips"))
        self.cli("import", str(self.dir / "leads.csv"))  # Ben's line changed after the preview
        code, out = self.approve("--all")
        self.assertIn(f"skip {B}: not previewed since its last change", out)
        self.assertIn("Approved 2.", out)

    def test_editing_copy_after_approval_holds_the_send(self):
        self.ready()
        (self.dir / "campaign.toml").write_text(CAMPAIGN.replace("Would a free check help?", "Want a free check?"))
        code, out = self.cli("send")
        self.assertIn("Held 3: changed since approval", out)
        self.assertEqual(self.smtp.messages, [])

    def test_approve_refuses_off_a_terminal(self):
        self.cli("import", str(self.dir / "leads.csv"))
        self.cli("preview")
        with mock.patch.object(sys, "stdin", io.StringIO()):  # not a terminal, like Claude Code's shell
            code, out = self.cli("approve", "--all")
        self.assertEqual(code, 1)
        self.assertIn("own terminal", out)
        self.assertEqual(self.row(A)["approved_hash"], "")

    def test_approve_answered_no_approves_nobody(self):
        self.cli("import", str(self.dir / "leads.csv"))
        self.cli("preview")
        code, out = self.approve("--all", answer="n")
        self.assertEqual(code, 1)
        self.assertIn("Nothing approved.", out)

    def test_init_keeps_contact_data_out_of_git(self):
        folder = self.dir / "fresh"
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(outreach.main(["--dir", str(folder), "init"]), 0)
        ignored = (folder / ".gitignore").read_text().split()
        for name in ("outreach.db", "*.csv", "replies*.json", ".env"):
            self.assertIn(name, ignored)


class WindowCapPace(Kit):
    def test_window_uses_the_configured_timezone(self):
        self.write_config(timezone="America/New_York", days=["mon", "tue", "wed", "thu", "fri"],
                          start="09:00", end="11:30")
        ctx = outreach.Ctx(self.dir)
        self.assertTrue(outreach.in_window(ctx, datetime(2026, 12, 2, 14, 30, tzinfo=timezone.utc)))   # 09:30 EST
        self.assertFalse(outreach.in_window(ctx, datetime(2026, 12, 2, 13, 30, tzinfo=timezone.utc)))  # 08:30 EST
        self.assertFalse(outreach.in_window(ctx, datetime(2026, 12, 2, 16, 30, tzinfo=timezone.utc)))  # 11:30 EST
        self.assertFalse(outreach.in_window(ctx, datetime(2026, 12, 5, 15, 0, tzinfo=timezone.utc)))   # Saturday
        ctx.db.close()

    def test_nothing_sends_outside_the_window(self):
        self.write_config(days=["mon", "tue"])
        self.ready()
        code, out = self.cli("send")
        self.assertIn("Outside the sending window", out)
        self.assertEqual(self.smtp.messages, [])

    def test_daily_cap(self):
        self.write_config(daily_cap=2)
        self.ready()
        self.cli("send")
        self.assertEqual(len(self.smtp.messages), 2)
        code, out = self.cli("send")
        self.assertIn("Daily cap reached (2 of 2)", out)
        self.assertEqual(len(self.smtp.messages), 2)
        self.clock += timedelta(days=1)
        self.cli("send")
        self.assertEqual(len(self.smtp.messages), 3)

    def test_warmup_ramp(self):
        self.write_config(warmup=[1, 2])
        self.ready()
        self.cli("send")
        self.assertEqual(len(self.smtp.messages), 1)
        self.clock += timedelta(days=7)  # week 2 allows 2
        self.cli("send")
        self.assertEqual(len(self.smtp.messages), 3)

    def test_pace_between_emails(self):
        self.write_config(pace_seconds=60)
        self.ready()
        pauses = []
        with mock.patch.object(outreach, "sleep", pauses.append):
            self.cli("send")
        self.assertEqual(pauses, [60.0, 60.0])


class NoDoubleSend(Kit):
    def test_crash_after_smtp_accepted_never_resends(self):
        self.ready()
        real = smtplib.SMTP.send_message

        def accept_then_crash(conn, msg, *a, **kw):
            real(conn, msg, *a, **kw)
            raise KeyboardInterrupt("simulated crash before the send was recorded")
        with mock.patch.object(smtplib.SMTP, "send_message", accept_then_crash):
            with self.assertRaises(KeyboardInterrupt):
                self.cli("send")
        self.assertEqual(len(self.smtp.to(A)), 1)
        code, out = self.cli("send")
        self.assertIn(f"HELD {A}: a send was interrupted", out)
        self.assertEqual(len(self.smtp.to(A)), 1)  # not sent twice
        self.assertEqual(len(self.smtp.to(B)), 1)  # the others carry on
        self.cli("resolve", A, "--sent")
        self.assertEqual(self.row(A)["touch"], 1)
        self.clock += timedelta(days=3)
        self.cli("send")
        self.assertEqual(len(self.smtp.to(A)), 2)  # its follow-up goes as normal

    def test_crash_before_smtp_holds_until_resolved(self):
        self.ready()
        with mock.patch.object(smtplib.SMTP, "send_message", side_effect=KeyboardInterrupt):
            with self.assertRaises(KeyboardInterrupt):
                self.cli("send")
        self.cli("send")
        self.assertEqual(len(self.smtp.to(A)), 0)
        self.assertEqual(self.row(A)["status"], "held")
        self.cli("resolve", A, "--not-sent")
        self.cli("send")
        self.assertEqual(len(self.smtp.to(A)), 1)

    def test_a_dropped_connection_is_uncertain_not_retried(self):
        self.ready()
        with mock.patch.object(smtplib.SMTP, "send_message", side_effect=smtplib.SMTPServerDisconnected("gone")):
            code, out = self.cli("send")
        self.assertIn(f"UNCERTAIN {A}", out)
        code, out = self.cli("status")
        self.assertIn(f"Uncertain: touch 1 to {A}", out)

    def test_hard_refusal_is_a_bounce(self):
        self.smtp.refuse[B] = "550 5.1.1 no such user"
        self.ready()
        code, out = self.cli("send")
        self.assertIn(f"BOUNCED {B}", out)
        self.assertEqual(self.row(B)["status"], "bounced")
        code, out = self.cli("suppress", "--list")
        self.assertIn(B, out)


class Sync(Kit):
    def sent_ids(self):
        return {m["To"]: m["Message-ID"] for m in self.smtp.parsed()}

    def test_reply_stops_follow_up_and_send_checks_inbox_first(self):
        self.ready()
        self.cli("send")
        ids = self.sent_ids()
        # A colleague answers in Ana's thread, from an address we never wrote to.
        self.imap.deliver(reply("boss@one.example.com", SENDER, "Re: Hello One Co", "Sounds good, call me.",
                                in_reply_to=ids[A]))
        self.clock += timedelta(days=3)
        code, out = self.cli("send")  # no explicit sync: send reads the inbox before follow-ups
        self.assertIn("Checked the inbox first", out)
        self.assertEqual(self.row(A)["status"], "replied")
        self.assertEqual(len(self.smtp.to(A)), 1)
        follow = self.smtp.to(B)[-1]
        self.assertEqual(follow["In-Reply-To"], ids[B])
        self.assertEqual(follow["Subject"], "Re: Hello Two Co")

    def test_follow_ups_held_when_the_inbox_cannot_be_read(self):
        self.ready()
        self.cli("send")
        self.clock += timedelta(days=3)
        with mock.patch.dict(os.environ, {"IMAP_PASSWORD": "wrong"}):
            code, out = self.cli("send")
        self.assertIn("Follow-ups held", out)
        self.assertEqual(len(self.smtp.messages), 3)

    def test_classification(self):
        self.ready()
        self.cli("send")
        ids = self.sent_ids()
        self.imap.deliver(reply(A, SENDER, "Automatic reply: Out of office", "I am away until Monday.",
                                in_reply_to=ids[A], headers={"Auto-Submitted": "auto-replied"}))
        self.imap.deliver(reply(B, SENDER, "Re: Hello", "stop"))
        self.imap.deliver(bounce(C, SENDER))
        self.imap.deliver(reply("someone@else.example.net", SENDER, "Hi", "Unrelated."))
        code, out = self.cli("sync")
        self.assertIn(f"autoreply: {A}", out)
        self.assertIn(f"unsubscribed: {B}", out)
        self.assertIn(f"bounced: {C}", out)
        self.assertEqual(self.row(A)["status"], "active")  # an out-of-office does not stop the sequence
        self.assertEqual(self.row(C)["status"], "bounced")
        code, out = self.cli("sync")
        self.assertIn("0 new message(s)", out)  # the last UID is remembered
        code, out = self.cli("replies", "--export")
        kinds = {r["contact"]["email"]: r["kind"] for r in json.loads((self.dir / "replies.json").read_text())["replies"]}
        self.assertEqual(kinds, {A: "autoreply", B: "unsubscribe", C: "bounce"})

    def test_human_reply_mentioning_unsubscribe_is_an_opt_out(self):
        msg = message_from_bytes(reply(A, SENDER, "Re: Hello", "Thanks, but please take me off your list."),
                                 policy=policy.default)
        self.assertEqual(outreach.classify(msg, "Re: Hello", "Thanks, but please take me off your list.", "address"),
                         "unsubscribe")
        self.assertEqual(outreach.classify(msg, "Re: Hello", "Sure, tell me more.", "address"), "reply")

    def test_quoted_thread_is_cut(self):
        text = "Yes, interested.\n\nOn Wed, Dec 2, 2026 Sam wrote:\n> reply stop to unsubscribe"
        self.assertEqual(outreach.fresh_text(text), "Yes, interested.")


class Suppression(Kit):
    def test_suppressed_domain_is_skipped_on_import_and_send(self):
        self.cli("suppress", "@two.example.com", "--reason", "asked by phone")
        code, out = self.cli("import", str(self.dir / "leads.csv"))
        self.assertIn("2 new", out)
        self.assertIn("1 suppressed", out)
        self.cli("preview")
        self.approve("--all")
        self.cli("suppress", A)
        self.cli("send")
        self.assertEqual([m["To"] for m in self.smtp.parsed()], [C])


class Tracking(Kit):
    def test_pixel_is_off_by_default_and_counts_opens_when_on(self):
        server = outreach.make_tracker(self.dir / "outreach.db", 0)
        threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True).start()
        port = server.server_address[1]
        self.write_config(f'\n[tracking]\nenabled = true\nbase_url = "http://127.0.0.1:{port}"\n', daily_cap=1)
        self.ready()
        self.cli("send")
        msg = self.smtp.parsed()[0]
        self.assertEqual(msg.get_content_type(), "multipart/alternative")
        self.assertEqual(msg.get_body(("plain",)).get_content().strip()[:6], "Hi Ana")
        html = msg.get_body(("html",)).get_content()
        url = html.split('src="')[1].split('"')[0]
        for _ in range(2):
            with urllib.request.urlopen(url) as r:
                self.assertEqual(r.headers["Content-Type"], "image/gif")
        server.shutdown()
        server.server_close()
        code, out = self.cli("status")
        self.assertIn("Opens: 1 of 1 tracked emails", out)


class ClaudeAPI(Kit):
    def test_api_path_against_a_local_stub(self):
        seen = {}
        canned = {"stop_reason": "end_turn", "content": [{"type": "text", "text": json.dumps(
            {"intent": "interested", "summary": "Wants the check.", "draft": "Thanks Ana, I will send it today."})}]}

        class Stub(BaseHTTPRequestHandler):
            def do_POST(self):
                seen["key"] = self.headers.get("x-api-key")
                seen["version"] = self.headers.get("anthropic-version")
                seen["body"] = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                data = json.dumps(canned).encode()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def log_message(self, *a):
                pass
        stub = ThreadingHTTPServer(("127.0.0.1", 0), Stub)
        threading.Thread(target=stub.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True).start()
        self.ready()
        self.cli("send")
        ids = {m["To"]: m["Message-ID"] for m in self.smtp.parsed()}
        self.imap.deliver(reply(A, SENDER, "Re: Hello One Co", "Yes please.", in_reply_to=ids[A]))
        self.cli("sync")
        env = {"ANTHROPIC_API_KEY": "test-key", "ANTHROPIC_BASE_URL": f"http://127.0.0.1:{stub.server_address[1]}"}
        with mock.patch.dict(os.environ, env):
            code, out = self.cli("replies", "--api")
        stub.shutdown()
        stub.server_close()
        self.assertIn("interested. Wants the check.", out)
        self.assertIn("Draft (not sent)", out)
        self.assertEqual(seen["body"]["model"], "claude-sonnet-5-5")
        self.assertEqual(seen["body"]["output_config"]["format"]["type"], "json_schema")
        self.assertEqual((seen["key"], seen["version"]), ("test-key", "2026-10-21"))
        self.assertEqual(len(self.smtp.messages), 3)  # reading replies never sends anything

    def test_api_needs_a_key(self):
        with mock.patch.dict(os.environ, {"ANTHROPIC_API_KEY": ""}):
            with self.assertRaises(outreach.Fail):
                outreach.api_read({})


class Examples(unittest.TestCase):
    def test_shipped_examples_parse_and_lint_clean(self):
        with tempfile.TemporaryDirectory() as tmp:
            for name in ("outreach.example.toml", "campaign.example.toml", "leads.example.csv"):
                shutil.copy(KIT / name, tmp)
            shutil.copy(KIT / "outreach.example.toml", Path(tmp) / "outreach.toml")
            shutil.copy(KIT / "campaign.example.toml", Path(tmp) / "campaign.toml")
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                outreach.main(["--dir", tmp, "import", str(Path(tmp) / "leads.example.csv")])
                code = outreach.main(["--dir", tmp, "lint"])
            self.assertEqual(code, 0, buf.getvalue())
            self.assertIn("0 campaign error(s), 0 contact(s) blocked, 0 warning(s)", buf.getvalue())


if __name__ == "__main__":
    unittest.main()
