#!/usr/bin/env node
// Backlink prospects: does each candidate page link to us, mention us without a link, or link our rivals?
//   node linkcheck.mjs --ours example.com [--brand Example] [--rivals a.com,b.com] <url>... | --file list.txt [--out out.json]
// One request every 2 s, robots.txt respected. Reads pages as served; never submits or posts anything.
import fs from "node:fs";
import { loadCheerio, UA_TOKEN } from "./lib.mjs";
import { clean, bareHost, politeGet, parseRobots, allowed } from "./common.mjs";

const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const ours = opt("--ours") && bareHost(opt("--ours").replace(/^https?:\/\//, "").split("/")[0]);
const brand = opt("--brand") || (ours && ours.split(".")[0]);
const rivals = (opt("--rivals") || "").split(",").map((s) => bareHost(s.trim().replace(/^https?:\/\//, "").split("/")[0])).filter(Boolean);
const flagVals = new Set(["--ours", "--brand", "--rivals", "--file", "--out"].map(opt));
let urls = args.filter((a) => /^https?:\/\//.test(a) && !flagVals.has(a));
if (opt("--file")) urls.push(...fs.readFileSync(opt("--file"), "utf8").split(/\s+/).filter((u) => /^https?:\/\//.test(u)));
urls = [...new Set(urls)];
if (!ours || !urls.length) { console.error("usage: linkcheck.mjs --ours <domain> [--brand Name] [--rivals a.com,b.com] <url>... | --file list.txt [--out out.json]"); process.exit(2); }

const cheerio = loadCheerio(), robotsCache = new Map();
const COMMUNITY = /(^|\.)(reddit|quora|stackexchange|stackoverflow|news\.ycombinator|medium|dev\.to|linkedin|x|twitter|facebook|youtube|producthunt|indiehackers)\.com$|^news\.ycombinator\.com$/;
const DIRECTORY = /(^|\.)(g2|capterra|getapp|softwareadvice|trustradius|alternativeto|saasworthy|crozdesk|sourceforge|trustpilot|clutch|goodfirms|futurepedia|theresanaiforthat|toolify)\./;
const kindOf = (host, title) => COMMUNITY.test(host) ? "community" : DIRECTORY.test(host) ? "directory/review site" : /\b(best|top \d+|\d+ best|alternatives?|vs\.?|compared|comparison|tools)\b/i.test(title) ? "roundup/comparison" : /resources|links|tools we use|recommended/i.test(title) ? "resource page" : "article";
const rows = [];
for (const u of urls) {
  let host; try { host = bareHost(new URL(u).host); } catch { continue; }
  const origin = new URL(u).origin;
  if (!robotsCache.has(origin)) { const r = await politeGet(origin + "/robots.txt", { delay: 0 }); robotsCache.set(origin, parseRobots(r.status === 200 ? r.text : "")); }
  if (!allowed(robotsCache.get(origin), UA_TOKEN, new URL(u).pathname)) { rows.push({ url: u, host, class: "SKIPPED", note: "robots.txt disallows" }); continue; }
  let r = await politeGet(u), final = u, hops = 0;
  while (r.status >= 300 && r.status < 400 && r.location && hops++ < 5) { final = new URL(r.location, final).href; r = await politeGet(final); }
  if (!(r.status >= 200 && r.status < 300)) { rows.push({ url: u, host, class: "UNREACHABLE", note: `HTTP ${r.status || r.error}` }); process.stderr.write(`${r.status} ${u}\n`); continue; }
  const $ = cheerio.load(r.text); $("script,style,noscript,template").remove();
  const title = clean($("head title").first().text() || $("h1").first().text());
  const links = $("body a[href]").map((_, a) => { try { const h = new URL($(a).attr("href"), final); return { host: bareHost(h.host), href: h.href, text: clean($(a).text()).slice(0, 60), rel: ($(a).attr("rel") || "").toLowerCase() }; } catch { return null; } }).get().filter(Boolean);
  const toUs = links.filter((l) => l.host === ours || l.host.endsWith("." + ours));
  const text = clean($("body").text());
  const mentions = brand ? (text.match(new RegExp(`\\b${brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi")) || []).length : 0;
  const rivalHits = Object.fromEntries(rivals.filter((d) => host !== d && !host.endsWith("." + d)).map((d) => [d, links.filter((l) => l.host === d || l.host.endsWith("." + d)).length]).filter(([, n]) => n)); // a rival's own site is not a prospect for "links the rival"
  const contact = [...new Set(links.filter((l) => (l.host === host && /\/(contact|about|write-for-us|submit|advertise|get-listed|suggest)/i.test(l.href)) || /^mailto:[^?@\s]+@/i.test(l.href)).map((l) => l.href.split("?")[0]))].slice(0, 4);
  let dateModified = null; const m = r.text.match(/"dateModified"\s*:\s*"([^"]+)"/); if (m) { const t = Date.parse(m[1]); dateModified = Number.isNaN(t) ? null : new Date(t).toISOString().slice(0, 10); } // "May 11, 2026" is not "May 11, 20"
  const cls = rivals.some((d) => host === d || host.endsWith("." + d)) ? "RIVAL SITE" : toUs.length ? "LINKED" : mentions ? "UNLINKED MENTION" : Object.keys(rivalHits).length ? "LINK GAP" : "NO RIVALS";
  rows.push({ url: u, final, host, title, kind: kindOf(host, title), class: cls, linksToUs: toUs.map((l) => `${l.text || "(no text)"}${l.rel ? ` [${l.rel}]` : ""}`), mentions, rivals: rivalHits, rivalCount: Object.keys(rivalHits).length, nofollowShare: links.length ? +(links.filter((l) => /nofollow|ugc|sponsored/.test(l.rel)).length / links.length).toFixed(2) : 0, dateModified, contact, fetchedAt: new Date().toISOString().slice(0, 10) });
  process.stderr.write(`${cls.padEnd(16)} ${u}\n`);
}
const order = { "UNLINKED MENTION": 0, "LINK GAP": 1, "NO RIVALS": 2, LINKED: 3, UNREACHABLE: 4, SKIPPED: 5, "RIVAL SITE": 6 };
rows.sort((a, b) => order[a.class] - order[b.class] || (b.rivalCount || 0) - (a.rivalCount || 0));
console.log(`ours: ${ours} (brand "${brand}"); rivals: ${rivals.join(", ") || "(none given)"}; ${rows.length} pages\n`);
console.log("| class | page | kind | rivals linked | mentions us | links us | nofollow share | contact |\n|---|---|---|---|---|---|---|---|");
for (const r of rows) console.log(`| ${r.class} | ${r.url} | ${r.kind || ""} | ${r.rivals ? Object.keys(r.rivals).join(", ") : ""} | ${r.mentions ?? ""} | ${r.linksToUs?.join("; ") || ""} | ${r.nofollowShare ?? ""} | ${r.contact?.join(" ") || r.note || ""} |`);
const c = {}; rows.forEach((r) => (c[r.class] = (c[r.class] || 0) + 1));
console.log(`\n${JSON.stringify(c)}`);
if (opt("--out")) { fs.writeFileSync(opt("--out"), JSON.stringify({ ours, brand, rivals, rows }, null, 1)); console.log(`saved ${opt("--out")}`); }
