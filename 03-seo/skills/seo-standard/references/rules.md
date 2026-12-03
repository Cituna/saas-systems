# Layers 1 to 7 in full

Each rule says what to check, how severe it is, and why. Rule IDs (R1 to R10) are what the check
modules and agents cite. Individual check IDs (M, H, I, C, D, S, SM, L) are in `checks.md`.

---

## Layer 1: crawl and canonical

### R1 · Every indexable page carries a canonical (**blocker**)
Verification stubs, previews and `noindex` pages are excluded **by the checker, not by hand**, so
the count stays honest.

### R2 · One URL form, site-wide (**blocker, the most expensive defect there is**)

Pick one host shape (`www` or not) and one path shape (trailing slash or not), then make three
things agree: the canonical tag, every internal `href`, and the server's redirects. When they
disagree, Google can index one page as two and split its ranking between the copies.

A common pattern: every canonical ends in `/`, every internal link omits it, and the server serves
both with a 200. Each link then points at a URL the canonical disowns.

Fix by normalising the link emitter, then permanently redirecting the losing form. **Never
resolve it by rewriting canonicals to match the links.** Keep the form that ranks (Search Console
shows which). On Next.js, pin `trailingSlash` explicitly so framework, canonical and redirect
cannot drift. An `http://` twin that Google still indexes is invisible to any file-level check:
Search Console only.

### R9 · Crawl files (**blockers:** `robots.txt`, `sitemap.xml`)
Route-generated files (`app/sitemap.ts`, `app/robots.ts` and the like) count as present.

- The sitemap must contain the URLs that actually **earn**. Audit the overlap; never assume.
- A size cap must never silently drop pages that earn.
- An expiring URL set (jobs, listings, events) needs staggered expiry, not one cliff date.
- `llms.txt` is optional and earns nothing in search (see SKILL.md's stale-rules table).

### R10 · No marketing page behind auth (**warning**)
Crawlers and AI engines cannot read a page behind a login. A product's most distinctive page is
often the one gated by mistake.

---

## Layer 2: on-page and rich results

### R5 · Title and description (**blocker:** `<title>`; **warnings:** missing description, title over 62 characters)
The title carries the primary query; the description is ad copy for the result, not a summary.
Length checks are not quality: see `content-contract.md` §A for the semantic gate (no title that
ends in a connector, truncation at word boundaries, incomplete output fails instead of shipping).

### R6 · og:image on every page (**warning, but the highest-leverage one**)
A page with no og:image shares as a bare link in chat apps and social feeds. One image per page,
absolute URL, loads with a 200. The same generic card on every article is the next problem (M25).

### R7 · JSON-LD on every page (**warning**)
Match the type to the page: `Article` or `BlogPosting`, `Product`, `LocalBusiness`,
`SoftwareApplication`, `BreadcrumbList` on every deep page, `FAQPage` **only** where real Q&A is
visible on the page. Every block parses. Schema presence without valid JSON is a failure. Never
promise a feature in schema that the page does not have (a `SearchAction` pointing at a search
endpoint that does not exist).

### R8 · Rich-result eligibility (**warning**)
**The FAQ half of this rule is dead:** Google retired FAQ rich results. `BreadcrumbList` still
matters, and so does presentation in general: a page that ranks on page one and loses the click
needs a better title and description, not more pages.

---

## Layer 3: image SEO

### R3 · Descriptive alt, real dimensions, explicit loading
**Blocker:** descriptive `alt`. **Warnings:** `width` and `height`, `loading`.

Alt text describes the image in the page's own vocabulary:
`alt="Golden retriever being groomed in a mobile van"`, not `alt="image"` and not a keyword list.
`alt=""` is for genuinely decorative images and becomes a blocker when it is the site-wide default.
An image with no dimensions shifts the layout as it loads. On Next.js prefer `next/image`:
dimensions, lazy loading and modern formats come with it. Never lazy-load the hero.

---

## Layer 4: internal linking

### R4 · Articles link to articles (**blocker**)
At least two in-body links to sibling articles. **Nav, header and footer links do not count**:
template chrome points every page at the same destinations and says nothing about which articles
belong together. Card grids and "related" boxes are real links but not contextual ones.

A `related` field that ships empty is the classic failure: the rule was written down, nothing
checked it, and nobody noticed. **A written rule with no check is not a rule**, which is why R4 is
a blocker.

Ship two to four contextual links per article, in the body where the sentence earns them, pointing
at siblings in the same topic, plus the money page at the moment the reader is ready. Anchor text
names the destination's actual subject. Never append a link list to pass the count.

R4 enforces outbound links. Inbound links (L3, L11) are the same rule seen from the target's side.

---

## Layer 5: content lifecycle

No linter sees these. Review monthly.

- **Content on a clock needs a refill rate, not a launch.** When pages expire (jobs, events,
  listings), track how fast they are replaced. The publish count looks healthy right up until the
  traffic is gone.
- **Impressions at position 50 are not progress.** Page five collects impressions and no clicks.
  Fix Layers 1 to 4 on what exists before adding inventory.
- **Thin and dead URLs spend crawl budget on nothing.** On a young site with few links, crawl
  budget is scarce.
- **Programmatic pages need a quality floor:** see `pseo.md`.

---

## Layer 6: AI visibility (GEO)

SEO fundamentals applied to answer surfaces, not a parallel discipline. Detail in `geo.md`. The
rule that governs how to read any AI-visibility scan: **branded prompts are not evidence.** An
engine repeating a brand name you put in the question is not visibility. Measure the non-branded
citation rate.

---

## Layer 7: cross-site hygiene

Review quarterly, if you run more than one site or more than one section on the same topic.

- **Never run two sites against the same queries.** Two copies of one directory rank against each
  other and both lose. Pick one, 301 the other into it.
- **Do not fight for head terms you cannot win.** Incumbents with thousands of referring domains own
  the head terms in most categories. Put the effort into long-tail intent and AI citation, where
  nobody strong is entrenched.
