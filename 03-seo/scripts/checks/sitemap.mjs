// Sitemap and robots.txt (R9): the sitemap parses, lists only canonical 200 indexable URLs in one URL form, carries
// honest lastmod dates, and robots.txt declares it. Also which search and AI crawlers robots.txt blocks.
// Fetches robots.txt and the sitemap files (one request every 2 s) unless the crawl saved them today; no pages.
import fs from "node:fs";
import path from "node:path";
import { rule, idOf, dominantForm, offForm, politeGet, parseRobots, allowed, sameUrl } from "../common.mjs";

const SEARCH_BOTS = ["Googlebot", "Bingbot", "OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Claude-SearchBot", "Claude-User"];
const TRAINING_BOTS = ["GPTBot", "ClaudeBot", "Google-Extended", "CCBot"];

async function readSitemaps(origin, robots, found) {
  const files = [], entries = [];
  const start = robots.sitemaps.length ? robots.sitemaps : [found || `${origin}/sitemap.xml`];
  const queue = [...start]; const seen = new Set();
  while (queue.length && files.length < 80) {
    const u = queue.shift(); if (seen.has(u)) continue; seen.add(u);
    let r = await politeGet(u);
    if (r.status >= 300 && r.status < 400 && r.location) { const to = new URL(r.location, u).href; files.push({ url: u, status: r.status, redirect: to }); r = await politeGet(to); }
    const xml = r.text || "";
    const locs = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&"));
    if (/<sitemapindex/i.test(xml)) { files.push({ url: u, status: r.status, index: true, children: locs.length, bytes: xml.length }); queue.push(...locs); continue; }
    const urls = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => ({ url: m[1].match(/<loc>\s*([^<]+?)\s*<\/loc>/)?.[1]?.replace(/&amp;/g, "&"), lastmod: m[1].match(/<lastmod>\s*([^<]+?)\s*<\/lastmod>/)?.[1] || null, file: u })).filter((e) => e.url);
    files.push({ url: u, status: r.status, urls: urls.length, bytes: xml.length, parsed: /<urlset/i.test(xml) });
    entries.push(...urls);
  }
  return { files, entries, truncated: queue.length > 0 };
}

export default async function sitemap(site, opts = {}) {
  const today = new Date().toISOString().slice(0, 10), cacheFile = path.join(site.dir, "sitemap-check.json");
  let data = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile, "utf8")) : null;
  // A day-keyed copy goes stale the moment the site deploys. crawl.mjs re-reads the live sitemap each run, so a
  // scope.json newer than this copy means it is out of date: read it again.
  const scopeFile = path.join(site.dir, "scope.json");
  const behindCrawl = data && fs.existsSync(scopeFile) && fs.statSync(scopeFile).mtimeMs > fs.statSync(cacheFile).mtimeMs;
  if (!data || data.at !== today || opts.refresh || behindCrawl) {
    // Google follows up to 5 redirects for robots.txt (bare host -> www is common): so do we
    let rb = await politeGet(`${site.origin}/robots.txt`, { delay: 0 }), rbUrl = `${site.origin}/robots.txt`;
    for (let hop = 0; hop < 5 && rb.status >= 300 && rb.status < 400 && rb.location; hop++) { rbUrl = new URL(rb.location, rbUrl).href; rb = await politeGet(rbUrl, { delay: 500 }); }
    const robotsTxt = rb.status === 200 ? rb.text : "";
    const sm = await readSitemaps(site.origin, parseRobots(robotsTxt), site.SC?.scope?.sitemap);
    data = { at: today, robotsStatus: rb.status, robotsTxt, ...sm };
    fs.writeFileSync(cacheFile, JSON.stringify(data));
  }
  const robots = parseRobots(data.robotsTxt || "");
  const form = dominantForm(site.pages.filter((p) => p.indexable));
  // with no sitemap the crawl found pages by following links, so the 'sitemap lists X' rules have nothing to read
  const SC = site.SC || { scope: {}, manifest: {} };
  const E = data.entries, inScope = site.pages, listed = SC.scope?.discovered ? [] : inScope, listedUrls = SC.scope?.discovered ? [] : SC.scope?.urls || [];
  const lastmods = E.map((e) => e.lastmod).filter(Boolean);
  const byDay = new Map(); for (const l of lastmods) { const d = l.slice(0, 10); byDay.set(d, (byDay.get(d) || 0) + 1); }
  const [topDay, topN] = [...byDay].sort((a, b) => b[1] - a[1])[0] || [null, 0];
  const sm17 = lastmods.length >= 20 && topN / lastmods.length >= 0.5;
  // The same stamp inside one part of the sitemap: a deploy clock dating a family while articles keep their own dates
  // hides under the corpus-wide share. Per sitemap file and per first path segment: 20+ dated URLs, 80%+ on one day.
  const stamped = [];
  for (const [kind, keyOf] of [["sitemap file", (e) => e.file], ["section", (e) => { try { return "/" + (new URL(e.url).pathname.split("/")[1] || ""); } catch { return null; } }]]) {
    const groups = new Map(); for (const e of E) if (e.lastmod && keyOf(e)) (groups.get(keyOf(e)) || groups.set(keyOf(e), []).get(keyOf(e))).push(e);
    for (const [k, l] of groups) {
      if (l.length < 20) continue;
      const c = new Map(); for (const e of l) c.set(e.lastmod.slice(0, 10), (c.get(e.lastmod.slice(0, 10)) || 0) + 1);
      const [day, n] = [...c].sort((a, b) => b[1] - a[1])[0];
      if (n / l.length >= 0.8 && !(sm17 && day === topDay) && !stamped.some((s) => s.day === day && s.n === n)) stamped.push({ url: l.find((e) => e.lastmod.startsWith(day)).url, day, n, detail: `${kind} ${k}: ${n} of ${l.length} dated ${day}` });
    }
  }
  const idCount = new Map(); for (const e of E) { const id = idOf(e.url); idCount.set(id, (idCount.get(id) || 0) + 1); }
  const sitemapIds = new Set(idCount.keys());
  // linked from crawled pages but not in the sitemap (targets outside the sitemap are, by definition, outside the cache)
  const linkedOut = new Map();
  for (const p of inScope) for (const l of p.links) if (l.id && !sitemapIds.has(l.id) && !/\.(pdf|png|jpe?g|webp|svg|xml|txt|zip|css|js)$/i.test(l.id)) { const x = linkedOut.get(l.id) || { url: l.to.split("#")[0], from: new Set() }; x.from.add(p.path); linkedOut.set(l.id, x); }
  const bots = [...SEARCH_BOTS, ...TRAINING_BOTS].map((b) => ({ bot: b, root: allowed(robots, b, "/") }));
  const fileRules = data.files.filter((f) => !f.index);
  const rules = [
    rule("SM1", "blocker", "no parseable sitemap (R9)", E.length ? [] : [{ url: `${site.origin}/sitemap.xml`, detail: JSON.stringify(data.files.slice(0, 3)) }], 1),
    rule("SM2", "blocker", "robots.txt missing or not 200 (R9)", data.robotsStatus === 200 ? [] : [{ url: `${site.origin}/robots.txt`, detail: `HTTP ${data.robotsStatus}` }], 1),
    rule("SM3", "warn", "robots.txt does not declare the sitemap", data.robotsStatus === 200 && !robots.sitemaps.length ? [{ url: `${site.origin}/robots.txt` }] : [], 1),
    rule("SM4", "blocker", "sitemap file over 50,000 URLs or 50 MB", fileRules.filter((f) => f.urls > 50000 || f.bytes > 50e6), fileRules.length, (f) => `${f.urls} URLs, ${(f.bytes / 1e6).toFixed(1)} MB`),
    rule("SM5", "warn", "a sitemap file or index is served through a redirect", data.files.filter((f) => f.redirect), data.files.length, (f) => `-> ${f.redirect}`),
    rule("SM6", "blocker", "sitemap URL blocked by robots.txt for Googlebot", E.filter((e) => { try { return !allowed(robots, "Googlebot", new URL(e.url).pathname); } catch { return false; } }), E.length),
    rule("SM7", "warn", "search crawler blocked from the whole site by robots.txt (it cannot read, cite or rank anything)", bots.filter((b) => SEARCH_BOTS.includes(b.bot) && !b.root).map((b) => ({ url: `${site.origin}/robots.txt`, detail: b.bot })), SEARCH_BOTS.length),
    rule("SM8", "info", "training crawler blocked (the owner's choice; blocking it does not affect search)", bots.filter((b) => TRAINING_BOTS.includes(b.bot) && !b.root).map((b) => ({ url: `${site.origin}/robots.txt`, detail: b.bot })), TRAINING_BOTS.length),
    // pages that failed are not in site.pages (only fetched HTML is parsed), so read them from the manifest
    rule("SM9", "blocker", "sitemap URL returned an error in the crawl", listedUrls.filter((u) => SC.manifest[u] && !SC.manifest[u].ok).map((u) => ({ url: u, m: SC.manifest[u] })), listedUrls.length, (x) => x.m.status ? `HTTP ${x.m.status}` : x.m.error || "not HTML"),
    rule("SM10", "blocker", "sitemap URL redirects (list the final URL instead; R2)", listed.filter((p) => !sameUrl(p.finalUrl, p.url)), listed.length, (p) => `-> ${p.finalUrl}`),
    rule("SM11", "blocker", "sitemap lists a noindex page", listed.filter((p) => !p.indexable), listed.length, (p) => p.robots),
    rule("SM12", "warn", "sitemap lists a page whose canonical points elsewhere", listed.filter((p) => p.canonical && idOf(p.canonical) !== idOf(p.finalUrl)), listed.length, (p) => `-> ${p.canonical}`),
    rule("SM13", "blocker", "sitemap URL not in the site's URL form (R2)", E.filter((e) => offForm(e.url, form)), E.length, (e) => e.url),
    rule("SM14", "warn", "the same page listed more than once (or in two URL forms)", E.filter((e) => idCount.get(idOf(e.url)) > 1), E.length, (e) => `${idCount.get(idOf(e.url))}x`),
    rule("SM15", "warn", "sitemap URL without <lastmod>", E.filter((e) => !e.lastmod), E.length),
    rule("SM16", "warn", "<lastmod> in the future", E.filter((e) => e.lastmod && e.lastmod.slice(0, 10) > today), E.length, (e) => e.lastmod),
    rule("SM17", "warn", `one <lastmod> day on most of the sitemap (${topN} of ${lastmods.length} on ${topDay}): a corpus-wide date Google learns to ignore`, sm17 ? E.filter((e) => e.lastmod?.startsWith(topDay)) : [], E.length),
    rule("SM20", "warn", "one <lastmod> day on 80%+ of a sitemap file or section (20+ URLs): a deploy date stamped on a family, not when each page changed", stamped, E.length),
    rule("SM18", "info", "<lastmod> older than the page's own JSON-LD dateModified", listed.filter((p) => p.lastmod && p.ld.dateModified && Date.parse(p.ld.dateModified) - Date.parse(p.lastmod) > 864e5), listed.length, (p) => `lastmod ${p.lastmod.slice(0, 10)} / dateModified ${String(p.ld.dateModified).slice(0, 10)}`),
    rule("SM19", site.sampled ? "info" : "warn", `internal URLs linked from crawled pages but missing from the sitemap (a missing page, or a link to a dead/redirecting URL: verify)${site.sampled ? " - sampled crawl" : ""}`, [...linkedOut.values()].sort((a, b) => b.from.size - a.from.size), linkedOut.size, (x) => `linked from ${x.from.size} pages, e.g. ${[...x.from][0]}`),
  ];
  const notes = [`sitemap: ${data.files.length} files, ${E.length} URLs${data.truncated ? " (stopped at 80 files)" : ""}; robots.txt HTTP ${data.robotsStatus}; fetched ${data.at}`, `crawlers allowed at "/": ${bots.filter((b) => b.root).map((b) => b.bot).join(", ") || "none"}`];
  return { check: "sitemap", scope: `${E.length} sitemap URLs; ${inScope.length} of them crawled${site.sampled ? " (SAMPLED)" : ""}`, notes, rules, extra: { files: data.files, bots } };
}
