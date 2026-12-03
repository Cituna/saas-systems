# 5 systems that run a SaaS, for Claude Code

Five working systems you install in Claude Code and run on your own business. Each one comes with a skill
(so Claude knows the method), the code it runs, and a selftest that installs it into an empty folder and
runs it end to end.

| # | System | What it does | Cost a month |
|---|---|---|---|
| 01 | [Outreach](01-outreach/) | Claude researches each business and writes one true line about it. You approve every email. Plain text goes out from your own domain, one a minute. It reads replies and drafts answers. | $0 plus your email |
| 02 | [Social posting](02-social/) | One idea, written for each network. A checker catches what a network would refuse. PostWharf queues the month in one call, as drafts first. | $15 ([PostWharf](https://postwharf.com)) |
| 03 | [SEO and AI search](03-seo/) | A polite crawler, 8 page checks and an agent that verifies each finding on the live page. AI-visibility tracking runs on Cituna. | $0, or $19.99 with [Cituna](https://cituna.com) Lite |
| 04 | [Short videos](04-video/) | Hook, script, claims check, storyboard, free local voice, render, review. It refuses to render an opening that breaks the attention rules. | $0 |
| 05 | [A free tool](05-free-tool/) | A one-box checker page for your product. They type their site, get an answer in seconds, and the signup sits right under it. | $0 |

With Claude Pro ($20) for the brain, all five come to **$54.99 a month plus your email**.

PostWharf and Cituna are mine, and systems 02 and 03 run on them. Everything else here is free and runs on your machine.

- **[PostWharf](https://postwharf.com)** queues a month of posts across 10 networks from Claude in one call. 7 days free.
- **[Cituna](https://cituna.com)** shows who ChatGPT and the other AI engines recommend when your buyers ask. Free scan and 3-day free trial.

## Install

```bash
git clone https://github.com/Cituna/saas-systems && cd saas-systems
./install.sh            # all five, into ~/.claude/skills
./install.sh 01 05      # or just the ones you want
./install.sh --project  # or into ./.claude of the folder you run it from
```

If you already have a skill with the same name, it is moved to `~/.claude/skill-backups`, never deleted.

Each system's README has its own setup (an email account for 01, a PostWharf key for 02, Node and Python
for 04) and the exact prompt to start with.

## Prove it works first

Every system has a `selftest.sh` that installs it into an empty temporary folder and runs it end to end.
Nothing is sent or posted:

```bash
01-outreach/selftest.sh    # local mail server stand-ins, full send and reply flow, 27 unit tests
02-social/selftest.sh      # checks a good and a bad batch, builds the PostWharf payload
03-seo/selftest.sh         # installs, crawls a small public sample politely, runs the 8 checks
04-video/selftest.sh       # installs Remotion and the voice, renders a real 20-second MP4
05-free-tool/selftest.sh   # template tests, a live check, a refused private address, a signup
```

## Rules every system follows

- Claude drafts. You approve anything that sends, posts or publishes.
- No keys in files. Secrets come from environment variables.
- Claims need sources. The video pipeline refuses a factual line with no source, and the free tool
  explains every result.

## License

MIT for everything in this repository. The video pipeline downloads Remotion, which has its own license:
free for individuals and companies of up to 3 people. See [04-video/THIRD_PARTY.md](04-video/THIRD_PARTY.md).
The robots.txt parser in 05 comes from [Cituna/ai-crawler-check](https://github.com/Cituna/ai-crawler-check) (MIT).
