# Content contract: what a page must be before it ships

The sections the checks and agents cite: the title gate (§A), the answer-first page (§D),
freshness (§F) and authorship (§U).

---

## A · Separate mechanical compliance from semantic quality

A page can pass every length check and still show a broken title such as "Pricing for" or
"Guide to the". **Check both.**

- the title exists, is unique, and fits the length you chose for search results
- the description exists, is unique where practical, and fits its length
- the title does not end in a connector: `a`, `an`, `the`, `and`, `or`, `for`, `with`, `to`,
  `in`, `of`, `from`, `vs`
- truncation happens at a word boundary, and **incomplete output fails instead of shipping**
- generated titles are checked after generation and before rendering
- social titles and descriptions change when the SEO title changes

A green character-count test is not good search copy. Review the titles that get the most
impressions against the exact queries that produced them.

---

## D · The answer-first page

Answering questions well is a content and entity discipline, **not "add FAQ schema"**. For every
important guide:

- answer the primary question directly near the top
- use descriptive H2 and H3 headings for the real sub-questions, not a question on every section
- add a short comparison table or checklist where it improves the answer
- cite the primary source (the regulator, the standard, the vendor's own page) for facts a reader
  will act on
- show a real published date and a reviewed or modified date
- emit `Article` or `BlogPosting`, `BreadcrumbList`, `Organization` and `WebSite`
- emit `FAQPage` **only for questions and answers that are visible**, and remember it no longer
  buys a rich result (`verification-traps.md` §Q1)
- parse every JSON-LD block in CI: schema that does not parse is a failure
- link supporting pages to one primary guide for each overlapping intent

For legal, financial, medical or employment topics, say that rules change and point the reader to
the authoritative source before they act.

---

## F · Freshness and year-stamped content

Any title or description with a past year goes into a review queue. **Never replace the year
mechanically.** Check the facts first, update the sources, then change the visible title, the
metadata and `dateModified` together.

Report old-year pages; do not fail the build on them. Clear the queue in order of Search Console
impressions. Evergreen pages avoid years in titles unless the year changes the answer.

---

## U · Say who wrote it

Google's helpful-content guidance asks whether it is self-evident to visitors who wrote the
content. Every article names its author.

- **Author:** a real person, `Person` in the JSON-LD with a stable `@id`, a visible byline, and a
  page that describes them. An `@id` or `url` that points at a page that does not exist is a
  dangling reference: build the page or drop the field.
- **An identity engines can resolve:** `Person.name` is the full name a reader can find elsewhere,
  with `image`, a one-line `description` of the role, and `sameAs` links only to profiles the person
  controls. The author page has a photo, a short bio and the articles they wrote.
- **Sources:** name them by organisation and link only to pages that exist. **An invented link is
  a 404 under the author's name.**
