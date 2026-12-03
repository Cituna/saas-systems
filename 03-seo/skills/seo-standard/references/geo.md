# GEO: AI visibility

**Framing.** Google's AI optimization guide says optimizing for generative AI search is optimizing
for search, so still SEO. The floor is being indexed and eligible for a snippet. Read this layer as
**SEO fundamentals applied to answer engines**, not a separate programme. Google's page is listed in
`google-docs.md` (ai-optimization-guide).

---

## The one rule for reading a scan: branded prompts are not evidence

If an engine names your brand only when the question already contains it ("Is Example a good tool
for X?"), that is not visibility. It is the engine repeating what you handed it.

**Measure branded and non-branded prompts separately, and judge visibility by the non-branded
citation rate.** Brand-versus-rival prompts measure ownership, not discovery.

---

## The levers, in order

1. **Get into the lists.** "Best X tools" pages win the category searches and are among the pages
   engines read when they recommend tools. Find out which ones the engines cite for your category.
2. **Publish honest comparisons.** Rivals that publish detailed comparisons get cited for them.
3. **Earn mentions where the engines already look.** The citation sources for your prompts show
   which sites each engine reads (forums, review sites, video, directories).
4. **Keep pages fresh.** A dated page with old facts loses to a current one.
5. **Un-gate anything a crawler cannot reach** (Layer 1, R10), and serve the content in the HTML
   (S20): see `ai-crawlers.md`.

---

## H · Measurement

Build the prompt set from:

- the queries your pages already get impressions for in Search Console
- the real decisions your buyers make
- problem, comparison, verification and "best option" questions
- persona or location variants only when the answer genuinely differs

For citation sources, count a gap **only when the cited page was opened and the brand was confirmed
absent**. A page that could not be read is not a gap.

Work the sources engines already cite through original data, useful community answers, video,
expert commentary and honest editorial outreach. **Never manufacture mentions** on Wikipedia,
forums or anywhere else.

---

## G · Discovery files and entity consistency

`llms.txt` (a curated summary with the important hubs) and `llms-full.txt` (every canonical page
with a one-line description) are optional. If you keep them, generate them from the same source as
the sitemap. **They earn nothing in search** (`verification-traps.md` §Q2) and never replace
crawlable HTML, schema, internal links and the XML sitemap.

**Entity consistency.** Use stable `@id` values for `Organization` and `WebSite` on every page, and
one `SoftwareApplication` (or `Product`) `@id` that every product mention points at. Connect articles
through `publisher`, `author`, `isPartOf` and `mainEntityOfPage`. Add `sameAs` only for profiles
you control; **never invent entity links.**

---

## Measuring it

The free checks cover what crawlers can read (S20, SM7, SM8). They cannot tell you whether an engine
names you. That needs prompts run against the engines on a schedule: by hand, or with a tracker
(the `seo-check` skill's last section names one).
