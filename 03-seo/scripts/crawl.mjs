#!/usr/bin/env node
// Polite, cache-first crawl: the sitemap (or links from the home page), one request every 2 s or slower, robots.txt obeyed.
//   node crawl.mjs https://example.com [--sample 50] [--full] [--delay 3000] [--refetch] [--select-only]
// scope.json records the URLs selected this run; the checks read only those.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { dataDir, sleep, UA, UA_TOKEN, loadCheerio, bareHost } from "./lib.mjs";
import { bodyText, parseRobots, allowed, crawlDelay } from "./common.mjs";

const args = process.argv.slice(2);
const target = args.find((a) => !a.startsWith("--") && !/^\d+$/.test(a));
if (!target) { console.error("usage: crawl.mjs <https://site> [--sample N] [--full] [--delay ms] [--refetch] [--select-only]"); process.exit(2); }
const origin = new URL(target.startsWith("http") ? target : `https://${target}`).origin;
const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? Number(args[i + 1]) : d; };
const FULL = args.includes("--full"), REFETCH = args.includes("--refetch");
const SAMPLE = FULL ? 0 : arg("--sample", 100), MAX_DELAY = 30000, SLOW_MS = 3000;
let BASE_DELAY = Math.max(2000, arg("--delay", 2000) || 2000); // never faster than one request every 2 s
const DIR = dataDir(new URL(origin).host), CACHE = path.join(DIR, "cache"), MANIFEST = path.join(CACHE, "manifest.json");
const manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, "utf8")) : {};
const save = () => fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1));
const keyOf = (u) => crypto.createHash("sha1").update(u).digest("hex").slice(0, 16);
const get = (u, headers = {}) => fetch(u, { headers: { "User-Agent": UA, ...headers }, redirect: "follow", signal: AbortSignal.timeout(45000) });
const sameSite = (u) => { try { return bareHost(new URL(u).host) === bareHost(new URL(origin).host); } catch { return false; } };

// robots.txt first: it names the sitemaps, the paths to leave alone and any crawl delay
let robots = { groups: [], sitemaps: [] };
try { const r = await get(`${origin}/robots.txt`); if (r.ok) robots = parseRobots(await r.text()); } catch {}
const cd = crawlDelay(robots, UA_TOKEN);
if (cd * 1000 > BASE_DELAY) { BASE_DELAY = Math.min(MAX_DELAY, cd * 1000); console.log(`robots.txt asks for Crawl-delay ${cd}: pacing at ${BASE_DELAY} ms`); }
const mayFetch = (u) => { try { return allowed(robots, UA_TOKEN, new URL(u).pathname); } catch { return false; } };
await sleep(BASE_DELAY);

async function sitemapEntries(u, depth = 0, seen = new Set()) {
  if (seen.has(u) || seen.size > 200) return []; seen.add(u);
  let xml = "";
  try { const r = await get(u); if (!r.ok) return []; xml = await bodyText(r); } catch { return []; }
  if (/<sitemapindex/i.test(xml) && depth < 2) {
    const out = [];
    for (const m of xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)) { await sleep(BASE_DELAY); out.push(...(await sitemapEntries(m[1].replace(/&amp;/g, "&"), depth + 1, seen))); }
    return out;
  }
  return [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => ({ url: m[1].match(/<loc>\s*([^<]+?)\s*<\/loc>/)?.[1]?.replace(/&amp;/g, "&"), lastmod: m[1].match(/<lastmod>\s*([^<]+?)\s*<\/lastmod>/)?.[1] || null })).filter((e) => e.url);
}
let all = [], sitemapUsed = null;
for (const u of [...new Set([...robots.sitemaps, `${origin}/sitemap.xml`, `${origin}/sitemap_index.xml`, `${origin}/sitemap-index.xml`])]) {
  all = await sitemapEntries(u);
  if (all.length) { sitemapUsed = u; break; }
  await sleep(BASE_DELAY);
}
// one entry per URL, on this site only
{ const seen = new Set(); all = all.filter((e) => sameSite(e.url) && !seen.has(e.url) && seen.add(e.url)); }
const blocked = all.filter((e) => !mayFetch(e.url));
let entries = all.filter((e) => mayFetch(e.url));
const discovered = !all.length;
console.log(discovered ? "no sitemap found: following links from the home page instead" : `sitemap ${sitemapUsed}: ${all.length} URLs${blocked.length ? `, ${blocked.length} disallowed by robots.txt (skipped)` : ""}`);

// Sample: round-robin across first path segments so one large section cannot crowd out the rest, home page first.
if (SAMPLE && entries.length > SAMPLE) {
  const isHome = (e) => { try { return new URL(e.url).pathname === "/"; } catch { return false; } };
  const home = entries.filter(isHome).slice(0, 1), rest = entries.filter((e) => !isHome(e));
  const groups = new Map();
  for (const e of rest) { const k = new URL(e.url).pathname.split("/")[1] || "/"; (groups.get(k) || groups.set(k, []).get(k)).push(e); }
  // Many one- or two-page sections would otherwise fill the whole sample: pool them into one group.
  const pooled = [], lists = [];
  for (const l of groups.values()) (l.length <= 2 ? pooled.push(...l) : lists.push(l));
  if (pooled.length) lists.push(pooled);
  const picked = [...home];
  for (let i = 0; picked.length < SAMPLE && lists.some((l) => l[i]); i++) for (const l of lists) if (l[i] && picked.length < SAMPLE) picked.push(l[i]);
  entries = picked;
}

let delay = BASE_DELAY, fetched = 0, skipped = 0, notModified = 0, failed = 0; const t0 = Date.now();
async function fetchOne(url, lastmod, n, total) {
  const prev = manifest[url], file = path.join(CACHE, keyOf(url) + ".html");
  // Reuse only a copy fetched after the lastmod day ended: sitemaps date by day, so a page can change again that day.
  const seenDay = [prev?.fetchedAt, prev?.checkedAt].filter(Boolean).sort().at(-1)?.slice(0, 10) || "", modDay = (lastmod || "").slice(0, 10);
  const settled = !REFETCH && (!modDay || (seenDay && seenDay > modDay));
  if (prev?.ok && prev.lastmod === lastmod && settled && fs.existsSync(file)) { skipped++; return { reused: true, html: null }; }
  const cond = {}; if (prev?.etag) cond["If-None-Match"] = prev.etag; if (prev?.lastModified) cond["If-Modified-Since"] = prev.lastModified;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const s = Date.now();
    try {
      const res = await get(url, { Accept: "text/html,application/xhtml+xml", ...cond }); const ms = Date.now() - s;
      if (res.status === 304) { manifest[url] = { ...prev, lastmod, checkedAt: new Date().toISOString() }; notModified++; }
      else if (res.status === 429 || res.status >= 500) { delay = Math.min(MAX_DELAY, Math.max(delay * 2, Number(res.headers.get("retry-after")) * 1000 || 0)); console.log(`[${n}/${total}] ${res.status} ${url} -> backing off to ${delay} ms`); await sleep(delay); continue; }
      else {
        const html = await res.text(); fs.writeFileSync(file, html);
        manifest[url] = { ok: res.ok && /html/i.test(res.headers.get("content-type") || "text/html"), status: res.status, finalUrl: res.url, lastmod, ms, bytes: html.length, etag: res.headers.get("etag"), lastModified: res.headers.get("last-modified"), xRobots: res.headers.get("x-robots-tag"), fetchedAt: new Date().toISOString(), file: keyOf(url) + ".html" };
        fetched++; if (!res.ok) failed++;
      }
      delay = ms > SLOW_MS ? Math.min(MAX_DELAY, Math.round(delay * 1.5)) : Math.max(BASE_DELAY, Math.round(delay * 0.9));
      if (n % 10 === 0 || n === total) console.log(`[${n}/${total}] ${ms} ms, next request in ${delay} ms`);
      save(); await sleep(delay);
      return { reused: false, html: manifest[url]?.ok ? fs.readFileSync(file, "utf8") : null, finalUrl: res.url };
    } catch (e) {
      delay = Math.min(MAX_DELAY, delay * 2); console.log(`[${n}/${total}] ERR ${e.message} ${url}`);
      if (attempt === 3) { manifest[url] = { ok: false, error: String(e.message), lastmod }; failed++; save(); }
      await sleep(delay);
    }
  }
  return { reused: false, html: null };
}

if (discovered) {
  // Breadth-first from the home page, same site only, robots.txt respected, up to the sample size.
  const cheerio = loadCheerio(), limit = SAMPLE || 500, queue = [`${origin}/`], seen = new Set(queue), picked = [];
  const SKIP = /\.(pdf|png|jpe?g|gif|webp|avif|svg|ico|css|js|json|xml|txt|zip|gz|mp4|mp3|woff2?)$/i;
  while (queue.length && picked.length < limit) {
    const url = queue.shift();
    if (!mayFetch(url)) continue;
    picked.push({ url, lastmod: null });
    const r = await fetchOne(url, null, picked.length, limit);
    const html = r.html ?? (manifest[url]?.ok && manifest[url].file ? fs.readFileSync(path.join(CACHE, manifest[url].file), "utf8") : null);
    if (!html) continue;
    const $ = cheerio.load(html);
    $("a[href]").each((_, a) => {
      let h; try { h = new URL($(a).attr("href"), manifest[url]?.finalUrl || url); } catch { return; }
      h.hash = ""; h.search = "";
      if (!/^https?:$/.test(h.protocol) || !sameSite(h.href) || SKIP.test(h.pathname)) return;
      if (!seen.has(h.href)) { seen.add(h.href); queue.push(h.href); }
    });
  }
  entries = picked;
}

const scope = { origin, sitemap: sitemapUsed, sitemapUrls: all.length, discovered, robotsSkipped: blocked.length, selected: entries.length, sampled: !discovered && !!SAMPLE && all.length - blocked.length > entries.length, at: new Date().toISOString(), urls: entries.map((e) => e.url) };
fs.writeFileSync(path.join(DIR, "scope.json"), JSON.stringify(scope, null, 1));
if (args.includes("--select-only")) {
  const uncached = entries.filter((e) => !(manifest[e.url]?.ok && fs.existsSync(path.join(CACHE, keyOf(e.url) + ".html")))).length;
  console.log(JSON.stringify({ dir: DIR, sitemapUrls: all.length, selected: entries.length, uncached, fetched: 0 }));
  process.exit(0);
}
if (!discovered) {
  const est = Math.round((entries.length * BASE_DELAY) / 60000);
  console.log(`crawling ${entries.length} page(s), one every ${BASE_DELAY / 1000} s${est ? ` (about ${est} min for pages not already cached)` : ""}`);
  for (let i = 0; i < entries.length; i++) await fetchOne(entries[i].url, entries[i].lastmod, i + 1, entries.length);
}
save();
const t = Object.values(manifest).map((m) => m.ms).filter(Boolean).sort((a, b) => a - b);
console.log(JSON.stringify({ dir: DIR, source: discovered ? "links" : "sitemap", sitemapUrls: all.length, selected: scope.selected, sampled: scope.sampled, fetched, reused: skipped, notModified, failed, minutes: +((Date.now() - t0) / 60000).toFixed(1), ...(fetched ? { p50ms: t[Math.floor(t.length / 2)], p95ms: t[Math.floor(t.length * 0.95)] } : {}) }));
