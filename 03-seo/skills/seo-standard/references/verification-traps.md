# Verification traps: how measurement lies to you

Read this before trusting any green result.

---

## R · Never let a checker's silence stand in for a fix

The classic case: a site has dozens of pages whose canonical points at another page. Someone adds
`<meta name="robots" content="noindex,follow">` to all of them. The checker skips noindexed pages,
so the blocker count drops to zero. **The measurement was blinded; the duplicates were not
resolved.**

It costs two real things:

- **Conflicting signals.** `noindex` beside a `rel=canonical` pointing elsewhere is a pair Google
  warns against. The page you were consolidating into can lose too.
- **Live traffic.** Some of those pages were earning impressions and clicks. Suppressing them hands
  that to nobody.

**Rules.**
1. A blocker count that falls because pages left the checker's scope is not an improvement. Record
   the scope beside every count: "0 blockers across N indexable pages" is a measurement; "0
   blockers" is not.
2. `noindex` is never the fix for a duplicate canonical. The fix is a 301 into the owner URL. When a
   301 is too big to take at once, leave the duplicate indexed, keep the canonical, and write the
   redirect map down as a proposal.
3. Any script that changes rendered HTML to satisfy a check is guilty until proven innocent, and
   never runs in the build.

---

## S · Verify against the base you will actually merge into

A branch cut from an old base can revert live work when it merges, for example articles a
scheduled publisher shipped after the branch was made.

**Rules.**
1. Fetch and merge the latest base into the working branch before verifying anything.
2. Before merging, diff the branch against the base for deleted published URLs.
3. On a site with a scheduled publisher, assume the base moved.

---

## T · A checker is evidence, not a verdict

A share of reported blockers are always artifacts:

- a checker pointed at a repo root scans old worktrees, build output or an admin app as if they
  were the site;
- it fires on admin pages that are `noindex` by design;
- it misreads a page whose metadata lives in a parent layout it does not follow.

It also passes things it cannot see: an `http://` copy of the site that Google still indexes, or a
staging host in the index.

**Rules.**
1. Check the site that deploys (the live pages, or the build output), never a folder that contains
   other things.
2. Verify every blocker on the rendered page before it becomes work, and report a false positive as
   a false positive rather than silently "fixing" it.
3. No file-level check can see a live-index defect. `http://` twins, indexed staging hosts and
   change-of-address state are found in Search Console only.

---

## W · Follow the redirect before you ship the link

**W1.** A body link written as `/tool/<slug>/` where the server redirects `/tool/:slug` somewhere
else, and also strips the trailing slash first, costs every reader and crawler two hops. An internal
link points at the final URL, not at something that redirects to it. Assert it in the build: every
in-body `href` resolves in one request.

**W2.** A call to action that links to the fragment `#quote` works only on the page that has
`id="quote"`. On every other page it is a dead click. A fragment link is only valid on a page that
contains that fragment; a shared component uses an absolute path.

---

## Q · Rules that were wrong until Google's own docs were read

Read the page in `google-docs.md` rather than recalling documentation from memory.

**Q1 · `FAQPage` is not a click-through lever.** Google restricted FAQ rich results to a few kinds
of sites in 2023 and retired them in Search in May 2026. Keep `FAQPage` only as a mirror of visible
Q&A.

**Q2 · `llms.txt` earns nothing in search.** Google's AI optimization guide says you do not need
new machine-readable or AI text files to appear in Google Search. No major AI search system
documents reading a site's `llms.txt`. It is optional, never a citation lever, and never counted as
AI-visibility work done.

**Q3 · "Optimizing for AI" is not a separate discipline.** The same guide says optimizing for
generative AI search is optimizing for search, so still SEO. The floor is being indexed and
eligible for a snippet: a `nosnippet` or `max-snippet:0` directive removes a page from AI Overviews
as well. Content chunking, AI-only rewrites and AI-targeted structured data are not recommended.

---

## V · Publish no number you cannot evidence

A home page that shows a star rating, a customer count and testimonials badged "Verified", with no
review system behind any of them, is a liability the day someone asks.

**Rules.**
1. A public number needs a source: a file in the repo, a dated screenshot or an export. No source,
   no number.
2. Never claim a process you do not run. "Verified" claims a verification step.
3. Prefer facts the build can prove: page counts, product counts, whether it is free to read. Those
   cannot drift out of true.
4. `N+` must be backed by more than N. "50+" against exactly 50 costs the same trust as a big lie.
