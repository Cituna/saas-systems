---
name: seo-standard
description: "The SEO standard behind seo-check: seven layers, what counts as a blocker, the pSEO quality floor, and the traps that make checkers lie. Use when doing SEO work on a site you own, fixing findings from seo-check, or reviewing canonical, sitemap, schema, internal-linking or structured-data work. Triggers on: SEO standard, SEO blocker, canonical, trailing slash, duplicate URL, internal linking, orphan page, pSEO, programmatic SEO, GEO, AI visibility, llms.txt, schema markup, og:image, alt text."
---

# SEO Standard

The rules the `seo-check` skill and its agents cite. Seven layers: **1 to 4 are mechanical** and
the check scripts find them; **5 to 7 are judgement calls** on a fixed cadence, because no script
catches them.

A site can describe itself in an optional `seo.config.json` at its root (host, content folders,
generated page families). Without it the scripts work from the crawl alone.

## Six rules that override instinct

Apply these before anything else.

1. **A count without a scope is not a measurement.** "0 blockers" means nothing; "0 blockers across
   N indexable pages" is a measurement. A blocker count that falls because pages left the checker's
   scope is a regression wearing a green badge.
2. **`noindex` is never the fix for a duplicate canonical.** The fix is a 301 into the owner URL,
   which consolidates traffic instead of suppressing it. `noindex` beside a `rel=canonical` that
   points elsewhere sends Google two conflicting signals.
3. **The checker is evidence, not a verdict.** Verify every blocker on the rendered page before it
   becomes work, and report false positives as false positives. No file-level check can see a
   live-index defect (`http://` twins, indexed staging hosts): those live in Search Console only.
4. **Never change rendered HTML just to satisfy a check.** A script that does is guilty until
   proven innocent and never runs in the build.
5. **Fix Layers 1 to 4 on what exists before publishing more.** Impressions at position 50 are not
   progress. More pages on page five adds more of page five.
6. **Publish no number you cannot evidence.** A public claim needs a source: a file in the repo, a
   dated screenshot or an export. `N+` must be backed by more than N.

## Three rules that are now stale: do not reapply them

| Stale belief | Current position |
|---|---|
| `FAQPage` is a click-through lever | Google retired FAQ rich results in Search in May 2026. Emit `FAQPage` only as a mirror of visible Q&A; never count it as a win. `BreadcrumbList` still matters. |
| `llms.txt` is AI-visibility work | Google says no AI-specific files are needed, and no major AI search system documents reading a site's `llms.txt`. Keep it if it costs nothing; never count it as work done. |
| "Optimizing for AI" is its own discipline | Google's AI optimization guide says optimizing for generative AI search is still SEO. The floor is being indexed and eligible for a snippet. Chunking, AI-only rewrites and AI-targeted structured data are not recommended. |

## The seven layers

| Layer | Rules | Enforcement |
|---|---|---|
| 1 · Crawl and canonical | R1 canonical present · **R2 one URL form site-wide** · R9 crawl files · R10 no marketing page behind auth | Blocker |
| 2 · On-page and rich results | R5 title and description · R6 og:image · R7 JSON-LD · R8 rich-result eligibility | Blocker on `<title>`; the rest warn |
| 3 · Image SEO | R3 descriptive alt, real dimensions, explicit loading | Blocker on alt |
| 4 · Internal linking | R4 two or more in-body links to sibling articles (nav and footer never count) | Blocker |
| 5 · Content lifecycle | refill rate · the position-50 trap · dead URLs · pSEO quality floor | Monthly review |
| 6 · AI visibility (GEO) | non-branded citation rate only | Monthly |
| 7 · Cross-site hygiene | no two sites on the same queries · no unwinnable head terms | Quarterly |

**R2 is the most expensive defect there is.** The canonical tag, every internal `href` and the
server's redirects must agree on one host shape and one path shape. When they disagree, Google can
index one page as two and split its ranking. Fix it by normalising the link emitter, then
301-ing the losing form, **never by rewriting canonicals to match the links.** Keep the form that
ranks.

## Where to read next

Load only what the task needs.

| Task | Read |
|---|---|
| A rule ID from the checks (M, H, I, C, D, S, SM, L) | `references/checks.md` |
| Layers 1 to 7 in full; interpreting checker output | `references/rules.md` |
| A count looks too good; verifying before you trust a result | `references/verification-traps.md` |
| Titles, the answer-first page, freshness, authorship | `references/content-contract.md` |
| Any page family generated from a data source | `references/pseo.md` |
| AI visibility, citations, entity consistency | `references/geo.md` |
| Which AI crawlers exist and what blocking each one does | `references/ai-crawlers.md` |
| What Google actually says about X: the page to read, per check | `references/google-docs.md` |

**Read Google's page before citing it.** Never recall documentation from memory.

## What this standard does not cover

It is deep on canonicals, internal linking, duplication and generated page families, and silent on
local SEO (business profiles, NAP, the map pack), international SEO and hreflang, e-commerce and
product schema, Core Web Vitals, site moves, video and news, keyword research and analytics. Go to
Google Search Central for those.

## Running the checks

Use the `seo-check` skill: it crawls politely, runs the eight checks, and has an agent verify each
one. The scripts alone:

```bash
S=$(ls -d ~/.claude/skills/seo-check/scripts .claude/skills/seo-check/scripts 2>/dev/null | head -1)
node "$S/prep.mjs" example.com --sample 50     # crawl (2 s per request) + all eight checks
node "$S/run.mjs" example.com --show C11       # every offender of one rule
```

## Cadence

| When | What |
|---|---|
| Every deploy | the eight checks on a sample, JSON-LD parses, titles complete |
| Weekly | Search Console queries and pages: clicks, CTR, position |
| Monthly | Layer 5 review, freshness queue, non-branded AI citation rate |
| Quarterly | Layer 7: cannibalisation across sites and sections |

## Before any merge

- Merge the latest base **before** verifying. A green check on a stale base measures a tree nobody
  will deploy. On a site with a scheduled publisher, assume the base moved.
- Diff the branch against the base for **deleted published URLs**. A page that disappears without
  a 301 is the most expensive regression there is.
- Every in-body `href` resolves in one request. A link that redirects costs two hops; a fragment
  link is only valid on a page that contains that fragment.
