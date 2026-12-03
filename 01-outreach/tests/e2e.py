#!/usr/bin/env python3
"""The whole flow, run through the real CLI in the current folder, against a
local SMTP sink and a fake IMAP server. selftest.sh runs it in an empty temp folder."""
import json
import os
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fakes import FakeIMAP, SMTPSink, reply  # noqa: E402

WORK = Path.cwd()
smtp, imap = SMTPSink(), FakeIMAP()
ENV = {k: v for k, v in os.environ.items() if k != "ANTHROPIC_API_KEY"}
ENV.update(SMTP_PASSWORD="test-password", IMAP_PASSWORD="test-password")
SENDER = "you@example.com"
MAYA, LEO, DENTAL = "maya@bakery.example.com", "leo@plumbing.example.net", "hello@dental.example.org"
steps = 0


def step(title: str) -> None:
    global steps
    steps += 1
    print(f"\n[{steps}] {title}")


def run(*args: str, expect: int = 0) -> str:
    p = subprocess.run([sys.executable, "outreach.py", *args], cwd=WORK, env=ENV,
                       capture_output=True, text=True, timeout=120)
    out = p.stdout + p.stderr
    print(f"    $ outreach.py {' '.join(args)}")
    for line in out.strip().splitlines()[:40]:
        print("      " + line)
    check(p.returncode == expect, f"exit code {p.returncode} (expected {expect})")
    return out


def run_in_terminal(*args: str, answer: str = "y", expect: int = 0) -> str:
    """Run a command the way a person does: in a real terminal, typing the answer."""
    master, slave = os.openpty()
    try:
        p = subprocess.Popen([sys.executable, "outreach.py", *args], cwd=WORK, env=ENV, stdin=slave,
                             stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        os.write(master, (answer + "\n").encode())
        out, _ = p.communicate(timeout=120)
    finally:
        os.close(master)
        os.close(slave)
    print(f"    $ outreach.py {' '.join(args)}   (in a terminal, answering {answer!r})")
    for line in out.strip().splitlines()[:40]:
        print("      " + line)
    check(p.returncode == expect, f"exit code {p.returncode} (expected {expect})")
    return out


def check(ok, what: str) -> None:
    if not ok:
        print(f"    FAIL: {what}")
        sys.exit(1)
    print(f"    ok: {what}")


TEST_CONFIG = f"""
[sender]
name = "Sam Example"
email = "{SENDER}"
company = "Example Studio"
address = "1 Example Street, Example City"
signature = "{{sender_name}}, {{sender_company}}"

[smtp]
host = "127.0.0.1"
port = {smtp.port}
security = "none"
user = "{SENDER}"

[imap]
host = "127.0.0.1"
port = {imap.port}
security = "none"
user = "{SENDER}"
folder = "INBOX"

[schedule]
timezone = "UTC"
days = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
start = "00:00"
end = "24:00"
daily_cap = 20
pace_seconds = 0

[campaign]
file = "campaign.toml"
"""

BAD_TOUCH = '''
[[touch]]
subject = "Hi {first_name}"
body = """
Hi {first_name},

I loved {compliment}. [Add a stat about their industry here]

Want to talk?
"""
'''

step("init in an empty folder")
check(not (WORK / "outreach.toml").exists(), "the folder starts without a config")
run("init")
check((WORK / "outreach.toml").exists() and (WORK / "campaign.toml").exists() and (WORK / "outreach.db").exists(),
      "outreach.toml, campaign.toml and outreach.db created")

step("point the config at the local servers, open the window, pace 0")
(WORK / "outreach.toml").write_text(TEST_CONFIG)
good_campaign = (WORK / "campaign.toml").read_text().replace("wait_days = 4", "wait_days = 0")
(WORK / "campaign.toml").write_text(good_campaign)
out = run("doctor", "--no-dns")
check("OK    SMTP login" in out and "OK    IMAP login and folder" in out, "doctor logs in to SMTP and IMAP")

step("import the example leads")
out = run("import", "leads.example.csv")
check("3 new" in out, "3 contacts imported")

step("lint blocks a bad touch")
(WORK / "campaign.toml").write_text(BAD_TOUCH)
out = run("lint", expect=1)
check("{compliment} is not a column" in out, "unknown placeholder blocked")
check("{first_name} is blank for 1 of 3" in out, "bare placeholder some contacts lack blocked")
check("Leftover template text" in out, "leftover template text blocked")
run_in_terminal("approve", "--all", expect=1)
(WORK / "campaign.toml").write_text(good_campaign)
out = run("lint")
check("0 campaign error(s), 0 contact(s) blocked" in out, "the example campaign lints clean")

step("approval gate: nothing sends before approval")
out = run("send")
check("Held 3: not approved." in out and not smtp.messages, "3 held, the sink is empty")
out = run("approve", "--all")
check("Nothing to approve." in out and not smtp.messages, "approve without a preview approves nobody")

step("preview, then approve")
out = run("preview")
check("3 previewed" in out and "Saturday sourdough" in out and "Hi there," in out,
      "every touch shown, with the line and the fallback greeting")
out = run("approve", "--all", expect=1)
check("own terminal" in out, "approve refuses to run without a terminal (an agent's shell)")
run("approve", "--all", "--yes", expect=2)
out = run_in_terminal("approve", "--all")
check("Approved 3." in out, "3 approved by a person at a terminal")

step("send: window forced open, pace 0")
out = run("send")
check(out.count("SENT touch 1") == 3, "3 first emails sent")
mails = smtp.parsed()
check(len(mails) == 3, "3 emails landed in the sink")
check(all(m.get_content_type() == "text/plain" and not m.is_multipart() for m in mails), "all plain text, no HTML part")
check(all(m["From"].addresses[0].addr_spec == SENDER for m in mails), "sent from the user's own address")
by_to = {m["To"]: m for m in mails}
check("Saturday sourdough" in by_to[MAYA].get_content(), "Maya's email carries her line")
check("Hi there," in by_to[DENTAL].get_content(), "the contact without a name gets the fallback")

step("a reply and an opt-out appear in the inbox")
imap.deliver(reply(f"Maya <{MAYA}>", SENDER, "Re: " + by_to[MAYA]["Subject"],
                   "Yes please, send it over. Mornings are best.", in_reply_to=by_to[MAYA]["Message-ID"]))
imap.deliver(reply(LEO, SENDER, "Re: your email", "Please remove me from your list."))
imap.deliver(reply("news@shop.example.net", SENDER, "Weekly deals", "Not a reply to anything of ours."))
out = run("sync")
check(f"replied: {MAYA}" in out and f"unsubscribed: {LEO}" in out, "sync marks Maya replied and Leo unsubscribed")
out = run("status")
check("replied 1" in out and "unsubscribed 1" in out and "Suppressed: 1" in out, "status shows both")

step("send again: only the contact who did not reply gets the follow-up")
out = run("send")
check(out.count("SENT touch 2") == 1 and DENTAL in out, "one follow-up, to the silent contact")
check(len(smtp.to(MAYA)) == 1 and len(smtp.to(LEO)) == 1, "Maya and Leo got nothing more")
follow = smtp.to(DENTAL)[-1]
check(follow["In-Reply-To"] == by_to[DENTAL]["Message-ID"] and follow["Subject"].startswith("Re: "),
      "the follow-up threads under the first email")
out = run("send")
check("Nothing to send." in out and len(smtp.messages) == 4, "a third run sends nothing; 4 emails in total")
out = run("suppress", "--list")
check(LEO in out, "Leo is on the suppression list")

step("export replies for Claude to read")
out = run("replies", "--export")
data = json.loads((WORK / "replies.json").read_text())
kinds = {r["contact"]["email"]: r["kind"] for r in data["replies"]}
check(kinds == {MAYA: "reply", LEO: "unsubscribe"}, "replies.json holds the reply and the opt-out, nothing else")
check(data["replies"][0]["we_sent"]["subject"] == by_to[MAYA]["Subject"], "each item carries what we sent")
out = run("replies", "--export")
check("No new replies" in out and len(json.loads((WORK / "replies.json").read_text())["replies"]) == 2,
      "a second export has nothing new and leaves the file alone")

smtp.close()
imap.close()
print(f"\nEND-TO-END PASSED ({steps} steps)")
