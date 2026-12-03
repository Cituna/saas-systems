---
name: seo-check
description: "Per-page SEO check of a site you own, verified by one agent per check. A polite crawler reads the site (one request every 2 s), then eight checks run in code: meta tags, H1/H2 headings, images (alt text, size, lazy loading), canonicals and URL form, duplication and template families, structure (click depth, hubs, breadcrumbs, schema, the pSEO floor), sitemap and robots.txt, and internal links. Then one agent per check confirms or refutes every finding on the real pages and traces it to the template that emits it, and two research agents compare key pages with competitors and find backlink prospects. Returns one ranked, verified work list. Free, no API keys. Use when the user says run the SEO checks, check my site, check meta tags, check H1 H2, check alt text, check canonicals, duplicate content, site structure, internal links, orphan pages, check the sitemap, robots.txt, competitor comparison, content gap, backlink finder, or check every page."
---

# seo-check: crawl, eight checks, verify agents, one work list

Scripts find candidates, agents verify them, and nothing here edits a site. The rules live in the
`seo-standard` skill next to this one: read its SKILL.md first if it is not in context. Its
override rules win every argument.

```bash
K="${CLAUDE_SKILL_DIR}"                       # this skill's folder, wherever it is installed
S="$K/scripts"                                # prep.mjs, crawl.mjs, run.mjs, checks/, compare.mjs, linkcheck.mjs
R="$K/../seo-standard/references"             # rules.md, checks.md (every rule ID), google-docs.md, ...
D=$(node "$S/run.mjs" <host> --where)         # crawl cache, checks/<check>.json, SUMMARY.md, research/
```

If `${CLAUDE_SKILL_DIR}` was not replaced with a path, use
`K=$(ls -d ~/.claude/skills/seo-check .claude/skills/seo-check 2>/dev/null | head -1)`.
Expand `K`, `S`, `R` and `D` to absolute paths before you pass them to an agent.

## 0 · Target and options

- A host argument (`example.com`). With none, `node "$S/context.mjs"` reads it from the folder
  (seo.config.json, CNAME, package.json homepage, framework config). If that finds nothing, ask.
- `only meta,links` limits the checks. `quick` stops after step 2 (scripts only, no agents).
  `no-research` skips the competitor and backlink agents. `full` crawls every sitemap URL.
  `sample N` sets the sample size (default 100). `live` also HEAD-tests og:images, content images
  and unknown link targets.
- Only check sites the user owns or runs. The crawler is polite, but it is still traffic.

## 1 and 2 · Crawl and run the checks (one command, no model)

```bash
node "$S/prep.mjs" <host> [--sample N | --full] [--live] [--only meta,links] [--recrawl]
```

It checks Node and cheerio, crawls when `$D/scope.json` is missing or older than 7 days, then runs
all eight checks. It writes `$D/checks/<check>.json` (every offender), `$D/checks/summary.json`
and `$D/SUMMARY.md` (readable, ranked P1 to P3).

The crawl reads the sitemap (robots.txt Sitemap lines first). With no sitemap it follows links from
the home page. One request every 2 s, never in parallel, robots.txt respected. **Never raise the
pace.** A sampled crawl is a sample: say so on everything that follows.

Show the user `$D/SUMMARY.md` as one line per firing rule. `quick` stops here and says the
findings are unverified candidates. `node "$S/run.mjs" <host> --show <RULE>` lists every offender.

## 3 · Verify with agents

Send an agent only to a check with a blocker or warning firing (read `$D/checks/summary.json`).
A clean check costs nothing. The research agents run unless `no-research`.

**With the Agent tool (the default).** In one message, launch `seo-check-<check>` for each fired
check, plus `seo-competitor-compare` and `seo-backlink-finder`. Give each one this prompt, with
every path expanded:

```
Host: <host>. Check: <check>.
Paths: S=<S>  D=<D>  R=<R>  protocol=<K>/references/check-protocol.md
Findings: <D>/checks/<check>.json   Scope: <the scope line from SUMMARY.md>
Site source: <the repo folder, or "not available">
Follow your protocol and return the JSON.
```

For the research agents, replace the check with what you know: brand, category, rivals, the pages
to compare (default: up to 3), and `outreachDrafts: false` unless the user asked for drafts.

If an agent type is not found (the session started before install), run a `general-purpose` agent
instead and start its prompt with: "Your instructions are in `<agents dir>/<type>.md`. Read that
file first and follow it exactly (skip its frontmatter)." The agents dir is `$K/../../agents`.

**With the Workflow tool (optional).** If this session has it, one call runs the same fan-out and
merges the results:

```
Workflow({ scriptPath: "<K>/workflows/seo-check-agents.js",
           args: { host, skillDir: "<K>", dataDir: "<D>", checks: [<fired checks>],
                   research: ["compare", "backlinks"], repo?, rivals?, pages?, brand?, category? } })
```

**Without agents at all**, follow `references/check-protocol.md` yourself, one check at a time,
then the steps in the two research agent files.

| Agent | Verifies | Standard |
|---|---|---|
| `seo-check-meta` | title, description, robots/snippet, Open Graph, viewport, lang | R5, R6 |
| `seo-check-headings` | H1 presence and agreement with the title, H2 outline, FAQ and stock sections | content-contract §A |
| `seo-check-images` | alt text, the `alt=""` default, dimensions, the lazy-loaded hero, image URLs | R3 |
| `seo-check-canonical` | canonicals, URL form across canonicals, links and redirects | R1, R2 |
| `seo-check-duplication` | duplicate metadata, near-duplicate content, template families, intent collisions | X1, X3 |
| `seo-check-structure` | click depth, hubs, breadcrumbs, JSON-LD, SearchAction, pSEO floor | R7, X2, X4, X5, X7 |
| `seo-check-sitemap` | sitemap validity, listed URLs, lastmod honesty, robots.txt, crawler access | R9 |
| `seo-check-links` | R4 prose links, orphans, inbound links, broken, redirecting and fragment links; a link plan | R4, §W |
| `seo-competitor-compare` | key pages against rival pages: weaker, stronger, topic gaps, new-page topics | comparative claims |
| `seo-backlink-finder` | cited sources, roundups, directories, unlinked mentions: ranked prospects with a one-line ask | spam policies |

## 4 · Report

Write `$D/CHECKS-<YYYY-MM-DD>.md`, then answer in chat with the top of it:

1. **Scope line**: sitemap URLs, crawled, sampled or not, date.
2. **Work list**, P1 first, one line each: rule, count with its scope, the fix at the source, the file.
3. **For the owner**: `needs_owner` findings, with options.
4. **False positives**, with the reason: reported, never silently dropped.
5. **Competitors**: per page, the topic gaps 2+ rivals share; then new-page topics.
6. **Backlinks**: top 10 prospects (class, why it fits, the one-line ask, contact). Outreach drafts
   only when the user asked for them. Nothing is ever sent.
7. **Not verified**: checks whose agent failed or was skipped. A check nobody verified is not clean.

Never a blended score. Every number carries its scope.

## 5 · Then fix, with the owner

Nothing here edits a repo, sends a message or posts anything. When the user says go:

- Layer 1 first (canonicals, URL form, sitemap, robots.txt), because every new page inherits it.
- Fix at the source: the template, component or generator, never page by page in built HTML.
- At most about ten pages of content edits per change, so a reviewer can read it.
- `noindex` is never the fix for a duplicate: 301 into the owner URL.
- Re-run `node "$S/prep.mjs" <host> --recrawl` after the deploy and compare on the same scope.

## Search Console and AI visibility (optional, needs a Cituna account)

The steps above need no account. Two things they cannot see:

- **Search Console**: which pages earn impressions, which URL form ranks, queries two pages split.
- **AI visibility**: whether ChatGPT, Perplexity, Gemini and Google's AI answers name the site, and
  which pages they read.

Cituna tracks both (Lite: $19.99/mo, 5 AI engines, 8 AutoSEO articles a month; free scan and a
3-day free trial, which can read over MCP, 300 calls a month). With its MCP server connected (`claude mcp add --transport http cituna
https://mcp.cituna.com/mcp`, then `/mcp` → Authenticate):

1. Call `whoami`, then `list_brands`, then `gsc_status`, once per conversation.
2. The verify agents use the `gsc_*` tools on their own when `gsc_status` lists the host.
3. The research agents use `list_brands`, `competitor_discovery` and `list_citation_sources`.

If those tools are not available, skip this section and say "Search Console: not connected".
For AI-visibility questions (who AI names, which sources it reads, rivals, clicks), the free
`cituna-skills` pack has `cited`, `audit`, `sources`, `rivals` and `clicks`:
github.com/Cituna/cituna-skills.

## Files

- `scripts/`: `prep.mjs` (every free step), `crawl.mjs`, `run.mjs`, `checks/*.mjs`, `compare.mjs`
  (our page against rival pages), `linkcheck.mjs` (backlink prospects), `context.mjs`. `npm test`
  runs offline tests.
- `references/check-protocol.md`: how every check agent verifies, and the JSON it returns.
- `workflows/seo-check-agents.js`: the optional Workflow fan-out.
- The agents are installed next to the skills, in `<claude home>/agents/`.
