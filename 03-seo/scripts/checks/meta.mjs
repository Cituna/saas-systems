// META TAGS: <title>, meta description, robots directives, Open Graph, Twitter, viewport, lang. Rules R5 and R6.
// Length limits are Google's truncation points in characters, which are approximations of pixel width: a length
// finding is a candidate for a rewrite, never proof the snippet is cut (content-contract §A is the semantic gate).
import { rule, idOf, brandWords, politeGet } from "../common.mjs";
import { EDITORIAL } from "../lib.mjs";

const CONNECTOR = /\b(a|an|the|and|or|for|with|to|in|of|from|vs)\s*$/i;
const YEAR_NOW = new Date().getFullYear();

export default async function meta(site, opts = {}) {
  const ix = site.pages.filter((p) => p.indexable), N = ix.length;
  const count = (k) => { const c = new Map(); ix.forEach((p) => p[k] && c.set(p[k], (c.get(p[k]) || 0) + 1)); return c; };
  const titles = count("title"), descs = count("desc");
  const core = (t) => t.split(/\s[|–\u2014-]\s/)[0];
  const cut = /(…|\.\.\.)\s*$/; // a generator sliced the text and appended an ellipsis
  const brand = brandWords(site.host)[0];
  // M25: one picture on most articles. Every link preview and Discover card for the site then looks the same; Google
  // asks for a large image specific to the page (appearance/google-discover.md). Only a real share fires: 10+ articles
  // and at least half of them, so a few pages that reuse a hero, or a site with a handful of posts, stay quiet.
  const arts = ix.filter((p) => EDITORIAL.includes(p.kind) && p.ogImage), artImgs = new Map();
  for (const p of arts) artImgs.set(p.ogImage, (artImgs.get(p.ogImage) || 0) + 1);
  const [topImg, topN] = [...artImgs].sort((a, b) => b[1] - a[1])[0] || [null, 0];
  const shared = topN >= 10 && topN >= arts.length / 2 ? arts.filter((p) => p.ogImage === topImg) : [];
  const doubled = (t) => (t.match(/\b([\p{L}]{3,})\s+\1\b/iu) || [])[0];
  const rules = [
    rule("M1", "blocker", "no <title>", ix.filter((p) => !p.title), N),
    rule("M2", "warn", "more than one <title> in <head>", ix.filter((p) => p.titleCount > 1), N, (p) => `${p.titleCount} titles`),
    rule("M3", "blocker", "title cut short: ends in a connector or an ellipsis (verify: truncated, or a whole phrase like 'good for'?)", ix.filter((p) => p.title && (CONNECTOR.test(core(p.title)) || cut.test(core(p.title)))), N, (p) => p.title),
    rule("M4", "warn", "title over 62 characters (R5)", ix.filter((p) => p.title.length > 62), N, (p) => `${p.title.length}: ${p.title}`),
    rule("M5", "warn", "duplicate <title> (shared with another page)", ix.filter((p) => titles.get(p.title) > 1), N, (p) => `${titles.get(p.title)}x: ${p.title}`),
    rule("M6", "warn", "title contains a past year (content-contract: review queue)", ix.filter((p) => (p.title.match(/\b20\d\d\b/g) || []).some((y) => Number(y) < YEAR_NOW)), N, (p) => p.title),
    rule("M7", "warn", "no meta description", ix.filter((p) => !p.desc), N),
    rule("M8", "warn", "more than one meta description", ix.filter((p) => p.descCount > 1), N, (p) => `${p.descCount} tags`),
    rule("M9", "info", "meta description over 160 characters (likely cut in results)", ix.filter((p) => p.desc.length > 160), N, (p) => `${p.desc.length} chars`),
    rule("M10", "info", "meta description under 50 characters", ix.filter((p) => p.desc && p.desc.length < 50), N, (p) => p.desc),
    rule("M11", "warn", "duplicate meta description", ix.filter((p) => p.desc && descs.get(p.desc) > 1), N, (p) => `${descs.get(p.desc)}x: ${p.desc.slice(0, 90)}`),
    rule("M12", "warn", "no og:image (R6 - the highest-leverage warning)", ix.filter((p) => !p.ogImage), N),
    rule("M25", "warn", "most articles share one og:image (a generic card: every share and Discover preview shows the same picture)", shared, arts.length, () => `${topN} of ${arts.length} articles use ${topImg}`),
    rule("M13", "info", "og:image is a relative URL (scrapers need absolute)", ix.filter((p) => p.ogImage && !/^https?:\/\//.test(p.ogImage)), N, (p) => p.ogImage),
    rule("M14", "info", "no og:title or og:description", ix.filter((p) => !p.ogTitle || !p.ogDesc), N),
    rule("M15", "info", "og:url differs from the canonical", ix.filter((p) => p.ogUrl && p.canonical && idOf(p.ogUrl) !== idOf(p.canonical)), N, (p) => `og:url ${p.ogUrl} vs canonical ${p.canonical}`),
    rule("M16", "info", "no twitter:card", ix.filter((p) => !p.twitterCard), N),
    rule("M17", "warn", "no viewport meta (mobile-first indexing)", ix.filter((p) => !p.viewport), N),
    rule("M18", "info", "no <html lang>", ix.filter((p) => !p.lang), N),
    // Snippet eligibility is the floor for AI Overviews/AI Mode too (verification-traps §Q3): these directives remove it.
    rule("M19", "warn", "indexable page blocks snippets (nosnippet / max-snippet:0) - also removes it from AI features", ix.filter((p) => /\bnosnippet\b|max-snippet:\s*0\b/.test(p.robots)), N, (p) => p.robots),
    rule("M21", "warn", "meta description ends in an ellipsis (a generator cut it mid-sentence: write it to fit instead)", ix.filter((p) => cut.test(p.desc)), N, (p) => p.desc.slice(-70)),
    rule("M22", "warn", "doubled word in the title or description (a template joining two strings)", ix.filter((p) => doubled(p.title) || doubled(p.desc)), N, (p) => `"${doubled(p.title) || doubled(p.desc)}"`),
    rule("M23", "info", "brand name twice in the title", brand ? ix.filter((p) => (p.title.toLowerCase().match(new RegExp(`\\b${brand}\\b`, "g")) || []).length > 1) : [], N, (p) => p.title),
    rule("M20", "info", "noindex page in this run's scope (sitemap lists it? see the sitemap check)", site.pages.filter((p) => !p.indexable), site.pages.length, (p) => p.robots),
    // Discover shows a large image only with max-image-preview:large (appearance/google-discover.md); without it a card is a thumbnail
    rule("M26", "info", "article without max-image-preview:large in its robots meta (Discover and large image previews need it)", ix.filter((p) => EDITORIAL.includes(p.kind) && !/max-image-preview:\s*large/.test(p.robots)), ix.filter((p) => EDITORIAL.includes(p.kind)).length),
  ];
  // --live: the tag can exist and point at a 404. HEAD a spread of og:image URLs, a few per section, capped.
  const notes = [];
  if (opts.live) {
    const bySeg = new Map(); for (const p of ix) if (/^https?:\/\//.test(p.ogImage)) (bySeg.get(p.seg) || bySeg.set(p.seg, []).get(p.seg)).push(p);
    const pick = [], seen = new Set(); const lists = [...bySeg.values()];
    for (let i = 0; pick.length < 40 && lists.some((l) => l[i]); i++) for (const l of lists) { const p = l[i * 7 % Math.max(l.length, 1)]; if (p && !seen.has(p.ogImage) && pick.length < 40) { seen.add(p.ogImage); pick.push(p); } }
    const dead = [];
    for (const p of pick) { const r = await politeGet(p.ogImage, { method: "HEAD", delay: 1000 }); if (!(r.status >= 200 && r.status < 400)) dead.push({ ...p, _s: r.status }); }
    rules.push(rule("M24", "warn", "og:image URL does not load (checked a spread of pages with HEAD; the rest of each section likely shares the pattern)", dead, pick.length, (p) => `HTTP ${p._s}: ${p.ogImage} (${bySeg.get(p.seg).length} pages in /${p.seg}/ carry og:image)`));
    notes.push(`--live: ${pick.length} og:image URLs checked across ${bySeg.size} sections`);
  }
  return { check: "meta", scope: `${N} indexable of ${site.pages.length} pages`, notes, rules };
}
