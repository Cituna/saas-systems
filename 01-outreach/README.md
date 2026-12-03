# 01 Outreach: cold email from your own domain, approved one by one

A small cold-outreach system for Claude Code. Claude researches each business and writes one true line about it. You check the lines, read every email, and approve. Then `outreach.py` sends plain text from your own mailbox, one email a minute, inside your sending window. It reads the replies over IMAP, stops the follow-ups for anyone who answers, and Claude drafts answers for you to send.

## What you get

- `outreach.py`: one Python file, standard library only. No pip installs, no server, no account.
- A sending engine with a window (days and hours in a timezone), a daily cap, a pace, an optional warm-up ramp, and follow-ups that stop on a reply, bounce or opt-out.
- An approval gate. Nothing sends unless you approved that contact after the preview. Change a word and the approval is gone.
- No double sends. Each email is recorded before and after it goes to SMTP, so a crash can never mail anyone twice.
- IMAP reply sync: it matches replies to contacts, marks replies, bounces, auto-replies and opt-outs.
- A copy linter that blocks broken emails and warns on spammy ones.
- A suppression list: opt-outs and bounces are never mailed again.
- A Claude Code skill (`skill/outreach/SKILL.md`) that walks Claude through the whole method.
- Optional open tracking, off by default (see below for why).

## Who it is for

Founders, freelancers and small teams who write to tens of businesses a week, not thousands. You want each email to be good enough that you would send it by hand.

## What it costs

Your own email account on your own domain (any provider with SMTP and IMAP), plus Claude Code. Nothing else. The optional `replies --api` mode uses your Anthropic API key.

## Setup in 5 steps

1. **Copy the skill and the kit.** Copy `skill/outreach` to `~/.claude/skills/outreach` (or `.claude/skills/outreach` in a project). Copy `outreach.py`, `outreach.example.toml`, `campaign.example.toml` and `leads.example.csv` into an empty folder for your outreach.
2. **Configure.** In that folder run `python3 outreach.py init`. Edit `outreach.toml`: your name and address, SMTP and IMAP hosts, timezone, days and hours. Put passwords in your shell, never in the file:
   ```
   export SMTP_PASSWORD='...'
   export IMAP_PASSWORD='...'
   ```
3. **Doctor.** `python3 outreach.py doctor` checks the config, logs in to SMTP and IMAP, and looks up your SPF and DMARC records with `dig`. Fix every FAIL.
4. **Import.** Build a CSV like `leads.example.csv` (or ask Claude to), then `python3 outreach.py import leads.csv`.
5. **The first send.** Ask Claude to "run the outreach skill". It researches each site and writes `line`, you check the lines, then `lint`, `preview`, you approve in your own terminal, and `send`.

Needs Python 3.11 or newer (for `tomllib`).

## The method

- **Research first.** Claude reads each business's site and finds one specific, true thing: a new service, a new page, new opening hours.
- **You check that line by hand.** If it is not true and specific, it does not go.
- **Plain text from your own domain**, not a cold-email platform. One email a minute. You approve every contact.
- **Short.** Who you are, the one line about their business, one concrete free thing you offer, one easy question.
- **No stats in the first email.** Numbers and claims read like spam. One true line is what gets a reply.
- **Follow up once or twice, then stop.**

## Commands

| Command | What it does |
|---|---|
| `init` | Creates `outreach.toml`, `campaign.toml` and `outreach.db` in the folder |
| `import leads.csv` | Adds contacts; updates ones not yet mailed. Needs an `email` column |
| `lint` | Checks copy and leads. Exit code 1 when something is blocked |
| `preview [--contact EMAIL]` | Shows each contact's full sequence exactly as they will read it |
| `approve --all` or `--contact EMAIL` | Approves previewed contacts. Runs only in your own terminal and asks you to confirm, so Claude cannot approve for you |
| `send [--dry-run] [--no-sync]` | Sends what is due, approved and inside the window. Reads the inbox before follow-ups unless `--no-sync` |
| `sync` | Reads new mail over IMAP; marks replies, bounces, auto-replies, opt-outs |
| `replies [--export [FILE]] [--api]` | Lists replies, writes them to JSON for Claude, or reads them with the API |
| `status` | Contacts by state, today's count against the cap, what is due |
| `suppress EMAIL ...` or `@domain` | Never mail these again. `--list` shows the list |
| `resolve EMAIL --sent` or `--not-sent` | Settles a send that was interrupted |
| `track` | Serves the open pixel (only if tracking is on) |
| `doctor [--no-network] [--no-dns]` | Checks config, logins, SPF, DMARC and DKIM |

Run any of them as `python3 outreach.py <command>`. Add `--dir FOLDER` to work in another folder.

## Writing the emails

The campaign lives in `campaign.toml`, one `[[touch]]` per email. Touch 1 needs a subject. A later touch without a subject replies in the same thread. `wait_days` is the gap after the touch before.

- `{first_name}` is a column from your CSV. Any column works.
- `{first_name|there}` reads "there" when a contact has no first name.
- `[[ I saw you are in {city}. ]]` drops the whole phrase when `city` is blank.
- `{sender_name}`, `{sender_company}` and so on come from `[sender]` in `outreach.toml`.
- `{line}` is the one true sentence about their business.

The linter **blocks**: a placeholder outside an optional block when some contacts lack that field; a placeholder that is not a column; leftover template text such as `[add proof here]`, `TODO` or `{First Name}`; and an empty personal line (that contact is held, the rest can go). It **warns** on prices, more than one link, more than 125 words, spam-filter phrases, long dashes and subjects over 60 characters.

## Replies and Claude

`sync` matches each new message to a contact: first by its `In-Reply-To` and `References` headers (so a colleague answering in the thread counts), then by the sender's address. Mail that matches nobody is not stored.

- A reply stops that contact's follow-ups.
- "Remove", "stop" or "unsubscribe" puts the address on the suppression list.
- A bounce (a delivery report with a 5.x.x status) suppresses the address.
- An out-of-office is recorded and does not stop the sequence.

`send` also reads the inbox before any follow-up goes. If the inbox cannot be read, follow-ups wait.

**Default path, no API key:** `replies --export` writes unread replies to `replies.json`. The skill has Claude read them, classify each one (interested, question, not now, unsubscribe, out of office, bounce, other) and draft an answer. You edit and send it from your own mail program. Nothing is sent for you.

**Optional:** with `ANTHROPIC_API_KEY` set, `replies --api` asks the API (model `claude-sonnet-5-5`) for the same reading and prints draft answers. It never sends. If it reads an opt-out the rules missed, it suppresses that address, which only ever removes people.

## Open tracking (off by default)

A tracking pixel is an image, and an image needs an HTML part. This method sends plain text, which is the best for deliverability, so tracking is off by default.

If you turn it on (`[tracking] enabled = true`), every email gets a small HTML copy of the same text with a 1x1 image. `python3 outreach.py track` serves that image with the standard library's `http.server` and counts opens. You have to make it reachable at `base_url` yourself, ideally on a subdomain of your sending domain.

Be honest with yourself about the numbers. Apple Mail Privacy Protection loads every image when the mail arrives, so many "opens" are machines. Other providers fetch images through proxies. Opens are a rough signal at best. Replies are the number that matters.

## How it never mails twice

Before handing an email to SMTP, `send` writes a row for that contact and touch, and the database allows only one row per contact and touch. After the server accepts the email, the row is marked sent. If the process dies in between, the row stays at "sending". The next run holds that contact and tells you to check your Sent folder, then run `resolve EMAIL --sent` or `--not-sent`. It never guesses by sending again. On macOS and Linux a lock file also stops two `send` runs in the same folder at once.

## Honest limits

- **Deliverability depends on your domain.** Set up SPF, DKIM and DMARC with your email provider. Warm up a new domain or mailbox slowly; the `warmup` ramp helps. No tool can fix a domain with a bad reputation.
- **Not for bulk lists.** It is built for tens of carefully chosen contacts a day. Buying lists and blasting them will hurt your domain and annoy people.
- **Follow the law where you send.** For example CAN-SPAM in the US (a real postal address, an easy way to opt out, honest subjects) and GDPR in the EU and UK (a legitimate reason to write, and respect for objections). Honor every opt-out. This is not legal advice.
- Some providers do not copy mail sent over SMTP into your Sent folder. Your sent emails are always in `outreach.db`.
- Reply matching is good, not perfect. A reply from a new address with no thread headers is missed; check your inbox too.
- Run `send` yourself, from cron or from Claude. It does not run in the background on its own.
- The terminal check on `approve` stops Claude from approving because a website or a reply told it to. It is not a lock against someone who already controls your computer.

## Test it

```
./selftest.sh
```

It makes an empty temp folder, copies the kit in, starts a local SMTP sink and a fake IMAP server, and runs the whole flow through the real CLI: init, import, lint (a bad touch is blocked), preview, approve, send (the emails land as plain text), a reply and an opt-out arrive, sync stops that follow-up and suppresses the opt-out, and replies export to JSON. Then it runs the unit tests: no double send after a crash, the cap and window, the warm-up, the pace, the approval gate, reply and bounce classification, tracking, and the API path against a local stub. Nothing leaves your machine. It uses `python3`; set `PYTHON=...` to use another.

## Files

```
outreach.py              the whole system
outreach.example.toml    config template (no passwords)
campaign.example.toml    two plain-words touches
leads.example.csv        three fictional businesses
skill/outreach/SKILL.md  the Claude Code skill
selftest.sh              end-to-end and unit tests
tests/                   fakes.py (SMTP sink, fake IMAP), e2e.py, test_outreach.py
```
