// Offline tests for the checks: real HTML through parsePage, no network.
//   npm test   (or: node --test test/rules.test.mjs)
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parsePage, idOf, grammarSlips, parseRobots, allowed, crawlDelay } from "../common.mjs";
import { loadCheerio } from "../lib.mjs";
import meta from "../checks/meta.mjs";
import links from "../checks/links.mjs";
import images from "../checks/images.mjs";
import headings from "../checks/headings.mjs";
import duplication from "../checks/duplication.mjs";
import structure from "../checks/structure.mjs";
import sitemap from "../checks/sitemap.mjs";
import canonical from "../checks/canonical.mjs";

const cheerio = loadCheerio();
const HOST = "example.com", O = `https://${HOST}`;

const article = (slug, { og = `${O}/card.png`, prose = [], cards = [], hero = [] } = {}) => `<!doctype html><html lang="en"><head>
<title>${slug} guide</title><meta name="description" content="About ${slug}.">
<meta property="og:image" content="${og}"><link rel="canonical" href="${O}/insights/${slug}/">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Article","headline":"${slug}"}</script></head>
<body><header class="site"><nav><a href="/">Home</a><a href="/insights/">Insights</a></nav></header>
<main><article><header class="hero"><h1>${slug} guide</h1>${hero.map((h) => `<a href="${h}">Start a trial</a>`).join("")}</header>
<div class="prose"><p>Some running text about ${slug}. ${prose.map((t) => `See <a href="/insights/${t}/">the ${t} guide</a> for more.`).join(" ")}</p></div>
<aside class="related">${cards.map((t) => `<a href="/insights/${t}/">${t}</a>`).join("")}</aside></article></main>
<footer><a href="/privacy/">Privacy</a></footer></body></html>`;

function siteOf(pages) {
  const parsed = pages.map(([u, html]) => parsePage(cheerio, u, { finalUrl: u, status: 200 }, html));
  const known = new Map(parsed.map((p) => [idOf(p.url), { url: p.url, ok: true, status: 200, finalUrl: p.url }]));
  return { host: HOST, pages: parsed, known, byId: new Map(parsed.map((p) => [idOf(p.url), p])), sitemapIds: () => null, sampled: false };
}
const fired = (r, id) => r.rules.find((x) => x.id === id);

test("M25 fires when 10+ articles, and at least half, share one og:image", async () => {
  const slugs = Array.from({ length: 12 }, (_, i) => `a${i}`);
  const site = siteOf(slugs.map((s, i) => [`${O}/insights/${s}/`, article(s, { og: i < 10 ? `${O}/card.png` : `${O}/og/${s}.png` })]));
  const m25 = fired(await meta(site), "M25");
  assert.equal(m25.count, 10);
  assert.equal(m25.of, 12);
  assert.match(m25.items[0].detail, /10 of 12 articles use https:\/\/example\.com\/card\.png/);
});

test("M25 stays quiet when articles have their own images, or there are fewer than 10", async () => {
  const own = siteOf(Array.from({ length: 12 }, (_, i) => [`${O}/insights/b${i}/`, article(`b${i}`, { og: `${O}/og/b${i}.png` })]));
  assert.equal(fired(await meta(own), "M25").count, 0);
  const few = siteOf(Array.from({ length: 6 }, (_, i) => [`${O}/insights/c${i}/`, article(`c${i}`)]));
  assert.equal(fired(await meta(few), "M25").count, 0);
});

test("L11 flags an article reached only through cards, and L3 does not (cards are body links)", async () => {
  const site = siteOf([
    [`${O}/insights/one/`, article("one", { prose: ["two"], cards: ["three"] })],
    [`${O}/insights/two/`, article("two", { prose: ["one"], cards: ["three"] })],
    [`${O}/insights/three/`, article("three", { prose: ["one", "two"] })],
  ]);
  const r = await links(site);
  assert.deepEqual(fired(r, "L11").items.map((i) => i.url), [`${O}/insights/three/`]);
  assert.equal(fired(r, "L3").items.some((i) => i.url === `${O}/insights/three/`), false);
});

test("L3: a link in a <header> inside <main> is a body link; the site header stays chrome", async () => {
  const p = parsePage(cheerio, `${O}/insights/x/`, { finalUrl: `${O}/insights/x/`, status: 200 }, article("x", { hero: ["/for-teams/sample/"] }));
  const where = (to) => p.links.find((l) => l.raw === to || l.to.endsWith(to))?.where;
  assert.equal(where("/for-teams/sample/"), "body");
  assert.equal(where("/insights/"), "chrome");
  assert.equal(where("/privacy/"), "chrome");
});

const page = ({ title = "A page", h1 = title, body = "<p>Some text.</p>", head = "", before = "", ld = null, robots = "" } = {}) => `<!doctype html><html lang="en"><head>
<title>${title}</title>${robots ? `<meta name="robots" content="${robots}">` : ""}${head}${ld ? `<script type="application/ld+json">${JSON.stringify(ld)}</script>` : ""}</head>
<body><header class="site"><nav><a href="/">Home</a></nav></header>${before}<main><h1>${h1}</h1>${body}</main><footer><a href="tel:+15125550000">Call</a></footer></body></html>`;
const words = (n, w = "word") => Array.from({ length: n }, (_, i) => `${w}${i % 50}`).join(" ");
const full = (pages) => { const s = siteOf(pages); s.origin = O; s.byUrl = new Map(s.pages.map((p) => [p.url, p])); s.bodies = () => new Map(s.pages.map((p) => [p.url, ""])); s.cfg = null; return s; };

test("grammarSlips: a/an before the wrong sound and '1 <plural>', not acronyms, u- words, labels or h- words", () => {
  assert.deepEqual(grammarSlips("Find a American coffee roaster in Austin"), ["a American"]);
  assert.deepEqual(grammarSlips("How to earn more as a Accountant. What a energy search looks like"), ["a Accountant", "a energy"]);
  assert.deepEqual(grammarSlips("1 studios in Austin"), ["1 studios"]);
  assert.deepEqual(grammarSlips("How to earn more as a Sales"), ["as a Sales"]);
  assert.deepEqual(grammarSlips("How to earn more as a Customer Service"), ["as a Customer Service"]);
  for (const ok of ["as a Sales Manager", "as a Customer Service Representative", "as a Finance team lead", "as a design choice", "it works as a Sales tool"]) assert.ok(!grammarSlips(ok).some((x) => x.startsWith("as ")), ok);
  for (const ok of ["an SEO tool for a USA road trip", "a user and an update", "an hour", "Plan A and Plan B", "an X-ray", "1 class", "a one-off fee", "a European coffee", "install an npm package", "Gen 1 devices", "Option 1 includes"]) assert.deepEqual(grammarSlips(ok), [], ok);
});

test("images: I1 no alt, I2 a file name for alt, I4 no size, I5 a lazy hero, I3 empty alt as the site-wide default", async () => {
  const site = full([
    [`${O}/a/`, page({ body: `<img src="/hero.jpg" loading="lazy" width="800" height="400" alt="A golden retriever being groomed"><img src="/b.jpg">` })],
    [`${O}/b/`, page({ body: `<img src="/IMG_1234.jpg" alt="IMG_1234.jpg" width="10" height="10">` })],
  ]);
  const r = await images(site);
  assert.deepEqual(fired(r, "I1").items.map((i) => i.url), [`${O}/a/`]);
  assert.deepEqual(fired(r, "I2").items.map((i) => i.url), [`${O}/b/`]);
  assert.deepEqual(fired(r, "I4").items.map((i) => i.url), [`${O}/a/`]);
  assert.deepEqual(fired(r, "I5").items.map((i) => i.url), [`${O}/a/`]);
  const decor = full(Array.from({ length: 4 }, (_, k) => [`${O}/d${k}/`, page({ body: `<img src="/x${k}.jpg" alt="" width="1" height="2"><img src="/y${k}.jpg" alt="" width="5" height="5"><img src="/z${k}.jpg" alt="" width="5" height="5">` })]));
  const i3 = fired(await images(decor), "I3");
  assert.equal(i3.level, "blocker"); assert.equal(i3.count, 4);
});

test("headings: H7 ignores stock H2s, H11 a second FAQ, H12 a heading before the H1, H13 only stock H2s", () => {
  const q = ["Which city fits?", "What should the headline promise?", "How long does it take?", "Can you work there?"].map((t) => `<h2>${t}</h2><p>${words(30)}</p>`).join("");
  const site = full([
    [`${O}/blog/q/`, page({ body: q + "<h2>Frequently asked questions</h2><h3>Is it free?</h3><h2>Related reading</h2>" })],
    [`${O}/blog/f/`, page({ body: `<h2>FAQ</h2><p>x</p><h2>Costs</h2><p>${words(20)}</p><h2>Frequently Asked Questions</h2>` })],
    [`${O}/salary/`, page({ before: `<aside><h2>Stay at the forefront of market</h2></aside>`, body: `<p>${words(200)}</p><h2>Subscribe to our newsletter</h2>` })],
  ]);
  const r = headings(site);
  assert.deepEqual(fired(r, "H7").items.map((i) => i.url), [`${O}/blog/q/`]);
  assert.deepEqual(fired(r, "H11").items.map((i) => i.url), [`${O}/blog/f/`]);
  assert.deepEqual(fired(r, "H12").items.map((i) => i.url), [`${O}/salary/`]);
  assert.deepEqual(fired(r, "H13").items.map((i) => i.url), [`${O}/salary/`]);
});

test("duplication: D7 finds a one-word title difference at any size, D8 a repeated template slip, D9 a shared phone", () => {
  const pages = Array.from({ length: 4500 }, (_, k) => [`${O}/x/p${k}/`, page({ title: `Service ${k} unique${k} words${k}` })]);
  pages.push([`${O}/repairs/screen-austin/`, page({ title: "Phone Screen Repair Austin", body: `<p>Find a American coffee roaster.</p><a href="tel:+1 512 412 3456">Call</a>` })]);
  pages.push([`${O}/repairs/screen-austin-city/`, page({ title: "Phone Screen Repair Austin City", body: `<p>Find a American coffee roaster.</p><a href="tel:5124123456">Call</a>` })]);
  const t = Date.now(), r = duplication(full(pages));
  assert.ok(Date.now() - t < 20000, "D7 stays fast at 4,500 titles");
  assert.ok(fired(r, "D7").items.some((i) => /Austin City/.test(i.detail)));
  assert.equal(fired(r, "D8").level, "warn"); assert.equal(fired(r, "D8").items.length, 2);
  assert.equal(fired(r, "D9").count, 2, "the footer number on every page is not a listing's phone");
});

test("duplication: D7 keeps brand words inside a title and drops the brand suffix; D9 skips a chain's branches 1 km+ apart", () => {
  const lb = (name, lat, tel) => page({ title: `${name} | Example`, body: `<a href="tel:${tel}">Call</a>`, ld: { "@type": "Dentist", name, telephone: tel, geo: { latitude: lat, longitude: -97.74 } } });
  const r = duplication(full([
    [`${O}/compare/example-vs-rival/`, page({ title: "Example vs Rival AI (2026): Price & Engines | Example" })],
    [`${O}/compare/other-vs-rival/`, page({ title: "Other vs Rival AI (2026): Price & Engines | Example" })],
    [`${O}/clinics/a/`, lb("Smile Dental North", 30.35, "+15125550001")],
    [`${O}/clinics/b/`, lb("Smile Dental South", 30.2, "+15125550001")],
    [`${O}/clinics/c/`, lb("Quick Care", 30.4, "+15125550002")],
    [`${O}/clinics/d/`, lb("Fast Care", 30.4001, "+15125550002")],
  ]));
  assert.equal(fired(r, "D7").count, 0, "Example vs Rival is not Other vs Rival");
  assert.equal(fired(r, "D9").count, 2);
  assert.match(fired(r, "D9").items[0].url, /clinics\/[cd]\//);
});

test("images: I5 skips a lazy listing thumbnail below the first <h2>", async () => {
  const r = await images(full([[`${O}/hub/`, page({ body: `<p>Intro.</p><h2>Listings</h2><img src="/listing.webp" loading="lazy" alt="Quick Care clinic front" width="5" height="5">` })]]));
  assert.equal(fired(r, "I5").count, 0);
});

test("links: L12 flags a slug turned into a title-case anchor, not the target's real title", async () => {
  const slug = "how-ai-is-changing-the-coffee-trade-in-2026-and-what-it-means-for-you";
  const site = siteOf([
    [`${O}/insights/one/`, article("one", { prose: [slug] }).replace(`>the ${slug} guide<`, `>How Ai Is Changing The Coffee Trade In 2026 And What It Means For You<`)],
    [`${O}/insights/${slug}/`, article(slug).replace(`<title>${slug} guide`, "<title>How AI is changing the coffee trade in 2026")],
    [`${O}/insights/two/`, article("two", { prose: ["one"] }).replace(">the one guide<", ">one guide<")],
  ]);
  assert.deepEqual(fired(await links(site), "L12").items.map((i) => i.url), [`${O}/insights/one/`]);
});

test("structure: S18 hub without spokes, S19 lowercase crumb, S20 JS-only page, S21/S22 home schema, S23/S24 author and dates, S27 soft 404", () => {
  const crumbs = (last) => ({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home" }, { "@type": "ListItem", position: 2, name: last }] });
  const site = full([
    [`${O}/`, page({ title: "Home", body: `<p>${words(80)}</p>`, ld: { "@type": "Organization", name: "X" } })],
    [`${O}/austin-rentals/`, page({ title: "Austin rentals", body: `<p>${words(80)}</p><a href="/austin-rentals/page/2/">2</a>` })],
    ...["a", "b", "c"].map((r) => [`${O}/austin-rentals/${r}/`, page({ title: `Austin ${r} Rental Snapshot`, body: `<p>${words(80)}</p>`, ld: crumbs(`the Austin ${r} Rental Snapshot`) })]),
    [`${O}/blog/post/`, page({ title: "A post", body: `<p>${words(80)}</p>`, ld: { "@type": "BlogPosting", headline: "A post" } })],
    [`${O}/blog/empty/`, page({ title: "Page not found", body: "<p>Sorry.</p>" })],
  ]);
  const r = structure(site);
  assert.deepEqual(fired(r, "S18").items.map((i) => i.url), [`${O}/austin-rentals/`]);
  assert.equal(fired(r, "S19").count, 3);
  assert.deepEqual(fired(r, "S20").items.map((i) => i.url), [`${O}/blog/empty/`]);
  assert.equal(fired(r, "S21").count, 1); assert.equal(fired(r, "S22").count, 0);
  assert.deepEqual(fired(r, "S23").items.map((i) => i.url), [`${O}/blog/post/`]);
  assert.ok(fired(r, "S24").items.some((i) => i.url === `${O}/blog/post/`));
  assert.deepEqual(fired(r, "S27").items.map((i) => i.url), [`${O}/blog/empty/`]);
});

test("sitemap: SM20 finds one shard stamped with a deploy day that the corpus-wide SM17 misses", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sm20-")), today = new Date().toISOString().slice(0, 10);
  const entries = [
    ...Array.from({ length: 30 }, (_, k) => ({ url: `${O}/jobs/r${k}/`, lastmod: "2026-09-12", file: `${O}/sitemap-0.xml` })),
    ...Array.from({ length: 70 }, (_, k) => ({ url: `${O}/blog/p${k}/`, lastmod: `2026-0${1 + (k % 9)}-${String(1 + (k % 27)).padStart(2, "0")}`, file: `${O}/sitemap-1.xml` })),
  ];
  fs.writeFileSync(path.join(dir, "sitemap-check.json"), JSON.stringify({ at: today, robotsStatus: 200, robotsTxt: `User-agent: *\nAllow: /\nSitemap: ${O}/sitemap.xml`, files: [], entries }));
  try {
    const r = await sitemap({ ...full([[`${O}/`, page()]]), dir });
    assert.equal(fired(r, "SM17").count, 0);
    assert.equal(fired(r, "SM20").count, 1);
    assert.match(fired(r, "SM20").items[0].detail, /30 of 30 dated 2026-09-12/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("C9 and SM10: a bare host and its root slash are one address, a path that redirects still fires", async () => {
  const site = full([[`${O}/a/`, page()]]);
  site.pages = [
    parsePage(cheerio, O, { finalUrl: `${O}/`, status: 200 }, page()),
    parsePage(cheerio, `${O}/a`, { finalUrl: `${O}/a/`, status: 200 }, page()),
  ];
  assert.deepEqual(fired(await canonical(site), "C9").items.map((i) => i.url), [`${O}/a`]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sm10-")), today = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(path.join(dir, "sitemap-check.json"), JSON.stringify({ at: today, robotsStatus: 200, robotsTxt: `User-agent: *\nAllow: /\nSitemap: ${O}/sitemap.xml`, files: [], entries: [{ url: O }, { url: `${O}/a` }] }));
  try {
    const r = await sitemap({ ...site, dir });
    assert.deepEqual(fired(r, "SM10").items.map((i) => i.url), [`${O}/a`]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("robots.txt: longest rule wins, allow on a tie, and Crawl-delay is read for the matching group", () => {
  const r = parseRobots("User-agent: *\nDisallow: /private\nAllow: /private/open\nCrawl-delay: 5\n\nUser-agent: GPTBot\nDisallow: /\nSitemap: https://example.com/sitemap.xml");
  assert.equal(allowed(r, "SeoCheck", "/private/x"), false);
  assert.equal(allowed(r, "SeoCheck", "/private/open/y"), true);
  assert.equal(allowed(r, "GPTBot", "/anything"), false);
  assert.equal(crawlDelay(r, "SeoCheck"), 5);
  assert.deepEqual(r.sitemaps, ["https://example.com/sitemap.xml"]);
});
