// Shared parse for the eight checks. Every page in the run's scope is parsed once into a flat record, and each
// check reads those records. Nothing here fetches pages: they come from the crawl cache that crawl.mjs fills.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { loadCheerio, cheerioVersion, loadScope, kindOf, schemaTypes, mainRoot, bareHost, dataDir, extractBlocks, findBoilerplate, siteConfig, UA, sleep } from "./lib.mjs";

export { bareHost, dataDir, UA, sleep };
export const clean = (s) => (s || "").replace(/\s+/g, " ").trim();

// Identity of a URL for the link graph: host without www, path without trailing slash, no query, no fragment.
// Form differences (www, slash, http) are reported by the canonical, links and sitemap checks; they must not split
// one page into two nodes of the graph.
export const sameUrl = (a, b) => { try { return new URL(a).href === new URL(b).href; } catch { return a === b; } };
export const idOf = (u) => { try { const x = new URL(u); return bareHost(x.host.toLowerCase()) + (x.pathname.replace(/\/+$/, "") || "/"); } catch { return null; } };
export const formOf = (u) => { const x = new URL(u); return { https: x.protocol === "https:", www: x.host.startsWith("www."), slash: x.pathname !== "/" && x.pathname.endsWith("/") }; };
export const pathOf = (u) => { try { return new URL(u).pathname; } catch { return u; } };

const STOP = new Set("a an the and or for with to in of from vs on at by is are be your you our we how what why when which who best top guide complete ultimate new free online near me get using use about into this that it its as".split(" "));
export const terms = (s, drop = []) => new Set(clean(s).toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, " ").split(/[\s-]+/).filter((w) => w.length > 2 && !STOP.has(w) && !drop.includes(w) && !/^\d{4}$/.test(w)));
export const jaccard = (a, b) => { if (!a.size && !b.size) return 0; let i = 0; for (const x of a) if (b.has(x)) i++; return i / (a.size + b.size - i); };
export const shared = (a, b) => { let i = 0; for (const x of a) if (b.has(x)) i++; return i; };

// Every title on a site carries the brand, so brand words prove nothing in title and H1 comparisons.
export const brandWords = (host) => [...terms(bareHost(host).split(".")[0])];

// Template grammar: a fixed article or count joined to a variable noun ("Find a American coffee roaster", "1 studios").
// Words whose first letter does not decide the sound are skipped both ways: acronyms, u- and eu- words, h- words,
// one/once, and a letter before a hyphen or digit.
const SKIP_AFTER_A = /^(u|eu|ewe|one|once|oui)|^(and|or|in|of|is|it|if|on|at|as|an|all|also|are|after)$/i;
// a word after "1" that ends in s but is not a plural noun: singulars ending in s, and verbs ("Option 1 includes")
const PLURAL_OK = /(ss|us|is|ics|ous|news|series|species|gas|plus|always|yes|less|its|this|was|has|does)$|^(includes|requires|costs|takes|means|needs|works|uses|offers|covers|carries|gives|gets|makes|shows|lets|runs|comes|goes|seems|stays|starts|ends|adds|helps|supports|allows|lists|counts|wins|leads|ranks|scores|pays|charges|sends|keeps|holds|sits|says|tracks|checks|reads|writes|links|returns|matches|beats|remains)$/;
export function grammarSlips(text) {
  const out = new Set(), s = clean(text);
  for (const m of s.matchAll(/(^|[.!?:]\s+|[^\w'’-])(a|an|A|An)\s+([A-Za-z][\w'’-]*)(\.\w)?/g)) {
    const [, before, art, word, ext] = m;
    if (/^A/.test(art) && !/^$|[.!?:]\s+$/.test(before)) continue; // a capital A mid-sentence is a label
    if (word.length < 2 || /^[A-Z]{2}|^.+[A-Z]/.test(word) || ext || !/[aeiouy]/i.test(word)) continue;
    const vowel = /^[aeiou]/i.test(word);
    if (art.toLowerCase() === "a" && vowel && !SKIP_AFTER_A.test(word)) out.add(`${art} ${word}`);
    if (art.toLowerCase() === "an" && !vowel && !/^(h|u)/i.test(word) && !/^[fhlmnrsx](?=[-\d])/i.test(word)) out.add(`${art} ${word}`);
  }
  // a department put where a job title belongs ("How to earn more as a Sales"): a template filling "as a {label}"
  for (const m of s.matchAll(/(?:^|[^\w])((?:[Aa]s|[Bb]ecome|[Bb]ecoming)\s+an?\s+(?:Sales|Marketing|Finance|Accounting|Warehouse|Customer Service|Human Resources|Supply Chain|Operations|Logistics|Administration|Hospitality|Healthcare|Procurement|Retail|Construction|Education|Manufacturing|Banking|Insurance|Real Estate))(?=\s*$|\s*[.,:;!?|)\]–\u2014]|\s+-\s|\s+(?:in|at|on|for|with|across|and|or)\s)/g)) out.add(m[1]);
  // "Gen 1 devices", "Tier 1 suppliers": the 1 names a version or a rank, not a count
  for (const m of s.matchAll(/(?:^|[\s(])1 ([a-z]{3,}s)\b/g)) if (!PLURAL_OK.test(m[1]) && !/\b(gen|generation|tier|level|type|phase|step|stage|series|version|v|mark|mk|class|grade|zone|option|plan|part|chapter|round|day|week|month|year|top|no|number|section|category|group|team|page|room|gate|terminal|lane|block|building|floor|unit)\s*$/i.test(s.slice(Math.max(0, m.index - 24), m.index + 1))) out.add(`1 ${m[1]}`);
  return [...out];
}

const PROSE = "p,li,td,blockquote,dd";
export function parsePage(cheerio, url, m, html) {
  const $ = cheerio.load(html);
  const types = schemaTypes($);
  const robots = clean(($('meta[name="robots"]').attr("content") || "") + " " + ($('meta[name="googlebot"]').attr("content") || "") + " " + (m.xRobots || "")).toLowerCase();
  const canonicals = $('link[rel="canonical"]').map((_, e) => $(e).attr("href") || "").get();
  let canonical = null; try { canonical = canonicals[0] ? new URL(canonicals[0], m.finalUrl || url).href : null; } catch {}
  // JSON-LD
  let ldBad = 0, ldCount = 0, dateModified = null, datePublished = null, author = false, hasSearchAction = false, searchTarget = null, geo = null; const crumbs = [], faqQs = [], phones = new Set();
  const phoneKey = (s) => { const d = String(s || "").replace(/\D/g, ""); return d.length >= 8 ? d.slice(-8) : null; }; // last 8 digits: one number written two ways
  const walk = (o) => {
    if (Array.isArray(o)) return o.forEach(walk);
    if (!o || typeof o !== "object") return;
    const t = [].concat(o["@type"] || []);
    if (t.includes("BreadcrumbList") && Array.isArray(o.itemListElement)) for (const it of o.itemListElement) crumbs.push(clean(it?.name || it?.item?.name || ""));
    if (t.includes("SearchAction")) { hasSearchAction = true; searchTarget = searchTarget || (typeof o.target === "string" ? o.target : o.target?.urlTemplate) || null; }
    if (t.includes("Question") && o.name) faqQs.push(clean(String(o.name)));
    if (o.dateModified && !dateModified) dateModified = o.dateModified;
    if (o.datePublished && !datePublished) datePublished = o.datePublished;
    if (o.author) author = true;
    if (o.telephone) [].concat(o.telephone).forEach((x) => phoneKey(x) && phones.add(phoneKey(x)));
    if (o.geo && !geo && o.geo.latitude != null && o.geo.longitude != null) geo = [Number(o.geo.latitude), Number(o.geo.longitude)];
    Object.values(o).forEach(walk);
  };
  $('script[type="application/ld+json"]').each((_, e) => { ldCount++; try { walk(JSON.parse($(e).text())); } catch { ldBad++; } });
  // visible breadcrumb trail
  const bcEl = $('nav[aria-label*="readcrumb" i], [class*="breadcrumb" i], ol[itemtype*="BreadcrumbList"]').first();
  const crumbsVisible = bcEl.length ? bcEl.find("a, span, li").map((_, e) => clean($(e).clone().children().remove().end().text())).get().filter((t) => t && t.length < 120 && !/^[\/>›»·|]+$/.test(t)) : [];
  // headings, in document order, inside the main content (chrome removed)
  const root = mainRoot($);
  const rootClone = root.clone(); rootClone.find("nav,header,footer,script,style,noscript,template").remove();
  const outline = rootClone.find("h1,h2,h3,h4,h5,h6").map((_, e) => ({ lvl: Number(e.tagName[1]), t: clean($(e).text()) })).get();
  const h1s = $("body h1").map((_, e) => clean($(e).text())).get();
  // Internal links, each tagged with where it sits: chrome = nav/header/footer; prose = inside running text of the
  // main content; body = anything else outside chrome (cards, related blocks).
  const proseSet = new Set(root.find(PROSE.split(",").map((s) => s + " a[href]").join(",")).toArray());
  const host = bareHost(new URL(url).host.toLowerCase());
  const links = []; let external = 0;
  $("body a[href]").each((_, a) => {
    const raw = ($(a).attr("href") || "").trim();
    // a listing's own phone (a site-wide number in the header or footer is no signal)
    if (/^tel:/i.test(raw) && !$(a).closest("nav,footer,header").length) { const k = phoneKey(raw); if (k) phones.add(k); }
    if (!raw || /^(mailto|tel|javascript|data):/i.test(raw)) return;
    let h; try { h = new URL(raw, m.finalUrl || url); } catch { return; }
    if (!/^https?:$/.test(h.protocol) || h.pathname.startsWith("/cdn-cgi/")) return; // CDN email obfuscation and similar
    if (bareHost(h.host.toLowerCase()) !== host) { external++; return; }
    const $a = $(a);
    // A <header> inside <main> or <article> is the page's own hero, so its links are body links, not chrome.
    const hdr = $a.closest("header"), chromeHeader = hdr.length > 0 && !hdr.closest("main,article,[role=main]").length;
    const where = $a.closest("nav,footer").length || chromeHeader ? "chrome" : proseSet.has(a) && !$a.closest("aside").length ? "prose" : "body";
    links.push({ to: h.href, raw, id: idOf(h.href), frag: h.hash ? h.hash.slice(1) : "", text: clean($a.text()) || clean($a.attr("aria-label")) || clean($a.find("img").attr("alt")), where, rel: ($a.attr("rel") || "").toLowerCase() });
  });
  const ids = $("[id]").map((_, e) => $(e).attr("id")).get().concat($("a[name]").map((_, e) => $(e).attr("name")).get());
  const bodyText = clean(rootClone.clone().find("aside").remove().end().text());
  const visible = faqQs.length ? clean($("body").clone().find("script,style,noscript,template").remove().end().text()).toLowerCase() : "";
  const faqVisible = faqQs.filter((q) => visible.includes(q.toLowerCase().replace(/\s+/g, " "))).length;
  const imgs = rootClone.find("img");
  // Images in the main content, in order: the alt as written (null = no attribute), whether the size is reserved,
  // the loading attribute, and `top` when the image comes before the first <h2>, where a hero sits. 1x1 pixels skipped.
  const aboveH2 = new Set(); for (const e of rootClone.find("img,h2").toArray()) { if (e.tagName === "h2") break; aboveH2.add(e); }
  const images = imgs.toArray().map((e) => { const $i = $(e), st = ($i.attr("style") || "").toLowerCase(); return { src: clean($i.attr("src") || $i.attr("data-src") || ""), alt: $i.attr("alt") === undefined ? null : clean($i.attr("alt")), dims: (!!$i.attr("width") && !!$i.attr("height")) || (/(^|;)\s*width\s*:/.test(st) && /(^|;)\s*height\s*:/.test(st)) || /aspect-ratio\s*:/.test(st), loading: ($i.attr("loading") || "").toLowerCase(), top: aboveH2.has(e), px: $i.attr("width") === "1" && $i.attr("height") === "1" }; })
    .filter((i) => !i.px).slice(0, 60).map(({ px, ...i }) => i);
  // a heading that comes before the <h1> in source order (site chrome removed): a newsletter or sidebar title read first
  const ordered = $("body").clone(); ordered.find("nav,footer,script,style,noscript,template").remove(); ordered.find("header").filter((_, e) => !$(e).closest("main,article,[role=main]").length).remove();
  const hs = ordered.find("h1,h2,h3,h4,h5,h6").toArray(), firstH1 = hs.findIndex((e) => e.tagName === "h1");
  const headBeforeH1 = firstH1 > 0 ? `h${hs[0].tagName[1]} "${clean($(hs[0]).text()).slice(0, 80)}"` : "";
  // a date a reader can see: a <time> element, or "Updated/Published ... <date>" near the top of the content
  const dateVisible = root.find("time").length > 0 || /\b(updated|published|reviewed|posted|last modified)\b[^.]{0,40}?\b(20\d\d|\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4})/i.test(bodyText.slice(0, 3000));
  const title = clean(($("head title").first().length ? $("head title") : $("title")).first().text()), desc = clean($('meta[name="description"]').attr("content"));
  // body text block by block: cheerio's text() runs adjacent cells together
  const blocks = rootClone.find("p,li,td,th,dd,dt,blockquote,figcaption,caption").map((_, e) => clean($(e).text())).get().join(" | ");
  const slips = [...new Set([[title, "title"], [desc, "description"], ...h1s.map((t) => [t, "h1"]), ...outline.filter((h) => h.lvl > 1).map((h) => [h.t, `h${h.lvl}`]), [blocks, "body"]]
    .flatMap(([t, where]) => grammarSlips(t).map((s) => `${where}: ${s}`)))].slice(0, 12);
  return {
    url, finalUrl: m.finalUrl || url, status: m.status, lastmod: m.lastmod || null, kind: kindOf(url, types), path: pathOf(url),
    seg: pathOf(url).split("/")[1] || "", depth: pathOf(url).split("/").filter(Boolean).length,
    robots, indexable: !/\bnoindex\b|\bnone\b/.test(robots),
    titleCount: $("head title").length, title,
    descCount: $('meta[name="description"]').length, desc,
    ogTitle: clean($('meta[property="og:title"]').attr("content")), ogDesc: clean($('meta[property="og:description"]').attr("content")),
    ogImage: clean($('meta[property="og:image"]').attr("content")), ogUrl: clean($('meta[property="og:url"]').attr("content")),
    twitterCard: clean($('meta[name="twitter:card"]').attr("content")), viewport: clean($('meta[name="viewport"]').attr("content")),
    lang: clean($("html").attr("lang")), canonicals, canonical,
    h1s, outline, emptyHeadings: $("body").find("h1,h2,h3,h4,h5,h6").filter((_, e) => !clean($(e).text()) && !$(e).find("img[alt]").length).length,
    ld: { count: ldCount, bad: ldBad, types, crumbs: crumbs.filter(Boolean), dateModified, datePublished, author, geo, hasSearchAction, searchTarget, faqQs: faqQs.length, faqVisible },
    crumbsVisible, links, external, ids, phones: [...phones], headBeforeH1, dateVisible, slips,
    words: bodyText ? bodyText.split(" ").length : 0,
    imgs: imgs.length, noAlt: imgs.filter((_, i) => $(i).attr("alt") === undefined).length, images,
    questionHeads: outline.filter((h) => h.lvl === 2 && /\?\s*$/.test(h.t)).length,
  };
}

// The parse cache: each page is parsed once per crawl and kept in <dir>/parsed/. A page is reused while its HTML file
// and manifest fields are unchanged, under the same parsing code and cheerio version. SEO_PARSE_CACHE=0 turns it off.
const HERE = path.dirname(fileURLToPath(import.meta.url));
const sha = (s) => crypto.createHash("sha1").update(s).digest("hex");
const CACHING = process.env.SEO_PARSE_CACHE !== "0";
let _code;
export const codeKey = () => (_code ??= sha([fs.readFileSync(path.join(HERE, "common.mjs"), "utf8"), fs.readFileSync(path.join(HERE, "lib.mjs"), "utf8"), cheerioVersion()].join("\n")));
export const fileKey = (dir, m) => { try { const st = fs.statSync(path.join(dir, "cache", m.file)); return `${m.file}|${st.size}|${st.mtimeMs}`; } catch { return null; } };
// NDJSON: a header line, then one [url, key, value] line per page, read line by line so a large site stays in memory limits
export function readCache(file, header) {
  const out = new Map(); let buf; try { buf = fs.readFileSync(file); } catch { return out; }
  let s = buf.indexOf(10); if (s < 0) return out;
  try { if (buf.toString("utf8", 0, s) !== JSON.stringify(header)) return out; } catch { return out; }
  for (let i = buf.indexOf(10, ++s); i !== -1; s = i + 1, i = buf.indexOf(10, s)) { try { const [u, k, v] = JSON.parse(buf.toString("utf8", s, i)); out.set(u, [k, v]); } catch {} }
  return out;
}
export function writeCache(file, header, entries) {
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const fd = fs.openSync(tmp, "w"); let chunk = [JSON.stringify(header)];
    for (const [u, [k, v]] of entries) { chunk.push(JSON.stringify([u, k, v])); if (chunk.length >= 500) { fs.writeSync(fd, chunk.join("\n") + "\n"); chunk = []; } }
    fs.writeSync(fd, chunk.length ? chunk.join("\n") + "\n" : ""); fs.closeSync(fd);
    fs.renameSync(tmp, file); return true;
  } catch {}
  try { fs.rmSync(tmp, { force: true }); } catch {}
  return false;
}
const cfgKey = (cfg) => sha(JSON.stringify(cfg ? [cfg.content ?? null, cfg.compare ?? null, cfg.families ?? null, cfg.rootFamilyPattern ?? null] : null));

// Load and parse the scope once. bodies() is lazy: main-content text with site boilerplate removed, for duplication.
export function loadSite(target) {
  const origin = target.startsWith("http") ? target.replace(/\/$/, "") : `https://${target}`;
  const host = new URL(origin).host, dir = dataDir(host);
  if (!fs.existsSync(path.join(dir, "cache", "manifest.json"))) throw new Error(`no crawl cache for ${host}. Run: node ${path.join(HERE, "crawl.mjs")} ${origin} --sample 50`);
  const cheerio = loadCheerio(), SC = loadScope(dir), cfg = siteConfig(host);
  const pf = path.join(dir, "parsed", "pages.ndjson"), ph = { v: 1, code: CACHING ? codeKey() : null, cfg: cfgKey(cfg) };
  const cache = CACHING ? readCache(pf, ph) : new Map(); let fresh = 0;
  const recKey = (m) => { const f = fileKey(dir, m); return f && sha(`${f}|${JSON.stringify([m.status, m.finalUrl, m.lastmod, m.xRobots])}`); };
  const pages = [];
  for (const url of SC.urls) {
    const m = SC.manifest[url], k = CACHING ? recKey(m) : null, hit = k && cache.get(url);
    if (hit && hit[0] === k) { pages.push(hit[1]); continue; }
    try { const p = parsePage(cheerio, url, m, fs.readFileSync(path.join(dir, "cache", m.file), "utf8")); pages.push(p); fresh++; if (k) cache.set(url, [k, p]); } catch (e) { console.error(`parse failed ${url}: ${e.message}`); }
  }
  if (CACHING) { let gone = 0; for (const u of cache.keys()) if (!SC.manifest[u]?.file) { cache.delete(u); gone++; } if (fresh || gone) writeCache(pf, ph, cache); }
  // every OK page in the cache, in scope or not, is a known link target (a sibling outside a sample is still real)
  const known = new Map();
  for (const [u, m] of Object.entries(SC.manifest)) { const id = idOf(u); if (id && !known.has(id)) known.set(id, { url: u, ...m }); }
  const byId = new Map(pages.map((p) => [idOf(p.url), p]));
  let _bodies = null;
  const bodies = () => {
    if (_bodies) return _bodies;
    const bf = path.join(dir, "parsed", "blocks.ndjson"), bh = { v: 1, code: CACHING ? codeKey() : null };
    const bc = CACHING ? readCache(bf, bh) : new Map(); let made = 0;
    const ex = pages.map((p) => {
      const m = SC.manifest[p.url], k = CACHING ? fileKey(dir, m) : null, hit = k && bc.get(p.url);
      if (hit && hit[0] === k) return { p, ex: { blocks: hit[1].map(([tag, t]) => ({ tag, t })) } };
      const e = extractBlocks(cheerio, p.url, fs.readFileSync(path.join(dir, "cache", m.file), "utf8")); made++;
      if (k) bc.set(p.url, [k, e.blocks.map((b) => [b.tag, b.t])]);
      return { p, ex: e };
    });
    if (CACHING) { let gone = 0; for (const u of bc.keys()) if (!SC.manifest[u]?.file) { bc.delete(u); gone++; } if (made || gone) writeCache(bf, bh, bc); }
    const boiler = findBoilerplate(ex);
    _bodies = new Map(ex.map(({ p, ex }) => [p.url, ex.blocks.filter((b) => !/^h\d$/.test(b.tag) && !boiler.has(b.t)).map((b) => b.t).join(" ").toLowerCase()]));
    return _bodies;
  };
  const byUrl = new Map(pages.map((p) => [p.url, p]));
  // every URL in the sitemap, as saved by the sitemap check (null until it has run)
  let _sm;
  const sitemapIds = () => { if (_sm !== undefined) return _sm; const f = path.join(dir, "sitemap-check.json"); _sm = fs.existsSync(f) ? new Set(JSON.parse(fs.readFileSync(f, "utf8")).entries.map((e) => idOf(e.url))) : null; return _sm; };
  return { origin, host, dir, cfg, SC, pages, known, byId, byUrl, cheerio, bodies, sitemapIds, sampled: !!SC.scope?.sampled, parsed: { fresh, cached: pages.length - fresh } };
}

// One rule result. `items` keeps every offender (agents verify from these).
export function rule(id, level, title, offenders, of, detail = () => "") {
  const items = offenders.map((x) => ({ url: x.url, detail: detail(x) || x.detail || "" }));
  return { id, level, title, count: items.length, of, items };
}

// Site-wide URL form: the shape most canonicals use. Canonical, internal hrefs and redirects must agree on it (R2).
export function dominantForm(pages) {
  const c = { https: 0, www: 0, slash: 0, n: 0 };
  for (const p of pages) { if (!p.canonical || p.path === "/") continue; const f = formOf(p.canonical); c.n++; c.https += f.https; c.www += f.www; c.slash += f.slash; }
  if (!c.n) return null;
  return { https: c.https * 2 >= c.n, www: c.www * 2 >= c.n, slash: c.slash * 2 > c.n, basis: `${c.n} canonicals: ${c.slash} end in "/", ${c.www} use www, ${c.n - c.https} use http` };
}
export const offForm = (u, f) => { if (!f) return false; try { const x = formOf(u); const p = new URL(u).pathname; return x.https !== f.https || x.www !== f.www || (p !== "/" && !/\.[a-z0-9]{2,5}$/i.test(p) && x.slash !== f.slash); } catch { return false; } };

// Read a response body as text, gunzipping a .gz file that the server sent as raw bytes.
export async function bodyText(r) {
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf[0] === 0x1f && buf[1] === 0x8b) { try { return zlib.gunzipSync(buf).toString("utf8"); } catch {} }
  return buf.toString("utf8");
}

// Polite fetch for what the crawl does not store (robots.txt, the sitemap, HEAD checks). One lane per host:
// a host gets one request at a time, each after its delay.
const lanes = new Map();
export async function politeGet(u, { method = "GET", delay = 2000 } = {}) {
  let lane = ""; try { lane = bareHost(new URL(u).host.toLowerCase()); } catch {}
  const before = lanes.get(lane) || Promise.resolve(); let done;
  const mine = new Promise((r) => (done = r)); lanes.set(lane, mine);
  await before;
  try {
    await sleep(delay);
    try { const r = await fetch(u, { method, headers: { "User-Agent": UA }, redirect: "manual", signal: AbortSignal.timeout(30000) }); return { status: r.status, location: r.headers.get("location"), text: method === "GET" ? await bodyText(r) : "" }; }
    catch (e) { return { status: 0, error: e.message, text: "" }; }
  } finally { done(); if (lanes.get(lane) === mine) lanes.delete(lane); }
}

// robots.txt, read the way Google reads it. Crawl-delay is kept so the crawler can honour it.
export function parseRobots(txt) {
  const groups = []; let cur = null, lastWasUA = false; const sitemaps = [];
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim(); if (!line) continue;
    const [k, ...rest] = line.split(":"); const key = k.trim().toLowerCase(), val = rest.join(":").trim();
    if (key === "sitemap") { sitemaps.push(val); continue; }
    if (key === "user-agent") { if (!lastWasUA || !cur) { cur = { agents: [], rules: [] }; groups.push(cur); } cur.agents.push(val.toLowerCase()); lastWasUA = true; continue; }
    lastWasUA = false;
    if (cur && (key === "allow" || key === "disallow")) cur.rules.push({ allow: key === "allow", path: val });
    if (cur && key === "crawl-delay" && Number(val) > 0) cur.crawlDelay = Number(val);
  }
  return { groups, sitemaps };
}
const groupFor = (robots, agent) => { const a = agent.toLowerCase(); return robots.groups.find((x) => x.agents.some((n) => n !== "*" && a.startsWith(n))) || robots.groups.find((x) => x.agents.includes("*")); };
// Google's matching: the most specific group for the agent, else "*"; within it the longest matching rule wins, allow on a tie.
export function allowed(robots, agent, p) {
  const g = groupFor(robots, agent);
  if (!g) return true;
  const rx = (pat) => new RegExp("^" + pat.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
  let best = null;
  for (const r of g.rules) { if (!r.path) continue; if (rx(r.path).test(p) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r; }
  return !best || best.allow;
}
export const crawlDelay = (robots, agent) => groupFor(robots, agent)?.crawlDelay || 0;
