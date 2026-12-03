// Shared helpers for the crawl and the checks. Crawl data lives outside any repo, in
// ${SEO_CHECK_DATA:-~/.cache/seo-check}/<host>/, so a session restart or a clean checkout cannot wipe it.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url)); // a URL pathname breaks on Windows; this does not

export const DATA_ROOT = process.env.SEO_CHECK_DATA || path.join(os.homedir(), ".cache", "seo-check");
export const bareHost = (h) => h.replace(/^www\./, "");
export const dataDir = (host) => { const d = path.join(DATA_ROOT, bareHost(host)); fs.mkdirSync(path.join(d, "cache"), { recursive: true }); return d; };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const UA = "Mozilla/5.0 (compatible; SeoCheck/1.0; owner-run audit)";
export const UA_TOKEN = "SeoCheck"; // the name robots.txt groups are matched against

// The pages a run is about: the URLs crawl.mjs selected on its last run (scope.json `urls`), never "everything in
// the cache". The cache keeps pages from earlier runs with other samples, and counting those would misstate the scope.
export function loadScope(dir) {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, "cache", "manifest.json"), "utf8"));
  const scope = fs.existsSync(path.join(dir, "scope.json")) ? JSON.parse(fs.readFileSync(path.join(dir, "scope.json"), "utf8")) : {};
  const okInCache = (u) => manifest[u]?.ok && manifest[u].file;
  const urls = (Array.isArray(scope.urls) ? scope.urls : Object.keys(manifest)).filter(okInCache);
  const source = scope.discovered ? `no sitemap found: ${scope.urls?.length ?? 0} pages found by following links from the home page` : `${scope.sitemapUrls ?? "?"} sitemap URLs, ${scope.sampled ? `SAMPLE of ${scope.urls?.length ?? 0} selected` : `all ${scope.urls?.length ?? 0} selected`}`;
  const failed = (scope.urls || []).filter((u) => manifest[u] && !manifest[u].ok).length;
  const missing = (scope.urls || []).filter((u) => !manifest[u]).length;
  const parts = [`${source} on ${String(scope.at || "?").slice(0, 10)}`, `${urls.length} fetched OK`];
  if (scope.robotsSkipped) parts.push(`${scope.robotsSkipped} skipped because robots.txt disallows them`);
  if (failed) parts.push(`${failed} failed to fetch`);
  if (missing) parts.push(`${missing} NOT IN CACHE (crawl again)`);
  return { manifest, scope, urls, line: parts.join(", ") };
}

// cheerio: installed next to these scripts by install.sh (npm ci). CHEERIO_FROM points at another project that has it.
let cheerioMain = null;
export function loadCheerio() {
  const roots = [process.env.CHEERIO_FROM, HERE, process.cwd()].filter(Boolean);
  for (const r of roots) { try { const req = createRequire(path.join(r, "package.json")), m = req("cheerio"); try { cheerioMain = req.resolve("cheerio"); } catch {} return m; } catch {} }
  throw new Error(`cheerio not found. Run: npm ci --prefix "${HERE}"   (or set CHEERIO_FROM=/path/to/a/project/with/cheerio)`);
}
// part of the parse cache key: another cheerio version may read the same HTML differently
export function cheerioVersion() {
  if (!cheerioMain) return "unknown";
  const i = cheerioMain.lastIndexOf(`node_modules${path.sep}cheerio${path.sep}`);
  try { return JSON.parse(fs.readFileSync(path.join(cheerioMain.slice(0, i + `node_modules${path.sep}cheerio`.length), "package.json"), "utf8")).version || "unknown"; } catch { return "unknown"; }
}

// Optional per-site config: seo.config.json in the working directory or a parent (up to the git root).
// Keys: host, content (article folders), compare, families (generated page folders), rootFamilyPattern.
// When found, it is copied to <data dir>/site.json so runs from any directory see it.
export const SITE_CONFIG_FILE = "seo.config.json";
function findRepoConfig(start) {
  let dir = start;
  for (let i = 0; i < 12; i++) {
    const f = path.join(dir, SITE_CONFIG_FILE);
    if (fs.existsSync(f)) { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { throw new Error(`${f}: ${e.message}`); } }
    if (fs.existsSync(path.join(dir, ".git"))) break;
    const up = path.dirname(dir); if (up === dir) break; dir = up;
  }
  return null;
}
const cfgCache = new Map();
export function siteConfig(host) {
  const h = bareHost(host);
  if (cfgCache.has(h)) return cfgCache.get(h);
  let cfg = null;
  const local = findRepoConfig(process.cwd());
  if (local?.host && bareHost(String(local.host).replace(/^https?:\/\//, "").split("/")[0]) === h) {
    cfg = local;
    try { fs.mkdirSync(path.join(DATA_ROOT, h), { recursive: true }); fs.writeFileSync(path.join(DATA_ROOT, h, "site.json"), JSON.stringify(cfg, null, 1)); } catch {}
  } else {
    try { cfg = JSON.parse(fs.readFileSync(path.join(DATA_ROOT, h, "site.json"), "utf8")); } catch {}
  }
  cfgCache.set(h, cfg);
  return cfg;
}

const clean = (s) => (s || "").replace(/\s+/g, " ").trim();
const DEFAULT_CONTENT = ["learn", "guides", "answers", "blog", "resources", "articles", "insights", "news"];
const DEFAULT_COMPARE = ["compare", "vs", "alternatives"];
// Sites with no config also keep articles under a parent folder or in another language, so any folder above the
// slug that names one counts.
const CONTENT_WORDS = new Set([...DEFAULT_CONTENT, "blogs", "guide", "article", "magazine", "magazin", "ratgeber", "tipps", "wiki", "tips", "advice", "journal", "stories", "knowledge", "artikel", "conseils", "actualites", "consejos", "noticias", "articulos", "nieuws", "notizie", "guida", "guias", "posts", "essays"]);
// kinds: home | hub | article | compare | faq | family (generated pSEO page) | legal | other
export function pageKind(url) {
  const u = new URL(url), cfg = siteConfig(u.host), p = u.pathname, seg = p.split("/")[1], deep = p.split("/").filter(Boolean).length > 1;
  if (p === "/") return "home";
  if (["terms", "privacy", "legal", "cookies"].includes(seg)) return "legal";
  if ((cfg?.compare ?? DEFAULT_COMPARE).includes(seg)) return deep ? "compare" : "hub";
  if (seg === "faq" && (cfg?.content ?? ["faq"]).includes("faq")) return deep ? "faq" : "hub";
  if ((cfg?.content ?? DEFAULT_CONTENT).includes(seg)) return deep ? "article" : "hub";
  if (!cfg?.content) {
    const segs = p.split("/").filter(Boolean).map((s) => { try { return decodeURIComponent(s).toLowerCase(); } catch { return s.toLowerCase(); } });
    if (segs.slice(0, -1).some((s) => s.split("-").some((w) => CONTENT_WORDS.has(w)))) return "article";
    if (CONTENT_WORDS.has(segs[segs.length - 1])) return "hub";
  }
  if ((cfg?.families ?? []).includes(seg)) return deep ? "family" : "hub";
  if (cfg?.rootFamilyPattern && !deep && new RegExp(cfg.rootFamilyPattern).test(seg)) return "family";
  return "other";
}
export const EDITORIAL = ["article", "compare", "faq"];
const ARTICLE_SCHEMA = /^(Article|BlogPosting|NewsArticle|TechArticle|QAPage)$/;
export function schemaTypes($) {
  const types = new Set();
  const walk = (o) => { if (Array.isArray(o)) return o.forEach(walk); if (o && typeof o === "object") { if (o["@type"]) [].concat(o["@type"]).forEach((t) => types.add(String(t))); Object.values(o).forEach(walk); } };
  $('script[type="application/ld+json"]').each((_, e) => { try { walk(JSON.parse($(e).text())); } catch {} });
  return [...types];
}
// A configured site is typed by its config alone (product pages often carry Article schema). A site with no
// config falls back to "its own schema says it is an article".
export const kindOf = (url, types) => { const k = pageKind(url); return k === "other" && !siteConfig(new URL(url).host) && types.some((t) => ARTICLE_SCHEMA.test(t)) ? "article" : k; };

// The element that holds the main content. Many sites use <article> for cards inside <main>, so prefer <main>
// and narrow to an <article> only when there is exactly one and it carries most of the text.
export function mainRoot($) {
  const len = (el) => el.text().replace(/\s+/g, " ").trim().length;
  const main = $("main").first(), arts = (main.length ? main : $("body")).find("article");
  if (arts.length === 1 && len(arts.first()) >= 0.6 * len(main.length ? main : $("body"))) return arts.first();
  return main.length ? main : $("body");
}

// An in-page link: "#id", or a URL that resolves to this same document plus a fragment.
export function isInPageLink(href, url) {
  if (!href) return false;
  if (href.startsWith("#")) return true;
  try { const h = new URL(href, url), u = new URL(url); return !!h.hash && h.origin === u.origin && h.pathname.replace(/\/$/, "") === u.pathname.replace(/\/$/, ""); } catch { return false; }
}
// A table of contents restates the page's headings; left in, it reads as the page's opening text.
export function dropTocLists($, url) {
  let n = 0;
  $("ul,ol").each((_, list) => {
    const items = $(list).children("li");
    if (!items.length) return;
    const allLinks = items.toArray().every((li) => {
      const c = $(li).clone(), anchors = c.find("a[href]");
      if (!anchors.length || anchors.toArray().some((a) => !isInPageLink($(a).attr("href"), url))) return false;
      anchors.remove();
      return !/\p{L}/u.test(c.text());
    });
    if (allLinks) { $(list).remove(); n++; }
  });
  return n;
}
// <aside> is page furniture, except one the author labels as the answer or summary.
const ANSWER_LABEL = /answer|summary|takeaway|tl;?dr/i;
export function isAnswerAside($, el) {
  const a = $(el), ids = (a.attr("aria-labelledby") || "").split(/\s+/).filter(Boolean);
  const label = [a.attr("aria-label") || "", ...ids.map((id) => $(`[id="${id}"]`).first().text())].join(" ");
  if (!ANSWER_LABEL.test(label)) return false;
  const all = clean(a.text()).length, linked = clean(a.find("a").text()).length;
  return all > 0 && linked / all < 0.5;
}

// Ordered text blocks of the main content, with navigation, footers, forms, sidebars and tables of contents removed.
export function extractBlocks(cheerio, url, html) {
  const $ = cheerio.load(html);
  const types = schemaTypes($);
  $("aside").each((_, el) => { if (isAnswerAside($, el)) $(el).attr("data-judge-answer", ""); });
  $("script,style,noscript,svg,iframe,template,nav,footer,header,aside:not([data-judge-answer]),form,[aria-hidden=true]").remove();
  dropTocLists($, url);
  const root = mainRoot($);
  const blocks = [];
  root.find("h1,h2,h3,h4,p,li,td,th,blockquote,dt,dd,figcaption").each((_, el) => {
    const tag = el.tagName.toLowerCase();
    if ($(el).find("p,li").length && !/^h\d$/.test(tag)) return;
    const t = clean($(el).text());
    if (t) blocks.push({ tag, t });
  });
  return { kind: kindOf(url, types), blocks };
}

// Site boilerplate: any block on more than 15% of pages (and at least 5). Found by counting, never hand-listed.
export function findBoilerplate(pages) {
  const freq = new Map();
  for (const p of pages) for (const t of new Set(p.ex.blocks.map((b) => b.t).filter((t) => t.length > 25))) freq.set(t, (freq.get(t) || 0) + 1);
  return new Map([...freq].filter(([, n]) => n / pages.length > 0.15 && n >= 5));
}
