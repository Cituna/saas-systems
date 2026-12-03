# 03 · SEO: crawl, eight checks, an agent to verify each one

A Claude Code skill that checks the pages of a site you own (a sample by default, or all of them)
and hands back one ranked work list.
Code finds the candidates. An agent per check opens the real pages, confirms or refutes each
finding, and traces it to the template that causes it. Nothing here edits your site.

## What you get

- **A polite crawler.** It reads robots.txt first and obeys it (including Crawl-delay), finds pages
  from the sitemap (or by following links from the home page when there is none), and makes one
  request every 2 seconds, never in parallel. It backs off on errors and slow replies. By default it
  takes a sample of 100 pages spread across the site's sections, home page first.
- **Eight checks in code**, in seconds, no model:
  meta tags · H1/H2 headings · images (alt text, size, lazy loading) · canonicals and URL form ·
  duplication and template families · structure (click depth, hubs, breadcrumbs, schema) ·
  sitemap and robots.txt (including which AI crawlers are blocked) · internal links.
  Each writes every offender to a JSON file, and `SUMMARY.md` ranks them P1 to P3.
- **Ten agents.** Eight verifiers, one per check. A competitor-compare agent puts your key pages
  beside the rival pages for the same search and lists the topic gaps. A backlink-finder agent finds
  roundups, directories and unlinked mentions, and checks each one. It never sends anything.
- **The standard the checks cite** (`skills/seo-standard`): what counts as a blocker, the traps that
  make checkers lie, and the Google page behind each rule.

## Cost

- The crawl, the checks and the agents are free. No API keys. The agents use your normal Claude Code
  usage.
- Optional: [Cituna](https://cituna.com) adds Search Console data and AI-visibility tracking (which
  AI engines name your site, and which pages they read). Lite is $19.99/mo: 5 AI engines and 8
  AutoSEO articles a month. There is a free scan and a 3-day free trial.

## Install in 3 steps

You need [Node.js](https://nodejs.org) 20.18 or later and Claude Code.

1. Get this folder (clone or download the repo) and open a terminal in `03-seo`.
2. Run `bash install.sh`. It copies the skills and agents into `~/.claude` and installs the one
   dependency (cheerio, pinned). For one project only, run `bash /path/to/03-seo/install.sh --project`
   from that project's folder: it installs into its `./.claude`.
3. Start a new Claude Code session and ask: `run the SEO checks on example.com`.

Optional, to connect Cituna:

```bash
claude mcp add --transport http cituna https://mcp.cituna.com/mcp
```

then type `/mcp`, pick cituna and choose Authenticate. The verify agents then use Search Console on
their own, and Cituna's free [cituna-skills](https://github.com/Cituna/cituna-skills) (cited, audit,
sources, rivals, clicks) answer the AI-visibility questions. `install.sh` prints the one-line install
for those.

## One example run

The free part runs from a terminal too:

```bash
node ~/.claude/skills/seo-check/scripts/prep.mjs example.com --sample 20
```

Against example.com (one page, no sitemap, no robots.txt) the top of `SUMMARY.md` reads:

```
- Scope: no sitemap found: 1 pages found by following links from the home page on 2026-12-03, 1 fetched OK.

## P1 candidates: lose indexing or split ranking

- **C1** (canonical, blocker) 1 of 1: indexable page has no canonical (R1). e.g. /
- **SM1** (sitemap, blocker) 1 of 1: no parseable sitemap (R9). e.g. /sitemap.xml
- **SM2** (sitemap, blocker) 1 of 1: robots.txt missing or not 200 (R9). e.g. /robots.txt

## P2 candidates: cost clicks or crawl

- **M7** (meta, warn) 1 of 1: no meta description. e.g. /
- **M12** (meta, warn) 1 of 1: no og:image (R6 - the highest-leverage warning). e.g. /
- **H1** (headings, warn) 1 of 1: no <h1>. e.g. /
- **S11** (structure, warn) 1 of 1: no JSON-LD at all (R7). e.g. /
```

In Claude Code, the skill then sends a verify agent to each check that fired, plus the two research
agents, and writes `CHECKS-<date>.md`: the confirmed work list (P1 first, each with the fix at the
source and the Google page it rests on), decisions for you, false positives with the reason,
competitor topic gaps and backlink prospects.

`bash selftest.sh` installs into an empty temporary home and runs the whole free part against a
public example site (htmx.org, 15 pages, one every 2 seconds), asserting every output.
`bash selftest.sh yoursite.com` runs it against your own site instead.

## Honest limits

- **It reads the HTML the server sends.** It does not run JavaScript. A page that shows its content
  only after scripts run looks empty to it (check S20 flags this), as it may to AI crawlers.
- **It is slow on purpose.** One request every 2 seconds: 100 pages take about 4 minutes, and
  `--full` on a big site takes hours. A sample is a sample: orphan and reachability counts are
  bounds, and the summary says so.
- **The agents need Claude Code.** The scripts run anywhere with Node. Without the agents, the
  findings are unverified candidates.
- **No traffic data without Search Console.** Which page earns, which URL form ranks, and indexed
  `http://` or staging copies of the site need Search Console (here through Cituna).
- **Not covered:** Core Web Vitals, local SEO, hreflang, e-commerce product data.
- Only check sites you own or run. The crawler is polite, but it is still traffic.

## Files

```
install.sh, selftest.sh
skills/seo-check/        SKILL.md (the entry point), references/check-protocol.md, workflows/ (optional Workflow script)
skills/seo-standard/     SKILL.md and references/ (rules, every check ID, Google's pages, AI crawlers)
agents/                  8 seo-check-* verifiers, seo-competitor-compare, seo-backlink-finder
scripts/                 crawl.mjs, run.mjs, prep.mjs, checks/*.mjs, compare.mjs, linkcheck.mjs; npm test (offline)
```

To uninstall, delete `skills/seo-check`, `skills/seo-standard` and the ten files named in `agents/` here
from `~/.claude`.
