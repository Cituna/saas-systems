#!/usr/bin/env node
// Runs the eight checks on a site's crawl cache: writes checks/<check>.json, checks/summary.json and SUMMARY.md.
//   node run.mjs example.com [--only meta,canonical] [--live] [--refresh] [--show L1] [--where]
// --live HEAD-tests images and unknown links, --show prints one rule's offenders, --where prints the data folder.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadSite, dataDir } from "./common.mjs";

const RUN = fileURLToPath(import.meta.url);

const CHECKS = ["meta", "headings", "images", "canonical", "duplication", "structure", "sitemap", "links"]; // sitemap before links: links reads its URL list
// Candidate priority before verification: P1 loses indexing or splits ranking, P2 costs clicks or crawl, P3 hygiene.
const P1 = { canonical: /^C([1-9]|10|11)$/, duplication: /^D[45]$/, sitemap: /^SM(1|2|6|9|10|11|13)$/, links: /^L[46]$/, structure: /^S(4|10)$/, meta: /^M[13]$/ };
const priorityOf = (check, r) => (P1[check]?.test(r.id) ? "P1" : r.level === "info" ? "P3" : "P2");

const args = process.argv.slice(2), target = args.find((a) => !a.startsWith("--") && !CHECKS.includes(a) && !/^[A-Z]+\d+$/.test(a) && !a.includes(","));
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
if (!target) { console.error("usage: run.mjs <host|https://origin> [--only " + CHECKS.join(",") + "] [--live] [--refresh] [--show RULE] [--where]"); process.exit(2); }
const host = new URL(target.startsWith("http") ? target : `https://${target}`).host;
if (args.includes("--where")) { console.log(dataDir(host)); process.exit(0); }
const outDir = path.join(dataDir(host), "checks");
fs.mkdirSync(outDir, { recursive: true });

if (opt("--show")) {
  const id = opt("--show").toUpperCase();
  for (const f of fs.readdirSync(outDir).filter((f) => f.endsWith(".json") && f !== "summary.json")) {
    const r = JSON.parse(fs.readFileSync(path.join(outDir, f), "utf8"));
    const hit = r.rules?.find((x) => x.id === id);
    if (hit) { console.log(`${r.check} ${hit.id} ${hit.level}: ${hit.title}\n${hit.count}/${hit.of} - scope: ${r.scope}\n`); for (const it of hit.items) console.log(`${it.url}${it.detail ? "  |  " + it.detail : ""}`); process.exit(0); }
  }
  console.error(`no saved rule ${id} for ${host}. Run the checks first.`); process.exit(1);
}

const only = opt("--only") ? opt("--only").split(",").map((s) => s.trim()) : CHECKS;
const bad = only.filter((c) => !CHECKS.includes(c)); if (bad.length) { console.error(`unknown check(s): ${bad.join(", ")}. Known: ${CHECKS.join(", ")}`); process.exit(2); }
const t0 = Date.now();
let site; try { site = loadSite(target); } catch (e) { console.error(e.message); process.exit(2); }
console.log(`${site.origin}\nscope: ${site.SC.line}.\n${site.pages.length} pages parsed in ${((Date.now() - t0) / 1000).toFixed(1)}s. Live-index defects (http:// twins, indexed staging hosts) are out of scope: Search Console only.\n`);
const summary = { host: site.host, at: new Date().toISOString(), scope: site.SC.line, sampled: site.sampled, checks: {} };
const results = {};
for (const name of only) {
  const t = Date.now();
  const mod = (await import(`./checks/${name}.mjs`)).default;
  let res;
  try { res = await mod(site, { live: args.includes("--live"), refresh: args.includes("--refresh") }); }
  catch (e) { console.log(`${name.toUpperCase()}  FAILED: ${e.stack}\n`); summary.checks[name] = { error: e.message }; continue; }
  res.at = summary.at; res.host = site.host;
  fs.writeFileSync(path.join(outDir, `${name}.json`), JSON.stringify(res, null, 1));
  results[name] = res;
  console.log(`== ${name.toUpperCase()}  (${res.scope}; ${((Date.now() - t) / 1000).toFixed(1)}s)`);
  for (const n of res.notes || []) console.log(`   note: ${n}`);
  for (const r of res.rules.filter((x) => x.count)) {
    const ex = r.items.slice(0, 2).map((i) => { try { return new URL(i.url).pathname; } catch { return i.url; } }).join("  ");
    console.log(`   ${r.id.padEnd(5)} ${r.level.padEnd(7)} ${String(r.count).padStart(5)}/${String(r.of).padEnd(5)} ${r.title.slice(0, 96)}\n${" ".repeat(28)}${ex}`);
  }
  console.log(`   ${res.rules.filter((x) => !x.count).length} other rule(s) did not fire`);
  summary.checks[name] = { file: path.join(outDir, `${name}.json`), scope: res.scope, blockers: res.rules.filter((r) => r.level === "blocker" && r.count).map((r) => `${r.id} ${r.count}/${r.of}`), warnings: res.rules.filter((r) => r.level === "warn" && r.count).map((r) => `${r.id} ${r.count}/${r.of}`) };
  console.log("");
}
// --only merges into the saved summary: a verify agent re-running its own check must not drop the other seven
let saved = null; if (only.length < CHECKS.length) try { saved = JSON.parse(fs.readFileSync(path.join(outDir, "summary.json"), "utf8")); } catch {}
const merged = saved?.host === summary.host ? { ...summary, checks: { ...saved.checks, ...summary.checks } } : summary;
fs.writeFileSync(path.join(outDir, "summary.json"), JSON.stringify(merged, null, 1));

// SUMMARY.md: every firing rule of the checks that exist on disk, ranked by candidate priority.
const rows = [], clean = [], failed = [];
for (const c of CHECKS) {
  let r = results[c]; if (!r) try { r = JSON.parse(fs.readFileSync(path.join(outDir, `${c}.json`), "utf8")); } catch {}
  if (!r) { if (merged.checks[c]?.error) failed.push(`${c}: ${merged.checks[c].error}`); continue; }
  const fired = r.rules.filter((x) => x.count > 0);
  if (!fired.some((x) => x.level !== "info")) clean.push(c);
  for (const x of fired) rows.push({ check: c, p: priorityOf(c, x), ...x });
}
const order = { P1: 0, P2: 1, P3: 2 }, lvl = { blocker: 0, warn: 1, info: 2 };
rows.sort((a, b) => order[a.p] - order[b.p] || lvl[a.level] - lvl[b.level] || b.count / (b.of || 1) - a.count / (a.of || 1));
const ex = (r) => r.items.slice(0, 2).map((i) => { try { return new URL(i.url).pathname; } catch { return i.url; } }).join(", ");
const heads = { P1: "P1 candidates: lose indexing or split ranking", P2: "P2 candidates: cost clicks or crawl", P3: "P3: hygiene (info)" };
const md = [`# SEO check: ${site.host}`, "", `- Run: ${summary.at.slice(0, 16).replace("T", " ")} UTC`, `- Scope: ${site.SC.line}.`, `- Findings: ${outDir}/<check>.json (every offender). One rule: \`node "${RUN}" ${site.host} --show <RULE>\`.`, "",
  "These are **candidates found by code**, not verified work. Open two or three example pages per rule before any of it becomes work. The seo-check skill sends one verify agent per check to do that.", ""];
for (const p of ["P1", "P2", "P3"]) {
  const list = rows.filter((r) => r.p === p); if (!list.length) continue;
  md.push(`## ${heads[p]}`, "");
  for (const r of list) md.push(`- **${r.id}** (${r.check}, ${r.level}) ${r.count} of ${r.of}: ${r.title}${ex(r) ? `. e.g. ${ex(r)}` : ""}`);
  md.push("");
}
if (clean.length) md.push(`## Checks with no blocker or warning firing`, "", clean.join(", "), "");
if (failed.length) md.push(`## Checks that failed to run`, "", ...failed.map((f) => `- ${f}`), "");
md.push("## Not covered", "", "- Pages that need JavaScript to show their content are read as served (S20 flags them).", "- Live-index problems (http:// twins, indexed staging hosts) need Search Console.", site.sampled ? "- This was a SAMPLED crawl: reachability, inbound-link and orphan counts are bounds, not totals." : "", "");
fs.writeFileSync(path.join(dataDir(host), "SUMMARY.md"), md.filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n"));
const nb = rows.filter((r) => r.level === "blocker").length;
console.log(`${nb} blocker rule(s) firing across ${only.length} checks.\nFindings: ${outDir}/<check>.json  (every offender: --show <RULE>)\nSummary:  ${path.join(dataDir(host), "SUMMARY.md")}`);
console.log("These are candidates. Open two or three example pages per rule before any of it becomes work.");
