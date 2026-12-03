#!/usr/bin/env node
// Competitor comparison: our page beside rival pages for the same intent, with the topic gap both ways.
//   node compare.mjs <our-url> <rival-url> [<rival-url> ...] [--out file.json]
// One request every 2 s, robots.txt respected, server HTML only. Rival facts come from this dated record, never memory.
import fs from "node:fs";
import { loadCheerio, mainRoot, schemaTypes, UA_TOKEN } from "./lib.mjs";
import { clean, terms, shared, politeGet, parseRobots, allowed } from "./common.mjs";

const args = process.argv.slice(2), outI = args.indexOf("--out"), out = outI >= 0 ? args[outI + 1] : null;
const urls = args.filter((a, i) => /^https?:\/\//.test(a) && i !== outI + 1);
if (urls.length < 2) { console.error("usage: compare.mjs <our-url> <rival-url> [...] [--out file.json]"); process.exit(2); }
const cheerio = loadCheerio(), robotsCache = new Map();

async function fetchPage(u) {
  const origin = new URL(u).origin;
  if (!robotsCache.has(origin)) { const r = await politeGet(origin + "/robots.txt", { delay: 0 }); robotsCache.set(origin, parseRobots(r.status === 200 ? r.text : "")); }
  if (!allowed(robotsCache.get(origin), UA_TOKEN, new URL(u).pathname)) return { url: u, skipped: "robots.txt disallows this path" };
  let r = await politeGet(u), final = u, hops = 0;
  while (r.status >= 300 && r.status < 400 && r.location && hops++ < 5) { final = new URL(r.location, final).href; r = await politeGet(final); }
  return { url: u, final, status: r.status, html: r.text };
}

function profile(p) {
  if (!p.html) return { ...p };
  const $ = cheerio.load(p.html), types = schemaTypes($);
  let dateModified = null, datePublished = null; const faq = [];
  const walk = (o) => { if (Array.isArray(o)) return o.forEach(walk); if (!o || typeof o !== "object") return; if (o.dateModified && !dateModified) dateModified = o.dateModified; if (o.datePublished && !datePublished) datePublished = o.datePublished; if ([].concat(o["@type"] || []).includes("Question") && o.name) faq.push(clean(o.name)); Object.values(o).forEach(walk); };
  $('script[type="application/ld+json"]').each((_, e) => { try { walk(JSON.parse($(e).text())); } catch {} });
  const root = mainRoot($).clone(); root.find("nav,header,footer,script,style,noscript,template,aside").remove();
  const text = clean(root.text());
  // section headings only: not link titles of related-post cards or widgets, not reference/navigation sections
  const WIDGET = '[class*="related" i],[class*="popular" i],[class*="sidebar" i],[class*="widget" i],[class*="card" i],[class*="recommend" i],[class*="newsletter" i],[class*="author" i]';
  const FURNITURE = /^(see also|references|external links|notes|further reading|sources|related|most popular|popular|recent posts|share|table of contents|contents|key takeaways|about the author|subscribe|comments?|leave a reply)\b/i;
  const outline = root.find("h2,h3").filter((_, e) => !$(e).find("a").length && !$(e).closest(WIDGET).length).map((_, e) => ({ lvl: Number(e.tagName[1]), t: clean($(e).text()) })).get().filter((h) => h.t && !FURNITURE.test(h.t));
  const prices = [...new Set((text.match(/(?:[$€£]|AED|USD|EUR|GBP)\s?\d[\d,]*(?:\.\d+)?(?:\s?\/\s?(?:mo|month|yr|year|user|seat))?/gi) || []).map((x) => x.replace(/\s+/g, " ")))].slice(0, 12);
  const host = new URL(p.final).host;
  const hrefs = $("body a[href]").map((_, a) => { try { return new URL($(a).attr("href"), p.final).host; } catch { return null; } }).get().filter(Boolean);
  return {
    url: p.url, final: p.final, status: p.status, fetchedAt: new Date().toISOString().slice(0, 10),
    title: clean($("head title").first().text()), description: clean($('meta[name="description"]').attr("content")), h1: clean($("h1").first().text()),
    words: text ? text.split(" ").length : 0, outline, schema: types, tables: root.find("table").length, lists: root.find("ul,ol").length, images: root.find("img").length,
    faq: faq.slice(0, 20), dateModified, datePublished, author: /"author"/.test(p.html) || $('meta[name="author"]').length > 0,
    internalLinks: hrefs.filter((h) => h === host).length, externalLinks: hrefs.filter((h) => h !== host).length, prices,
    jsRendered: text.split(" ").length < 150 ? "under 150 words in server HTML: probably renders with JavaScript (AI crawlers that run no JS see this too)" : null,
    _text: text.toLowerCase(),
  };
}

const pages = [];
for (const u of urls) { const f = await fetchPage(u); pages.push(f.skipped ? f : profile(f)); process.stderr.write(`fetched ${u} ${f.status ?? f.skipped}\n`); }
const [ours, ...rivals] = pages;
// topic gap: a rival heading is covered when our headings or text carry most of its topic words
const covered = (h, page) => { const t = terms(h.t); if (t.size < 2) return true; const inHeads = page.outline.some((x) => shared(t, terms(x.t)) / t.size >= 0.6); const inText = [...t].filter((w) => page._text.includes(w)).length / t.size >= 0.8; return inHeads || inText; };
const gaps = [];
if (ours.outline) for (const r of rivals.filter((r) => r.outline)) for (const h of r.outline) if (!covered(h, ours)) gaps.push({ rival: r.final, heading: h.t });
const ourOnly = ours.outline ? ours.outline.filter((h) => rivals.filter((r) => r.outline).every((r) => !covered(h, r))).map((h) => h.t) : [];
// merge gaps that several rivals share: those are the topics the intent expects
const byTopic = new Map(); for (const g of gaps) { const k = [...terms(g.heading)].sort().slice(0, 4).join(" "); const x = byTopic.get(k) || { heading: g.heading, rivals: new Set() }; x.rivals.add(new URL(g.rival).host); byTopic.set(k, x); }
const topicGaps = [...byTopic.values()].map((x) => ({ heading: x.heading, rivals: [...x.rivals] })).sort((a, b) => b.rivals.length - a.rivals.length);

const row = (label, f) => `| ${label} | ${pages.map((p) => (p.skipped ? "skipped" : String(f(p) ?? "").replace(/\|/g, "/").slice(0, 70))).join(" | ")} |`;
console.log(`| | ${pages.map((p, i) => (i ? "rival: " : "ours: ") + new URL(p.url).host).join(" | ")} |\n|---|${pages.map(() => "---").join("|")}|`);
for (const [l, f] of [["status", (p) => p.status], ["fetched", (p) => p.fetchedAt], ["title", (p) => p.title], ["h1", (p) => p.h1], ["words (server HTML)", (p) => p.words], ["H2/H3 sections", (p) => p.outline?.length], ["tables", (p) => p.tables], ["FAQ questions (schema)", (p) => p.faq?.length], ["schema", (p) => p.schema?.join(", ")], ["dateModified", (p) => p.dateModified], ["author", (p) => (p.author ? "yes" : "no")], ["prices seen", (p) => p.prices?.join(" ")], ["internal / external links", (p) => p.internalLinks != null ? `${p.internalLinks} / ${p.externalLinks}` : ""], ["JS-rendered?", (p) => (p.jsRendered ? "likely" : "no")]]) console.log(row(l, f));
console.log(`\nTOPIC GAP - rival sections our page does not cover (${topicGaps.length}; most-shared first):`);
for (const g of topicGaps.slice(0, 40)) console.log(`  [${g.rivals.length}] ${g.heading}   (${g.rivals.join(", ")})`);
console.log(`\nOURS ONLY - our sections no rival covers (${ourOnly.length}):`);
for (const h of ourOnly.slice(0, 25)) console.log(`  ${h}`);
for (const p of pages.filter((p) => p.jsRendered)) console.log(`\nnote: ${p.final}: ${p.jsRendered}`);
if (out) { fs.writeFileSync(out, JSON.stringify({ pages: pages.map(({ _text, html, ...p }) => p), topicGaps, ourOnly }, null, 1)); console.log(`\nsaved ${out}`); }
