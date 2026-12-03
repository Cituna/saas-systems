---
name: free-tool
description: Build a free one-box checker page for the user's product: one input (a website, a handle, a domain), a useful answer in seconds, and the signup right after the answer with their input already filled in. Starts from a working, tested template (Node, no dependencies, SSRF-guarded fetches, signup capture, a visits-to-signups counter) and adapts the check to what the product does. Use when the user says build a free tool, lead magnet, free checker, grader, calculator page, a tool page that gets signups, or "my blog gets no signups".
---

# Free tool: one box, an answer, then the signup

A blog post asks people to read first and sign up later. A one-box tool answers their question
the moment they type, and asks for the email while the answer is still on screen. Build the
smallest useful check the product can run, give it one input, and put the signup after the answer.

`TEMPLATE` below is the `template/` folder beside this SKILL.md. It works as shipped: the example
check is "Can AI search engines read your website?".

## 1 · Pick the check (agree it with the user before building)

Ask what the product does, then propose two or three checks that pass all four tests:
- **One input** a stranger already has: their website, their email domain, a handle, a URL.
- **An answer in under about 15 seconds**, from public data, with no account.
- **Something they did not know**, shown as pass or fail with the fix in plain words.
- **It leads to the product**: the paid product does this check properly, every week, or at scale.

Examples: an email tool checks SPF, DKIM and DMARC for a domain. A social scheduler checks a post's
length on every network. An SEO or AI-visibility tool checks what crawlers can read (the example).
A pricing tool asks one number and shows the result.

## 2 · Copy the template and make it theirs

```
cp -R TEMPLATE ./free-check && cd free-check && npm test
```

- `config.json`: the product name, the headline in the visitor's own words (their problem, not
  your feature), one sentence under it, the button text, and the signup line (`cta.text`,
  `cta.button`). Set `cta.url` to the product's signup page: the visitor arrives there with
  `?site=...` filled in. The email never goes in a URL; it is in `signups.csv` and the webhook.
- Write the same headline and sentence into `public/index.html` (`<title>`, `<meta name="description">`,
  the `<h1>` and `.sub`), so search engines and AI crawlers see them without running JavaScript.
- `lib/checks.mjs`: replace or extend `runChecks`. Each check returns
  `{ id, label, status: 'pass'|'warn'|'fail'|'info', detail, fix }`. `score` counts every check except `info`.
  Every fetch of a URL the visitor typed goes through `safeGet` from `lib/safeFetch.mjs`. Never call
  `fetch` on user input directly: that lets a stranger reach your private network (SSRF).
- Update `test/checks.test.mjs` and `test/fixture.mjs` for the new check, and keep the safeFetch
  and server tests passing.

## 3 · Try it on real input

```
npm test
PORT=8787 npm start
```

Open http://localhost:8787 and run three real inputs: one that passes, one that fails, one that
cannot be reached. Every result needs a detail and, when it is not a pass, a fix a non-expert can act on.

## 4 · Ship it where the visitors already are

- It runs anywhere Node 20+ runs, and there is a Dockerfile. Set `DATA_DIR` to a persistent volume
  (signups go to `signups.csv` there), `STATS_KEY` to a secret, `TRUST_PROXY=1` only when exactly one
  proxy sits in front, and `SIGNUP_WEBHOOK` to send each signup to your CRM or email tool.
- The server listens on 127.0.0.1 unless `HOST` says otherwise. The Dockerfile sets `HOST=0.0.0.0`;
  outside Docker, put it behind your proxy rather than opening the port.
- Put it on the product's own domain (`/tools/<name>` or a subdomain) and link it from the home page
  and the navigation. That is where both the visitors and the search credit go.
- Do not deploy, buy a domain or change DNS without the user's go-ahead.

## 5 · Measure it

`/api/stats?key=STATS_KEY` gives visits, checks, signups and the signup rate. Bots that announce
themselves are not counted as visits, but many bots do not announce themselves, so compare the counts
with your analytics. Read the counts weekly. If people check but do not sign up, change the signup
line or the offer before you change the tool.
