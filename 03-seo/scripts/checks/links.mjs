// Internal links: R4 (articles link to articles in the prose), orphans, inbound links, broken targets, redirect hops
// (verification-traps §W1), dead fragment links (§W2), generic anchors and internal nofollow. For an article that
// fails R4 it proposes siblings sharing 2+ topic words; a person or an agent decides where the link belongs.
import { rule, idOf, terms, shared, brandWords, politeGet } from "../common.mjs";
import { pageKind, EDITORIAL } from "../lib.mjs";

const GENERIC = /^(click here|here|read more|learn more|more|this|link|this page|see more|details|go|continue|view)$/i;
// An anchor built from the target's slug instead of its title: "How Ai Is Changing The Coffee Trade In 2026 And What It
// Means For You", "How To Pick A Lens ... For Portraits 412" (the slug's numeric id shown as text). The anchor's words
// are the slug's words, and its casing is not the target's real title (every word capitalised, "Ai" for "AI").
const words = (s) => s.toLowerCase().replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const FUNCTION_CAPS = /\s(The|In|And|Of|To|For|Is|A|On|With|At|Or|By)\s/;
const slugAnchor = (l, target) => {
  if (l.where === "chrome" || !l.text || l.text.split(/\s+/).length < 4) return false;
  let slug; try { slug = decodeURIComponent(new URL(l.to).pathname.replace(/\/+$/, "").split("/").pop() || ""); } catch { return false; }
  if (words(slug.replace(/-/g, " ")) !== words(l.text)) return false;
  if (/^\d{3,}$/.test(slug.split("-").pop())) return true; // the id in the slug is in the anchor
  const real = target ? [target.title.split(/\s[|–\u2014-]\s/)[0], target.h1s[0] || ""].map((t) => t.replace(/[^\p{L}\p{N}]+/gu, " ").trim()) : [];
  if (real.includes(l.text.replace(/[^\p{L}\p{N}]+/gu, " ").trim())) return false; // the anchor is the target's own title
  return FUNCTION_CAPS.test(` ${l.text} `);
};

export default async function links(site, opts = {}) {
  const all = site.pages, ix = all.filter((p) => p.indexable), drop = brandWords(site.host);
  const isEditorial = (id) => { const p = site.byId.get(id); if (p) return EDITORIAL.includes(p.kind); const k = site.known.get(id); return k ? EDITORIAL.includes(pageKind(k.url)) : false; };
  const art = ix.filter((p) => EDITORIAL.includes(p.kind));
  const sib = (p, wh) => new Set(p.links.filter((l) => wh.includes(l.where) && l.id !== idOf(p.url) && isEditorial(l.id)).map((l) => l.id));
  // inbound: distinct source pages linking from outside chrome
  const inbound = new Map(), inboundChrome = new Map();
  for (const p of all) for (const id of new Set(p.links.filter((l) => l.id !== idOf(p.url)).map((l) => (l.where === "chrome" ? "c:" : "b:") + l.id))) {
    const m = id.startsWith("c:") ? inboundChrome : inbound; const k = id.slice(2); m.set(k, (m.get(k) || 0) + 1);
  }
  const inb = (p) => inbound.get(idOf(p.url)) || 0;
  // contextual inbound: other editorial pages that link here from inside their running text. A card grid, a hub listing
  // or a "more from" block is a real link but not a contextual one, so an article reached only that way has no sentence
  // anywhere vouching for it (R4 seen from the target's side; L1 is the source's side).
  const inProse = new Map();
  for (const p of all) if (EDITORIAL.includes(p.kind)) for (const id of new Set(p.links.filter((l) => l.where === "prose" && l.id !== idOf(p.url)).map((l) => l.id))) inProse.set(id, (inProse.get(id) || 0) + 1);
  const inp = (p) => inProse.get(idOf(p.url)) || 0;
  // targets: status from the crawl cache; unknown = neither in the sitemap nor the cache
  const targetOf = (l) => site.known.get(l.id);
  const finalForm = (l) => { const tp = site.byId.get(l.id), k = targetOf(l); if (tp?.canonical && idOf(tp.canonical) === l.id) return tp.canonical; return k?.finalUrl || null; };
  const noHash = (u) => u.split("#")[0];
  const broken = [], redirecting = [], unknown = new Map(), deadFrag = [], generic = [], nofollow = [], slugged = [];
  for (const p of all) {
    const b = [], r = [], f = [], g = [], n = [], s = p.links.filter((l) => slugAnchor(l, site.byId.get(l.id)));
    if (s.length) slugged.push({ url: p.url, detail: `${s.length}: ${s.slice(0, 2).map((l) => `"${l.text.slice(0, 70)}" -> ${l.raw}`).join("  ")}` });
    for (const l of p.links) {
      const k = targetOf(l);
      if (!k) { if (l.id !== idOf(p.url)) unknown.set(l.id, (unknown.get(l.id) || { url: noHash(l.to), from: new Set() })).get(l.id)?.from?.add(p.path); continue; }
      if (!k.ok || k.status >= 400) b.push(l);
      else { const ff = finalForm(l); if (ff && noHash(l.to) !== ff && l.where !== "chrome") r.push(l); }
      if (l.frag && !/^(top|main|content)$/i.test(l.frag)) { const tp = l.id === idOf(p.url) ? p : site.byId.get(l.id); if (tp && !tp.ids.includes(decodeURIComponent(l.frag))) f.push(l); }
      if (l.where !== "chrome" && GENERIC.test(l.text)) g.push(l);
      if (/\bnofollow\b/.test(l.rel)) n.push(l);
    }
    if (b.length) broken.push({ url: p.url, detail: `${b.length}: ${b.slice(0, 3).map((l) => l.raw).join("  ")}` });
    if (r.length) redirecting.push({ url: p.url, detail: `${r.length} body links, e.g. ${r[0].raw} -> ${finalForm(r[0])}` });
    if (f.length) deadFrag.push({ url: p.url, detail: `${f.length}: ${f.slice(0, 3).map((l) => l.raw).join("  ")}` });
    if (g.length) generic.push({ url: p.url, detail: g.slice(0, 3).map((l) => `"${l.text}" -> ${l.raw}`).join("  ") });
    if (n.length) nofollow.push({ url: p.url, detail: `${n.length}: ${n.slice(0, 2).map((l) => l.raw).join("  ")}` });
  }
  // a target in the sitemap but outside a sampled crawl is "not crawled", not unknown
  const sm = site.sitemapIds();
  if (sm) for (const id of [...unknown.keys()]) if (sm.has(id)) unknown.delete(id);
  // --live: HEAD the unknown targets (politely, capped). Without it they stay "unknown", never "broken".
  const liveNotes = [];
  if (opts.live && unknown.size) {
    const cap = opts.liveCap || 60; let checked = 0;
    for (const [id, u] of [...unknown].sort((a, b) => b[1].from.size - a[1].from.size).slice(0, cap)) {
      const r = await politeGet(u.url, { method: "HEAD", delay: 1500 }); u.status = r.status; u.location = r.location; checked++;
    }
    liveNotes.push(`--live: ${checked} of ${unknown.size} unknown targets checked with HEAD (most-linked first)`);
  }
  const unk = [...unknown.values()].sort((a, b) => b.from.size - a.from.size);
  const liveBroken = unk.filter((u) => u.status >= 400 || u.status === 0);
  const liveRedirect = unk.filter((u) => u.status >= 300 && u.status < 400);
  // R4 link suggestions
  const tt = new Map(art.map((p) => [p.url, terms(p.title + " " + (p.h1s[0] || ""), drop)]));
  const suggest = (p) => { const have = sib(p, ["prose", "body"]); return art.filter((q) => q !== p && !have.has(idOf(q.url))).map((q) => ({ url: q.url, title: q.title, shared: shared(tt.get(p.url), tt.get(q.url)) })).filter((x) => x.shared >= 2).sort((a, b) => b.shared - a.shared).slice(0, 5); };
  const r4 = art.filter((p) => sib(p, ["prose"]).size < 2);
  const rules = [
    rule("L1", "blocker", "editorial page with under 2 sibling links inside its prose (R4)", r4, art.length, (p) => `${sib(p, ["prose"]).size} in prose`),
    rule("L2", "blocker", "editorial page with NO sibling link anywhere outside nav/footer (orphan outbound)", art.filter((p) => sib(p, ["prose", "body"]).size === 0), art.length),
    rule("L3", site.sampled ? "info" : "warn", `indexable page no other page links to from its body (only nav/footer, or nothing)${site.sampled ? " - sampled crawl: undercounts" : ""}`, ix.filter((p) => p.path !== "/" && inb(p) === 0), ix.length, (p) => `${inboundChrome.get(idOf(p.url)) || 0} nav/footer links in`),
    rule("L11", site.sampled ? "info" : "warn", `editorial page no other article links to from inside its text (reached only through cards, hubs or nav)${site.sampled ? " - sampled crawl: undercounts" : ""}`, art.filter((p) => inp(p) === 0), art.length, (p) => `${inb(p)} body link(s) in, 0 from prose`),
    rule("L4", "blocker", "links to a URL that returned an error in the crawl", broken, all.length),
    rule("L5", "warn", "body links that point at a redirecting or non-canonical form (a redirect hop, §W1; C11 is the site-wide cause)", redirecting, all.length),
    rule("L6", "blocker", "fragment link to an id the target page does not have (§W2 dead click)", deadFrag, all.length),
    rule("L7", "info", "generic anchor text in the body (the anchor should name the destination's subject)", generic, all.length),
    rule("L8", "info", "internal links marked nofollow", nofollow, all.length),
    rule("L12", "warn", "anchor text is the target's URL slug in title case, not its title (a generator turned the slug into words; links-crawlable.md: descriptive anchors)", slugged, all.length),
    rule("L9", opts.live ? "blocker" : "info", opts.live ? "linked internal URLs that are broken live (HEAD >= 400)" : `${unk.length} linked internal URLs are in neither the crawl cache nor ${sm ? "the sitemap" : "(sitemap not read yet: run the sitemap check first)"}; --live tests them`, (opts.live ? liveBroken : unk.slice(0, 50)), unk.length, (u) => `${u.status ? `HTTP ${u.status} ` : ""}linked from ${u.from.size} pages, e.g. ${[...u.from][0]}`),
  ];
  if (opts.live) rules.push(rule("L10", "warn", "linked internal URLs that redirect live", liveRedirect, unk.length, (u) => `${u.status} -> ${u.location}; linked from ${u.from.size} pages`));
  const topInbound = ix.map((p) => ({ path: p.path, kind: p.kind, body: inb(p), nav: inboundChrome.get(idOf(p.url)) || 0 })).sort((a, b) => a.body - b.body);
  return { check: "links", scope: `${all.length} pages, ${art.length} editorial; ${all.reduce((a, p) => a + p.links.length, 0)} internal links${site.sampled ? " (SAMPLED crawl)" : ""}`, notes: liveNotes, rules,
    extra: { suggestions: Object.fromEntries(r4.map((p) => [p.url, suggest(p)])), inbound: topInbound } };
}
