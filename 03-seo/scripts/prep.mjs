#!/usr/bin/env node
// Every free step in one command: preflight, crawl when the cache is missing or old, then the eight checks.
//   node prep.mjs <host> [--sample N | --full] [--recrawl] [--live] [--only meta,links] [--delay ms]
// No host: the site of the folder this runs in (context.mjs). No model, no keys.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dataDir, loadCheerio, cheerioVersion } from "./lib.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const flagVals = new Set(["--sample", "--only", "--delay"].map(opt).filter(Boolean));
let target = args.find((a) => !a.startsWith("--") && !flagVals.has(a));

// preflight: name the fix and stop, rather than fail halfway through a crawl
const [maj, min] = process.versions.node.split(".").map(Number);
if (maj < 20 || (maj === 20 && min < 18)) { console.error(`Node ${process.versions.node} is too old: install Node 20.18 or later.`); process.exit(2); }
try { loadCheerio(); } catch (e) { console.error(e.message); process.exit(2); }
console.log(`preflight: node ${process.versions.node}, cheerio ${cheerioVersion()}`);

if (!target) {
  const r = spawnSync(process.execPath, [path.join(HERE, "context.mjs"), "--json"], { encoding: "utf8" });
  try { target = JSON.parse(r.stdout).host; } catch {}
  if (!target) { console.error("No host given and none found in this folder. Run: node prep.mjs example.com"); process.exit(2); }
  console.log(`host: ${target} (from ${JSON.parse(r.stdout).how})`);
}
const origin = new URL(target.startsWith("http") ? target : `https://${target}`).origin, host = new URL(origin).host;
const D = dataDir(host), scopeFile = path.join(D, "scope.json");
let ageDays = Infinity; try { ageDays = (Date.now() - Date.parse(JSON.parse(fs.readFileSync(scopeFile, "utf8")).at)) / 864e5; } catch {}
const wantCrawl = args.includes("--recrawl") || opt("--sample") || args.includes("--full") || ageDays > 7;
const run = (script, a) => { const r = spawnSync(process.execPath, [path.join(HERE, script), ...a], { stdio: "inherit" }); if (r.status !== 0) { console.error(`${script} exited with ${r.status}`); process.exit(r.status || 1); } };

if (wantCrawl) {
  const c = [origin];
  if (args.includes("--full")) c.push("--full"); else c.push("--sample", opt("--sample") || "100");
  if (opt("--delay")) c.push("--delay", opt("--delay"));
  if (args.includes("--recrawl")) c.push("--refetch");
  console.log(`\n== CRAWL ${ageDays === Infinity ? "(no cache yet)" : `(cache ${ageDays.toFixed(1)} days old)`}`);
  run("crawl.mjs", c);
} else console.log(`\n== CRAWL skipped: the cache is ${ageDays.toFixed(1)} days old (--recrawl to refresh)`);

console.log("\n== CHECKS");
const r = [host];
if (args.includes("--live")) r.push("--live");
if (opt("--only")) r.push("--only", opt("--only"));
run("run.mjs", r);
console.log(`\ndata folder: ${D}`);
