# §X · Programmatic SEO (pSEO)

The standard for any page family generated from a data source: city pages, comparison pages,
"best X in Y" lists, listing pages, glossary pages.

Google's scaled-content-abuse policy names the failure directly: generating many pages without
adding value for users (`essentials/spam-policies` in `google-docs.md`).

**Volume is not the violation. Volume without per-page value is.**

To have the checks treat a folder as a generated family (S15, S16, D6), list it in
`seo.config.json` at the site's root: `{"host": "example.com", "families": ["locations", "compare"]}`.

---

## X1 · A template may only generate a page the data can differentiate

Before a family ships, **name the field that makes each page different and worth its own URL.** If
two pages differ only in a noun substitution, they are one page with a filter, not two pages.

## X2 · Every family has a real hub at its own directory URL

`/locations/`, `/compare/`, `/glossary/` must be **indexable pages**, not bare directories that
404 at the URL a reader would truncate to. The hub carries the taxonomy; the spokes link back to
it; **the nav links the hub, not every spoke.**

## X3 · One owner URL per intent, decided before generation

Two families can generate the same intent from different data ("best plumbers in Austin" from a
listings family and from a rankings family). Pick the owner at generation time; the loser narrows
or is not generated.

## X4 · A quality floor enforced at build, not in review

Real differentiated content above the fold, a populated related block, correct schema for the page
type, and a word floor. **A template that can emit a thin page will emit thousands of them.**

## X5 · Breadcrumbs are mandatory on generated pages

A reader arriving from search on a leaf page has no other route upward. `BreadcrumbList` plus a
visible trail, matching each other exactly.

## X6 · Generated families are measured as families

Coverage, zero-click rate and average position **per family**, not per site. A family stuck deep
in the results with no clicks does not get more members; it gets consolidated or retired. Fix
Layer 1 before adding inventory.

## X7 · Never promise a feature in schema that the page does not have

A home page that declares a `SearchAction` against a search endpoint that does not exist is
the textbook case. **Structured data must match visible reality.**

---

## Checklist before a family ships

- [ ] The differentiating field is named, and two sample pages differ by more than a noun
- [ ] The hub URL exists, is indexable, and carries the taxonomy
- [ ] Owner URL per intent decided, collisions with other families rejected
- [ ] Word floor and above-the-fold differentiation enforced **at build**
- [ ] `BreadcrumbList` emitted and the visible trail matches it
- [ ] Related block populated from real inventory, not a template constant
- [ ] Schema claims nothing the page does not have
- [ ] Family-level measurement wired: coverage, zero-click rate, average position
