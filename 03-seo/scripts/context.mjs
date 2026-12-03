#!/usr/bin/env node
// Which site does this folder build? Reads, in order: seo.config.json "host", CNAME, package.json "homepage",
// then the site URL in common framework configs (Astro, Hugo, Jekyll, Docusaurus, Gatsby, Next.js env files).
//   node context.mjs [folder] [--json]
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2), asJson = args.includes("--json");
let dir = path.resolve(args.find((a) => !a.startsWith("--")) || process.cwd());
const read = (f) => { try { return fs.readFileSync(path.join(dir, f), "utf8"); } catch { return null; } };
const hostOf = (u) => { try { return new URL(/^https?:\/\//.test(u) ? u : `https://${u}`).host.replace(/^www\./, ""); } catch { return null; } };
const IGNORE = /(^|\.)(example\.(com|org|net)|localhost|schema\.org|github\.com|githubusercontent\.com|vercel\.app|netlify\.app|w3\.org|google\.com|npmjs\.com)$/;

let host = null, how = null;
// walk up to the git root (or 12 levels) looking for the first folder that names a site
for (let i = 0; i < 12 && !host; i++) {
  const cfg = read("seo.config.json");
  if (cfg) { try { const h = hostOf(JSON.parse(cfg).host || ""); if (h) { host = h; how = `seo.config.json in ${dir}`; break; } } catch {} }
  const cname = read("CNAME")?.trim();
  if (cname && hostOf(cname)) { host = hostOf(cname); how = `CNAME in ${dir}`; break; }
  const pkg = read("package.json");
  if (pkg) { try { const h = hostOf(JSON.parse(pkg).homepage || ""); if (h && !IGNORE.test(h)) { host = h; how = `package.json homepage in ${dir}`; break; } } catch {} }
  const files = ["astro.config.mjs", "astro.config.ts", "hugo.toml", "config.toml", "hugo.yaml", "_config.yml", "docusaurus.config.js", "docusaurus.config.ts", "gatsby-config.js", "gatsby-config.ts", ".env.production", ".env", "next.config.js", "next.config.mjs"];
  for (const f of files) {
    const t = read(f); if (!t) continue;
    // Anchored, so DATABASE_URL= or REDIS_URL= in an .env file never passes for the site.
    const m = t.match(/(?:^|[\s{,;(])(?:export\s+)?(?:site|baseURL|baseurl|url|siteUrl|SITE_URL|NEXT_PUBLIC_SITE_URL)\s*[:=]\s*["']?(https?:\/\/[a-z0-9.-]+\.[a-z]{2,})/im);
    const h = m && hostOf(m[1]); if (h && !IGNORE.test(h)) { host = h; how = `${f} in ${dir}`; break; }
  }
  if (host || fs.existsSync(path.join(dir, ".git"))) break;
  const up = path.dirname(dir); if (up === dir) break; dir = up;
}
if (asJson) console.log(JSON.stringify({ host, how }));
else console.log(host ? `${host}  (${how})` : "No site found in this folder. Pass a host, for example: example.com");
process.exit(host ? 0 : 1);
