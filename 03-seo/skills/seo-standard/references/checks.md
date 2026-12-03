# Individual checks: every rule ID

From the check modules in the seo-check skill's `scripts/checks/` (run `node prep.mjs <host>`, or `node run.mjs <host>` on an existing crawl). Each rule is a
**candidate** finder: a blocker is verified on the rendered page before it becomes work (seo-standard
override rule 3). Levels: **blocker** breaks indexing or splits ranking; **warn** costs clicks or crawl;
**info** is hygiene and is hidden from the summary when it does not fire.

`node run.mjs <host> --show <ID>` prints every offender of one rule from the last run.

R1 to R10 are in `rules.md`, X1 to X7 in `pseo.md`. A name ending in `.md` that is not in this folder
(`breadcrumb.md`, `lazy-loading.md`, ...) is a Google page: its URL is in `google-docs.md`.

## meta

| ID | Level | Rule |
|---|---|---|
| M1 | blocker | no `<title>` |
| M2 | warn | more than one `<title>` in `<head>` |
| M3 | blocker | title cut short: ends in a connector or an ellipsis (verify: truncated, or a whole phrase like 'good for'?) |
| M4 | warn | title over 62 characters (R5) |
| M5 | warn | duplicate `<title>` (shared with another page) |
| M6 | warn | title contains a past year (content-contract: review queue) |
| M7 | warn | no meta description |
| M8 | warn | more than one meta description |
| M9 | info | meta description over 160 characters (likely cut in results) |
| M10 | info | meta description under 50 characters |
| M11 | warn | duplicate meta description |
| M12 | warn | no og:image (R6 - the highest-leverage warning) |
| M25 | warn | most articles share one og:image: 10+ editorial pages and at least half of them (a generic card in every share and Discover preview) |
| M13 | info | og:image is a relative URL (scrapers need absolute) |
| M14 | info | no og:title or og:description |
| M15 | info | og:url differs from the canonical |
| M16 | info | no twitter:card |
| M17 | warn | no viewport meta (mobile-first indexing) |
| M18 | info | no <html lang> |
| M19 | warn | indexable page blocks snippets (nosnippet / max-snippet:0) - also removes it from AI features |
| M21 | warn | meta description ends in an ellipsis (a generator cut it mid-sentence: write it to fit instead) |
| M22 | warn | doubled word in the title or description (a template joining two strings) |
| M23 | info | brand name twice in the title |
| M24 | warn (only with --live) | og:image URL does not load (HEAD on a spread of pages, a few per section, capped at 40) |
| M20 | info | noindex page in this run's scope (sitemap lists it? see the sitemap check) |
| M26 | info | article without `max-image-preview:large` in its robots meta (Discover and large image previews need it: google-discover.md) |

## headings

| ID | Level | Rule |
|---|---|---|
| H1 | warn | no `<h1>` |
| H2 | info | more than one `<h1>` (often a logo or card title in `<h1>`) |
| H3 | warn | empty heading tag |
| H4 | warn | same `<h1>` on more than one page (intent collision? see duplication) |
| H5 | warn | `<h1>` and `<title>` share no topic word |
| H6 | warn | content page over 500 words with no `<h2>` |
| H7 | warn | every `<h2>` of the page's own sections is a question (4+ sections) - question headings are for real sub-intents. Stock headings are left out: FAQ, Related reading, Sources, a newsletter, and any `<h2>` on a fifth of the site's pages (5+) |
| H8 | info | heading level skipped in the outline |
| H9 | info | the same `<h2>` twice on one page (FAQ headings are H11's) |
| H10 | info | heading over 110 characters (a sentence styled as a heading?) |
| H11 | warn | more than one FAQ section on the page (an enrichment step appended another: merge them into one) |
| H12 | info | a heading comes before the `<h1>` in source order (a newsletter or sidebar title is read first) |
| H13 | warn | every `<h2>` on a 150+ word page is a stock heading the template carries everywhere (a newsletter or CTA): no heading names the page's own sections |

## images

Images in the main content only (nav, header, footer and 1x1 pixels left out; the first 60 per page). Logos, icons,
avatars and flags (by file name) count as decorative.

| ID | Level | Rule |
|---|---|---|
| I1 | blocker | content image with no `alt` attribute (R3) |
| I2 | warn | alt text that describes nothing: a file name, a size, a placeholder word, or the file name spelled out (R3) |
| I3 | blocker when `alt=""` is on half or more of 10+ distinct pictures, else info | `alt=""` as the site-wide default (R3: right only for a decorative image) |
| I4 | warn | content image with no width and height (and no style or aspect-ratio that sizes it): layout shift, CLS |
| I5 | warn | the hero picture (the first above the first `<h2>`) is lazy-loaded: it delays the largest paint (lazy-loading.md) |
| I6 | info | page with 3+ content images and none below the first lazy-loaded |
| I7 | info | every image on the page carries the same alt (the page title copied onto each picture?) |
| I8 | warn (only with --live) | content image URL does not load (HEAD on a spread of pages, capped at 40) |

## canonical

| ID | Level | Rule |
|---|---|---|
| C1 | blocker | indexable page has no canonical (R1) |
| C2 | blocker | more than one canonical tag (Google may ignore all of them) |
| C3 | blocker | canonical points at a different host (staging, old domain?) |
| C4 | blocker | canonical uses http:// |
| C5 | blocker | canonical points at another URL (verify: deliberate consolidation, or a template bug?) |
| C6 | blocker | noindex AND a canonical pointing elsewhere (the pair Google warns against; fix is a 301, not noindex) |
| C7 | blocker | canonical target is broken, redirects, or is noindex (checked where the target is in the crawl cache) |
| C8 | blocker | canonical chain: the target's own canonical points somewhere else |
| C9 | blocker | sitemap URL redirects to a different form (R2) |
| C10 | blocker | canonical not in the site's dominant URL form (R2) |
| C11 | blocker | pages whose internal links use the other URL form (R2): N of M internal links |
| C12 | info | canonical is a relative URL (valid, but absolute is Google's recommendation) |

## duplication

| ID | Level | Rule |
|---|---|---|
| D1 | warn | groups of pages sharing one `<title>` |
| D2 | warn | groups of pages sharing one meta description |
| D3 | warn | groups of pages sharing one `<h1>` |
| D4 | blocker | exact-duplicate main content (boilerplate removed) - one page at two URLs? 301 into the owner |
| D5 | blocker | near-duplicate main content: clusters at >= 85% shingle overlap |
| D6 | warn | template family whose pages are alike (median 5-word-shingle overlap >= 0.50; a name-swap city or country family lands here): read two side by side |
| D7 | warn | title-level intent collisions: two URLs, near-identical title topic words at Jaccard >= 0.8 (pick one owner, pseo.md X3). The whole title counts, less a trailing brand segment; two-letter words like "AC" count. Exact at any site size (prefix filtering, no pairwise cap) |
| D8 | warn when one slip repeats on several pages, else info | template grammar: "a" before a vowel sound, "an" before a consonant, "1" with a plural noun, or a department where a job title belongs ("Find a American coffee roaster", "1 studios", "How to earn more as a Sales"). Acronyms, u- and h- words, file names and "Gen 1"-style labels are skipped |
| D9 | warn | listings in one folder, within 100 m of each other, whose own phone is the same (the JSON-LD telephone, else the first tel: link outside chrome): one business listed twice. Sister brands sharing a phone and a site stay separate. A number on 6+ listings is a chain's and is skipped |

## structure

| ID | Level | Rule |
|---|---|---|
| S1 | warn | page more than 3 clicks from the home page |
| S2 | warn | page not reachable from the home page through crawled links |
| S3 | warn | section with 3+ pages but no hub page at its own URL (X2) |
| S4 | blocker | section hub exists but is noindex or broken (X2) |
| S5 | info | URL has uppercase, underscores, spaces or a query string |
| S6 | info | URL over 115 characters or 5+ folders deep |
| S7 | warn | page 2+ folders deep with no BreadcrumbList schema (X5) |
| S8 | info | BreadcrumbList schema but no visible breadcrumb trail found (X5 wants both, matching) |
| S9 | warn | breadcrumb schema and visible trail disagree (X5) |
| S10 | blocker | a JSON-LD block does not parse (R7) |
| S11 | warn | no JSON-LD at all (R7) |
| S12 | warn | content page without Article/BlogPosting/QAPage schema |
| S13 | warn | FAQ schema whose questions are mostly not visible on the page (schema must mirror visible Q&A; FAQ rich results are gone) |
| S14 | warn | declares a SearchAction on N pages - verify each target works (X7) |
| S15 | warn | pSEO family page under 300 words of main text (X4 floor) |
| S16 | warn | pSEO family page with under 2 links to other pages of its family outside nav/footer (X4 related block) |
| S17 | info | page with 150+ unique internal links (mega-nav? X2: the nav links the hub, not the spokes) |
| S18 | warn | section hub that links to none of its section's crawled pages, or only to its own pagination (X2: the hub links the spokes) |
| S19 | warn | last breadcrumb name is a phrase cut from a sentence ("the Austin Rental Market Snapshot"): it is the name shown for the page (breadcrumb.md, X5) |
| S20 | warn | page serves under 40 words of main text in its HTML: the content needs JavaScript, or the page is empty, and AI crawlers may read nothing (geo.md, javascript-seo-basics.md) |
| S21 | warn | home page has no WebSite schema (site-names.md) |
| S22 | warn | home page has no Organization schema (name, logo, sameAs: content-contract D, geo.md) |
| S23 | warn | content page whose JSON-LD names no author (content-contract U) |
| S24 | warn | content page whose JSON-LD has no datePublished or dateModified (content-contract D, publication-dates.md) |
| S25 | info | content page with no date a reader can see (no `<time>`, no "Updated ..." line near the top) |
| S26 | info | content page whose dateModified is over a year old (freshness review queue, content-contract F: verify the facts before re-dating) |
| S27 | warn | indexable 200 page that reads as an error or an empty result, under 300 words (a soft 404: noindex it while empty, or fill it) |

## sitemap

When the site has no sitemap, the crawl follows links from the home page and SM9 to SM12 and SM18 have nothing to read.

| ID | Level | Rule |
|---|---|---|
| SM1 | blocker | no parseable sitemap (R9) |
| SM2 | blocker | robots.txt missing or not 200 (R9) |
| SM3 | warn | robots.txt does not declare the sitemap |
| SM4 | blocker | sitemap file over 50,000 URLs or 50 MB |
| SM5 | warn | a sitemap file or index is served through a redirect |
| SM6 | blocker | sitemap URL blocked by robots.txt for Googlebot |
| SM7 | warn | search crawler blocked from the whole site by robots.txt (it cannot read, cite or rank anything) |
| SM8 | info | training crawler blocked (the owner's choice; blocking it does not affect search) |
| SM9 | blocker | sitemap URL returned an error, or was not HTML, in the crawl |
| SM10 | blocker | sitemap URL redirects (list the final URL instead; R2) |
| SM11 | blocker | sitemap lists a noindex page |
| SM12 | warn | sitemap lists a page whose canonical points elsewhere |
| SM13 | blocker | sitemap URL not in the site's URL form (R2) |
| SM14 | warn | the same page listed more than once (or in two URL forms) |
| SM15 | warn | sitemap URL without `<lastmod>` |
| SM16 | warn | `<lastmod>` in the future |
| SM17 | warn | one `<lastmod>` day on most of the sitemap: a corpus-wide date Google learns to ignore |
| SM18 | info | `<lastmod>` older than the page's own JSON-LD dateModified |
| SM19 | warn | internal URLs linked from crawled pages but missing from the sitemap (a missing page, or a link to a dead/redirecting URL: verify) |
| SM20 | warn | one `<lastmod>` day on 80%+ of one sitemap file or one section (20+ URLs): a deploy date stamped on a family, which the corpus-wide SM17 misses when articles keep their own dates |

## links

| ID | Level | Rule |
|---|---|---|
| L1 | blocker | editorial page with under 2 sibling links inside its prose (R4) |
| L2 | blocker | editorial page with NO sibling link anywhere outside nav/footer (orphan outbound) |
| L3 | warn | indexable page no other page links to from its body (only nav/footer, or nothing). A `<header>` inside `<main>` or `<article>` is body, not chrome |
| L11 | warn | editorial page no other article links to from inside its text (reached only through cards, hubs or nav) |
| L4 | blocker | links to a URL that returned an error in the crawl |
| L5 | warn | body links that point at a redirecting or non-canonical form (a redirect hop, §W1; C11 is the site-wide cause) |
| L6 | blocker | fragment link to an id the target page does not have (§W2 dead click) |
| L7 | info | generic anchor text in the body (the anchor should name the destination's subject) |
| L8 | info | internal links marked nofollow |
| L9 | info (blocker with --live) | linked internal URLs in neither the crawl cache nor the sitemap; with `--live`, the ones that return 4xx/5xx |
| L10 | warn (only with --live) | linked internal URLs that redirect live |
| L12 | warn | anchor text is the target's URL slug in title case, not its title ("How Ai Is Changing The Coffee Trade ..."): a generator turned the slug into words (links-crawlable.md: descriptive anchors) |

## Research helpers

| Script | What it does |
|---|---|
| `compare.mjs OURS RIVAL...` | Side-by-side profile of our page and rival pages for one intent (dated, server HTML), plus the topic gap: rival sections we do not cover, and ours they do not. |
| `linkcheck.mjs --ours HOST --brand NAME --rivals A,B URL...` | For each prospect page: links us, mentions us unlinked, links which rivals, nofollow share, contact route. Classes UNLINKED MENTION, LINK GAP, NO RIVALS, LINKED, RIVAL SITE. |
