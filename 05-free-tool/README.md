# 05 · A free tool that signs people up

**Cost:** $0. It runs on whatever already hosts your app.

## Why

A blog post asks a stranger to read first and sign up later.
A one-box tool turns that around. They type something they already have (their website, their
domain, a handle), get a useful answer in seconds, and the signup is right under the answer while
it is still on screen. The answer is the reason to sign up, so the order does the selling.

## What you get

- A Claude Code skill, `free-tool`. It helps you pick the smallest useful check your product can
  run from one input, then builds the page.
- A working template, tested and with no dependencies (Node 20+):
  - one input, an answer in seconds, every result explained with a fix, and the signup form right
    under the answer, with the visitor's input passed to your signup page;
  - the example check, "Can AI search engines read your website?", which tests robots.txt rules for
    ChatGPT, Claude, Perplexity, Google and Bing, plus readability without JavaScript, title,
    description, H1, canonical, schema and sitemap;
  - every fetch of a typed URL guarded against SSRF: private, loopback and cloud-metadata addresses
    are refused in every spelling (IPv4-mapped IPv6 included), at DNS lookup and on every redirect;
  - each fetch capped at 1.5 MB and 15 seconds, and parsing that stays fast on hostile pages;
  - signups saved to `signups.csv`, with an optional webhook to your CRM;
  - a per-IP rate limit;
  - a visits, checks and signups counter at `/api/stats`, so you know whether it works.
- A Dockerfile, and tests covering the guard, the checks and the whole server.

## Install

```bash
./install.sh            # into ~/.claude/skills (or: ./install.sh --project)
```

## Run

Ask Claude: *"Build a free tool page for my product."* Claude:
1. proposes two or three checks your product could offer and agrees one with you;
2. copies the template and writes your headline in your visitor's words;
3. swaps in your check and updates the tests;
4. runs it locally on real inputs.

It does not deploy or touch DNS without your go-ahead.

The template on its own:

```bash
cp -R ~/.claude/skills/free-tool/template ./free-check && cd free-check
npm test && npm start          # http://localhost:8787
```

## Test it

```bash
./selftest.sh
```

It installs into an empty temporary home folder and copies the template into an empty project. Then it
runs the 6 tests, starts the server, checks a live public site, confirms that a cloud-metadata address
is refused, and records a signup.

## Limits

- A check is only as useful as what it finds. Pick one whose answer surprises people.
- The visit counter skips bots that say they are bots. Many bots do not, so compare the counts with
  your analytics.
- The example check reads the HTML your server sends. It does not run JavaScript.
- Signups land in a CSV file unless you set `SIGNUP_WEBHOOK`. Back up `DATA_DIR`.
- The server listens on 127.0.0.1 unless you set `HOST` (the Dockerfile sets `0.0.0.0`). Set
  `TRUST_PROXY=1` only when exactly one proxy sits in front of it.
