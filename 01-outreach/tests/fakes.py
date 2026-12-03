"""Local stand-ins for a mail provider, for tests only.

SMTPSink: smtpd left the standard library in Python 3.12, so this is a small
SMTP server on socketserver that keeps every message it accepts.
FakeIMAP: speaks just what imaplib sends during a sync: CAPABILITY (imaplib asks
right after the greeting), LOGIN, SELECT/EXAMINE, UID SEARCH, UID FETCH, NOOP, LOGOUT.
"""
import base64
import re
import socketserver
import threading
from email import message_from_bytes, policy


class _Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def _start(handler) -> _Server:
    server = _Server(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True).start()
    return server


class SMTPSink:
    def __init__(self):
        self.messages = []     # (mail_from, [rcpt_to], raw bytes)
        self.logins = []
        self.refuse = {}       # address -> reply line, e.g. "550 5.1.1 no such user"
        sink = self

        class Handler(socketserver.StreamRequestHandler):
            def say(self, line):
                self.wfile.write(line.encode() + b"\r\n")

            def handle(self):
                self.say("220 sink.test ESMTP ready")
                mail_from, rcpts = None, []
                while True:
                    line = self.rfile.readline()
                    if not line:
                        return
                    cmd = line.decode("utf-8", "replace").strip()
                    verb = cmd[:4].upper()
                    addr = (re.search(r"<([^>]*)>", cmd) or [None, ""])[1]
                    if verb == "EHLO":
                        self.wfile.write(b"250-sink.test\r\n250 AUTH PLAIN\r\n")
                    elif verb == "HELO":
                        self.say("250 sink.test")
                    elif verb == "AUTH":
                        parts = cmd.split()
                        sink.logins.append(base64.b64decode(parts[2]).split(b"\0")[1].decode())
                        self.say("235 2.7.0 Authentication successful")
                    elif verb == "MAIL":
                        mail_from, rcpts = addr, []
                        self.say("250 OK")
                    elif verb == "RCPT":
                        if addr in sink.refuse:
                            self.say(sink.refuse[addr])
                        else:
                            rcpts.append(addr)
                            self.say("250 OK")
                    elif verb == "DATA":
                        self.say("354 End data with <CR><LF>.<CR><LF>")
                        chunks = []
                        while True:
                            data = self.rfile.readline()
                            if not data or data in (b".\r\n", b".\n"):
                                break
                            chunks.append(data[1:] if data.startswith(b"..") else data)
                        sink.messages.append((mail_from, rcpts, b"".join(chunks)))
                        self.say("250 OK queued")
                    elif verb == "RSET":
                        mail_from, rcpts = None, []
                        self.say("250 OK")
                    elif verb == "NOOP":
                        self.say("250 OK")
                    elif verb == "QUIT":
                        self.say("221 Bye")
                        return
                    else:
                        self.say("502 not implemented")

        self.server = _start(Handler)
        self.port = self.server.server_address[1]

    def parsed(self):
        return [message_from_bytes(raw, policy=policy.default) for _, _, raw in self.messages]

    def to(self, address):
        return [m for m in self.parsed() if m["To"] == address]

    def close(self):
        self.server.shutdown()
        self.server.server_close()


class FakeIMAP:
    def __init__(self, password="test-password"):
        self.mailbox = []      # (uid, raw bytes)
        self.next_uid = 1
        self.validity = 7
        self.commands = []
        imap = self

        class Handler(socketserver.StreamRequestHandler):
            def say(self, line):
                self.wfile.write(line.encode() + b"\r\n")

            def handle(self):
                self.say("* OK fake IMAP ready")
                while True:
                    line = self.rfile.readline()
                    if not line:
                        return
                    text = line.decode("utf-8", "replace").rstrip("\r\n")
                    imap.commands.append(text)
                    tag, _, rest = text.partition(" ")
                    cmd, _, args = rest.partition(" ")
                    cmd = cmd.upper()
                    if cmd == "CAPABILITY":
                        self.say("* CAPABILITY IMAP4rev1 AUTH=PLAIN")
                        self.say(f"{tag} OK CAPABILITY completed")
                    elif cmd == "LOGIN":
                        ok = args.endswith(f'"{password}"')
                        self.say(f"{tag} OK LOGIN completed" if ok else f"{tag} NO [AUTHENTICATIONFAILED] bad login")
                    elif cmd in ("SELECT", "EXAMINE"):
                        self.say(f"* {len(imap.mailbox)} EXISTS")
                        self.say("* 0 RECENT")
                        self.say(f"* OK [UIDVALIDITY {imap.validity}] UIDs valid")
                        self.say(f"* OK [UIDNEXT {imap.next_uid}] next")
                        self.say("* FLAGS (\\Seen \\Answered)")
                        mode = "READ-ONLY" if cmd == "EXAMINE" else "READ-WRITE"
                        self.say(f"{tag} OK [{mode}] {cmd} completed")
                    elif cmd == "UID":
                        self.uid(tag, args)
                    elif cmd == "NOOP":
                        self.say(f"{tag} OK NOOP completed")
                    elif cmd == "LOGOUT":
                        self.say("* BYE logging out")
                        self.say(f"{tag} OK LOGOUT completed")
                        return
                    else:
                        self.say(f"{tag} BAD unknown command")

            def uid(self, tag, args):
                sub, _, crit = args.partition(" ")
                uids = [u for u, _ in imap.mailbox]
                if sub.upper() == "SEARCH":
                    m = re.search(r"UID (\d+):\*", crit, re.I)
                    hits = uids
                    if m:
                        hits = [u for u in uids if u >= int(m.group(1))] or uids[-1:]  # n:* includes the top UID
                    self.say("* SEARCH" + "".join(f" {u}" for u in hits))
                    self.say(f"{tag} OK SEARCH completed")
                elif sub.upper() == "FETCH":
                    wanted = set(crit.split(" ")[0].split(","))
                    for seq, (u, raw) in enumerate(imap.mailbox, 1):
                        if str(u) in wanted:
                            self.wfile.write(f"* {seq} FETCH (UID {u} BODY[] {{{len(raw)}}}\r\n".encode() + raw + b")\r\n")
                    self.say(f"{tag} OK FETCH completed")
                else:
                    self.say(f"{tag} BAD unsupported UID command")

        self.server = _start(Handler)
        self.port = self.server.server_address[1]

    def deliver(self, raw: bytes) -> int:
        self.mailbox.append((self.next_uid, raw))
        self.next_uid += 1
        return self.next_uid - 1

    def close(self):
        self.server.shutdown()
        self.server.server_close()


def reply(frm: str, to: str, subject: str, body: str, in_reply_to: str = "", headers: dict | None = None) -> bytes:
    """A plain-text email, as raw bytes, for dropping into the fake mailbox."""
    lines = [f"From: {frm}", f"To: {to}", f"Subject: {subject}", "Date: Wed, 02 Dec 2026 16:00:00 +0000",
             f"Message-ID: <{abs(hash((frm, subject, body)))}@mail.example.net>"]
    if in_reply_to:
        lines += [f"In-Reply-To: {in_reply_to}", f"References: {in_reply_to}"]
    lines += [f"{k}: {v}" for k, v in (headers or {}).items()]
    lines += ["MIME-Version: 1.0", "Content-Type: text/plain; charset=utf-8", "", body, ""]
    return "\r\n".join(lines).encode()


def bounce(failed: str, to: str, status: str = "5.1.1") -> bytes:
    """A delivery status notification (RFC 3464) for one failed recipient."""
    return (f"From: Mail Delivery System <mailer-daemon@mx.example.net>\r\nTo: {to}\r\n"
            f"Subject: Undelivered Mail Returned to Sender\r\nMessage-ID: <dsn-{failed}@mx.example.net>\r\n"
            "Date: Wed, 02 Dec 2026 16:05:00 +0000\r\nMIME-Version: 1.0\r\n"
            'Content-Type: multipart/report; report-type=delivery-status; boundary="b1"\r\n\r\n'
            "--b1\r\nContent-Type: text/plain\r\n\r\nThis message could not be delivered.\r\n\r\n"
            "--b1\r\nContent-Type: message/delivery-status\r\n\r\nReporting-MTA: dns; mx.example.net\r\n\r\n"
            f"Final-Recipient: rfc822; {failed}\r\nAction: failed\r\nStatus: {status}\r\n\r\n--b1--\r\n").encode()
