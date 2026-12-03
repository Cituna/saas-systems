// STRUCTURE: click depth from the home page, URL hygiene, section hubs (pseo.md X2), breadcrumbs in schema and on the
// page (X5), JSON-LD validity and fit to the page (R7, X7), the pSEO quality floor (X4) and mega-navs.
// Click depth is measured on the crawled pages only: with a sampled crawl, depth and reachability are upper bounds.
import { rule, idOf } from "../common.mjs";

export default function structure(site) {
  const all = site.pages, ix = all.filter((p) => p.indexable), N = ix.length;
  // BFS over every internal link (chrome included: nav links are real paths for a crawler)
  const home = all.find((p) => p.path === "/");
  const depth = new Map();
  if (home) {
    const q = [idOf(home.url)]; depth.set(q[0], 0);
    while (q.length) { const id = q.shift(), p = site.byId.get(id); if (!p) continue; for (const l of p.links) if (l.id && !depth.has(l.id) && site.byId.has(l.id)) { depth.set(l.id, depth.get(id) + 1); q.push(l.id); } }
  }
  const d = (p) => depth.get(idOf(p.url));
  // hubs: every first path segment with 3+ deep pages must itself be an indexable page (X2)
  const sections = new Map(); for (const p of all) if (p.depth > 1) sections.set(p.seg, (sections.get(p.seg) || 0) + 1);
  const hubMissing = [...sections].filter(([seg, n]) => n >= 3 && !site.known.has(idOf(`${site.origin}/${seg}`))).map(([seg, n]) => ({ url: `${site.origin}/${seg}/`, detail: `${n} pages under /${seg}/, and /${seg} is not in the sitemap or the crawl cache (verify live: 404?)` }));
  const hubBad = [...sections].filter(([seg, n]) => n >= 3).map(([seg]) => site.byId.get(idOf(`${site.origin}/${seg}`))).filter((p) => p && (!p.indexable || p.status >= 400));
  // pSEO: a family page needs a populated related block - 2+ links to pages of its own family outside chrome (X4)
  const famLinks = (p) => new Set(p.links.filter((l) => l.where !== "chrome" && l.id !== idOf(p.url) && site.byId.get(l.id)?.kind === "family").map((l) => l.id)).size;
  const fam = ix.filter((p) => p.kind === "family");
  const uniqueInternal = (p) => new Set(p.links.map((l) => l.id)).size;
  const deep = ix.filter((p) => p.depth >= 2);
  // schema must mirror visible Q&A: at least half the Question names in the JSON-LD must appear in the page text
  const faqNoVisible = (p) => p.ld.faqQs > 0 && p.ld.faqVisible * 2 < p.ld.faqQs;
  const sa = ix.filter((p) => p.ld.hasSearchAction), targets = [...new Set(sa.map((p) => p.ld.searchTarget || "(no target)"))];
  const crumbMismatch = (p) => p.ld.crumbs.length && p.crumbsVisible.length && p.ld.crumbs.slice(-1)[0] && !p.crumbsVisible.some((v) => v.toLowerCase() === p.ld.crumbs.slice(-1)[0].toLowerCase()) && p.crumbsVisible.length !== p.ld.crumbs.length;
  // the last crumb is the name Google shows for the page (breadcrumb.md): a phrase cut from a sentence ("the Austin Rental
  // Market Snapshot") reads as a fragment. A lowercase brand ("n8n", "llms.txt") is a name, so only a function word counts.
  const lastCrumb = (p) => p.ld.crumbs.slice(-1)[0] || p.crumbsVisible.slice(-1)[0] || "";
  const crumbOff = (p) => (p.ld.crumbs.length || p.crumbsVisible.length) >= 2 && /^(the|a|an|of|for|in|to|and|with|on|by|your|our|its|their|this|that)\s/.test(lastCrumb(p));
  // a hub that lists none of its section's pages: they are reached only from each other, or only through the sitemap
  const paged = /\/(page\/\d+|p\/\d+)\/?$|[?&]page=\d+/;
  const hubNoSpokes = [...sections].filter(([, n]) => n >= 3).map(([seg]) => {
    const hub = site.byId.get(idOf(`${site.origin}/${seg}`)); if (!hub || !hub.indexable) return null;
    const spokes = all.filter((p) => p.seg === seg && p.depth > 1 && !paged.test(p.url)); if (spokes.length < 3) return null;
    const linked = new Set(hub.links.map((l) => l.id)), hit = spokes.filter((p) => linked.has(idOf(p.url))).length;
    return hit ? null : { url: hub.url, detail: `links to 0 of ${spokes.length} crawled /${seg}/ pages${hub.links.some((l) => paged.test(l.to)) ? " (only to its pagination)" : ""}` };
  }).filter(Boolean);
  // entity and freshness signals engines read (content-contract D and U, geo.md G): who publishes, who wrote it, when
  const homeTypes = home?.ld.types || [], ORG = /Organization|Corporation|LocalBusiness|OnlineBusiness|OnlineStore|Store|NGO|College|School|AutoRepair|Brand/;
  const editorial = ix.filter((p) => ["article", "compare", "faq"].includes(p.kind));
  const ageDays = (p) => (Date.now() - Date.parse(p.ld.dateModified)) / 864e5;
  // a 200 page that reads as an error or an empty result: Google files it as a soft 404, and an engine has nothing to cite
  const SOFT404 = /\b(page not found|404|not found|no (results|listings|jobs|items|products|posts|articles|matches) (found|available|yet)|0 results|nothing (found|here)|coming soon|under construction)\b/i;
  const rules = [
    rule("S1", "warn", `page more than 3 clicks from the home page${site.sampled ? " (sampled crawl: an upper bound)" : ""}`, ix.filter((p) => d(p) > 3), N, (p) => `${d(p)} clicks`),
    rule("S2", site.sampled ? "info" : "warn", `page not reachable from the home page through crawled links${site.sampled ? " (sampled crawl: many are reachable through pages outside the sample)" : ""}`, home ? ix.filter((p) => d(p) === undefined) : [], N),
    rule("S3", "warn", "section with 3+ pages but no hub page at its own URL (X2)", hubMissing, sections.size),
    rule("S4", "blocker", "section hub exists but is noindex or broken (X2)", hubBad, sections.size, (p) => p.indexable ? `status ${p.status}` : p.robots),
    rule("S5", "info", "URL has uppercase, underscores, spaces or a query string", all.filter((p) => /[A-Z_ ]|%20|\?/.test(p.url.replace(site.origin, ""))), all.length, (p) => p.path),
    rule("S6", "info", "URL over 115 characters or 5+ folders deep", all.filter((p) => p.url.length > 115 || p.depth >= 5), all.length, (p) => `${p.url.length} chars, ${p.depth} deep`),
    rule("S7", "warn", "page 2+ folders deep with no BreadcrumbList schema (X5)", deep.filter((p) => !p.ld.types.includes("BreadcrumbList")), deep.length),
    rule("S8", "info", "BreadcrumbList schema but no visible breadcrumb trail found (X5 wants both, matching)", deep.filter((p) => p.ld.crumbs.length && !p.crumbsVisible.length), deep.length, (p) => p.ld.crumbs.join(" > ")),
    rule("S9", "warn", "breadcrumb schema and visible trail disagree (X5)", deep.filter(crumbMismatch), deep.length, (p) => `schema: ${p.ld.crumbs.join(" > ")} / visible: ${p.crumbsVisible.join(" > ")}`),
    rule("S10", "blocker", "a JSON-LD block does not parse (R7)", all.filter((p) => p.ld.bad), all.length, (p) => `${p.ld.bad} of ${p.ld.count} blocks`),
    rule("S11", "warn", "no JSON-LD at all (R7)", ix.filter((p) => !p.ld.count), N),
    rule("S12", "warn", "content page without Article/BlogPosting/QAPage schema", ix.filter((p) => ["article", "compare"].includes(p.kind) && !p.ld.types.some((t) => /Article|BlogPosting|QAPage/.test(t))), ix.filter((p) => ["article", "compare"].includes(p.kind)).length, (p) => p.ld.types.join(", ") || "none"),
    rule("S13", "warn", "FAQ schema whose questions are mostly not visible on the page (schema must mirror visible Q&A; FAQ rich results are gone)", ix.filter(faqNoVisible), N, (p) => `${p.ld.faqVisible} of ${p.ld.faqQs} questions visible`),
    rule("S14", "warn", `declares a SearchAction on ${sa.length} pages - verify each target works (X7)`, targets.map((t) => ({ url: sa.find((p) => (p.ld.searchTarget || "(no target)") === t).url, detail: `target: ${t}` })), targets.length),
    rule("S15", "warn", "pSEO family page under 300 words of main text (X4 floor)", fam.filter((p) => p.words < 300), fam.length, (p) => `${p.words} words`),
    rule("S16", "warn", "pSEO family page with under 2 links to other pages of its family outside nav/footer (X4 related block)", fam.filter((p) => famLinks(p) < 2), fam.length, (p) => `${famLinks(p)} family links`),
    rule("S17", "info", "page with 150+ unique internal links (mega-nav? X2: the nav links the hub, not the spokes)", ix.filter((p) => uniqueInternal(p) >= 150), N, (p) => `${uniqueInternal(p)} unique internal links`),
    rule("S18", "warn", "section hub that links to none of its section's pages (they are reached only from each other or the sitemap; X2: the hub links the spokes)", hubNoSpokes, sections.size),
    rule("S19", "warn", "last breadcrumb name is a phrase cut from a sentence (starts 'the', 'a', 'of' ...): it is the name shown for the page (breadcrumb.md, X5)", deep.filter(crumbOff), deep.length, (p) => `crumb "${lastCrumb(p)}" / title "${p.title.slice(0, 70)}"`),
    // AI crawlers (GPTBot, ClaudeBot, PerplexityBot, OAI-SearchBot) are not documented to run JavaScript, and Google renders later
    rule("S20", "warn", "page serves under 40 words of main text in its HTML: the content needs JavaScript, or the page is empty, and AI crawlers may read nothing (geo.md: un-gate what a crawler cannot reach; javascript-seo-basics.md)", ix.filter((p) => p.words < 40), N, (p) => `${p.words} words`),
    rule("S21", "warn", "home page has no WebSite schema (how a site names itself in results: appearance/site-names.md)", home && home.indexable && !homeTypes.includes("WebSite") ? [home] : [], 1, () => homeTypes.join(", ") || "no JSON-LD"),
    rule("S22", "warn", "home page has no Organization schema (who publishes the site: name, logo, sameAs; content-contract D, geo.md G)", home && home.indexable && !homeTypes.some((t) => ORG.test(t)) ? [home] : [], 1, () => homeTypes.join(", ") || "no JSON-LD"),
    rule("S23", "warn", "content page whose JSON-LD names no author (content-contract U: a named person with a stable @id)", editorial.filter((p) => p.ld.count && !p.ld.author), editorial.length),
    rule("S24", "warn", "content page whose JSON-LD has no datePublished or dateModified (content-contract D; publication-dates.md)", editorial.filter((p) => !p.ld.datePublished && !p.ld.dateModified), editorial.length),
    rule("S25", "info", "content page with no date a reader can see (no <time>, no 'Updated ...' line near the top; content-contract D)", editorial.filter((p) => !p.dateVisible), editorial.length),
    rule("S26", "info", "content page whose dateModified is over a year old (freshness review queue, content-contract F: verify the facts before re-dating)", editorial.filter((p) => p.ld.dateModified && ageDays(p) > 365), editorial.length, (p) => String(p.ld.dateModified).slice(0, 10)),
    rule("S27", "warn", "indexable 200 page that reads as an error or an empty result (a soft 404: noindex it while empty, or fill it)", ix.filter((p) => p.status < 300 && (SOFT404.test(p.title) || SOFT404.test(p.h1s[0] || "")) && p.words < 300), N, (p) => `"${(SOFT404.test(p.title) ? p.title : p.h1s[0]).slice(0, 80)}", ${p.words} words`),
  ];
  const hist = {}; for (const p of ix) { const k = d(p) ?? "unreached"; hist[k] = (hist[k] || 0) + 1; }
  const kinds = {}; for (const p of ix) kinds[p.kind] = (kinds[p.kind] || 0) + 1;
  return { check: "structure", scope: `${N} indexable of ${all.length} pages${site.sampled ? " (SAMPLED crawl)" : ""}`, notes: [`click depth histogram: ${JSON.stringify(hist)}`, `page kinds: ${JSON.stringify(kinds)}`, home ? "" : "home page not in scope: depth not measured"].filter(Boolean), rules, extra: { depth: Object.fromEntries(ix.map((p) => [p.path, d(p) ?? null])) } };
}
