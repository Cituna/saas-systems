#!/usr/bin/env bash
# Installs the pack into an empty temporary HOME, then crawls each target (15 pages, one request every 2 s),
# runs the eight checks and asserts every output. Usage: bash selftest.sh [host ...]   (KEEP=1 keeps the temp folder)
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGETS=("$@"); [ ${#TARGETS[@]} -eq 0 ] && TARGETS=(htmx.org)  # pass your own sites to test them
SAMPLE="${SAMPLE:-15}"
CHECKS="meta headings images canonical duplication structure sitemap links"
AGENTS="seo-check-meta seo-check-headings seo-check-images seo-check-canonical seo-check-duplication seo-check-structure seo-check-sitemap seo-check-links seo-competitor-compare seo-backlink-finder"

T="$(mktemp -d "${TMPDIR:-/tmp}/seo-selftest.XXXXXX")"
[ "${KEEP:-0}" = 1 ] || trap 'rm -rf "$T"' EXIT
export HOME="$T/home" CLAUDE_HOME="$T/home/.claude"
unset CLAUDE_CONFIG_DIR SEO_CHECK_DATA || true
mkdir -p "$HOME" "$T/work"
cd "$T/work"   # no seo.config.json or repo above this folder

fail() { echo "SELFTEST FAILED: $*" >&2; exit 1; }
step() { printf '\n== %s\n' "$*"; }

step "install into an empty HOME ($HOME)"
bash "$HERE/install.sh" | sed -n '1,/^Start a new/p'
K="$CLAUDE_HOME/skills/seo-check"; S="$K/scripts"; R="$CLAUDE_HOME/skills/seo-standard/references"; AG="$CLAUDE_HOME/agents"
for f in "$K/SKILL.md" "$K/references/check-protocol.md" "$K/workflows/seo-check-agents.js" "$CLAUDE_HOME/skills/seo-standard/SKILL.md" \
         "$S/node_modules/cheerio/package.json"; do [ -f "$f" ] || fail "missing after install: $f"; done
for c in $CHECKS; do [ -f "$S/checks/$c.mjs" ] || fail "missing check: $c"; done
for a in $AGENTS; do [ -f "$AG/$a.md" ] || fail "missing agent: $a"; done
echo "skills, 8 checks and 10 agents in place"

step "offline rule tests"
OUT="$(cd "$S" && npm test --silent 2>&1)" || { echo "$OUT" | tail -30; fail "npm test"; }
echo "$OUT" | grep -E ' (tests|pass|fail) [0-9]+$' || true

step "every path the skills and agents name exists"
node - "$K" "$R" "$AG" "$S" <<'NODE'
const fs = require("fs"), path = require("path");
const [K, R, AG, S] = process.argv.slice(2).map((p) => path.resolve(p)), STD = path.dirname(R);
const files = [path.join(K, "SKILL.md"), path.join(STD, "SKILL.md"),
  ...fs.readdirSync(path.join(K, "references")).map((f) => path.join(K, "references", f)),
  ...fs.readdirSync(R).map((f) => path.join(R, f)), path.join(K, "workflows", "seo-check-agents.js"),
  ...fs.readdirSync(AG).filter((f) => f.startsWith("seo-") && f.endsWith(".md")).map((f) => path.join(AG, f))];
const google = fs.readFileSync(path.join(R, "google-docs.md"), "utf8");
const missing = [], seen = new Set();
const need = (p, from) => { const k = p + " <- " + path.basename(from); if (!seen.has(k) && !fs.existsSync(p)) missing.push(k); seen.add(k); };
for (const f of files) {
  const t = fs.readFileSync(f, "utf8");
  for (const m of t.matchAll(/\$\{?([KSR])\}?\/([\w./-]+\.(?:md|mjs|js|json))/g)) need(path.join({ K, S, R }[m[1]], m[2]), f);
  for (const m of t.matchAll(/<K>\/([\w./-]+\.(?:md|js))/g)) need(path.join(K, m[1]), f);
  for (const m of t.matchAll(/(?:^|[\s`(])((?:references|workflows|scripts)\/[\w./-]+\.(?:md|mjs|js))/gm)) {
    const base = f.startsWith(STD) ? STD : K;
    need(m[1].startsWith("scripts/") ? path.join(K, m[1]) : path.join(base, m[1]), f);
  }
  // a bare "name.md" is a sibling reference, the protocol, or a Google page listed in google-docs.md
  for (const m of t.matchAll(/(?<![\w/$.-])([a-z][\w-]*)\.md\b/g)) {
    const n = m[1];
    if ([R, path.join(K, "references"), AG].some((d) => fs.existsSync(path.join(d, n + ".md")))) continue;
    if (n === "SKILL" || new RegExp("\\| " + n + " \\|").test(google)) continue;
    if (!seen.has(n)) missing.push(n + ".md <- " + path.basename(f)); seen.add(n);
  }
}
if (missing.length) { console.error("missing:\n  " + missing.join("\n  ")); process.exit(1); }
console.log(`${files.length} files read, ${seen.size} references resolved`);
NODE

for host in "${TARGETS[@]}"; do
  step "$host: crawl $SAMPLE pages at 2 s, then the eight checks"
  START=$(date +%s)
  node "$S/prep.mjs" "$host" --sample "$SAMPLE" > "$T/prep-$host.log" 2>&1 || { tail -20 "$T/prep-$host.log"; fail "prep.mjs $host"; }
  grep -E '^preflight|^crawling|^\{"dir"|blocker rule|^Summary' "$T/prep-$host.log" | sed -E 's#"dir":"[^"]*",##'
  D="$(node "$S/run.mjs" "$host" --where)"
  node - "$D" "$CHECKS" "$SAMPLE" <<'NODE' || fail "$host outputs"
const fs = require("fs"), path = require("path");
const [D, CHECKS, SAMPLE] = [process.argv[2], process.argv[3].split(" "), +process.argv[4]];
const scope = JSON.parse(fs.readFileSync(path.join(D, "scope.json"), "utf8"));
const man = JSON.parse(fs.readFileSync(path.join(D, "cache", "manifest.json"), "utf8"));
const ok = scope.urls.filter((u) => man[u] && man[u].ok).length;
if (scope.selected > SAMPLE) throw new Error(`selected ${scope.selected} pages, more than the sample of ${SAMPLE}`);
if (ok < Math.min(10, scope.selected)) throw new Error(`only ${ok} of ${scope.selected} pages fetched`);
// pace: consecutive page fetches at least 2 s apart
const ts = scope.urls.map((u) => man[u] && Date.parse(man[u].fetchedAt)).filter(Boolean).sort((a, b) => a - b);
const gaps = ts.slice(1).map((t, i) => t - ts[i]), minGap = gaps.length ? Math.min(...gaps) : 0;
if (gaps.length && minGap < 1950) throw new Error(`two requests ${minGap} ms apart`);
for (const c of CHECKS) {
  const j = JSON.parse(fs.readFileSync(path.join(D, "checks", c + ".json"), "utf8"));
  if (!j || !Array.isArray(j.rules) || !j.rules.length) throw new Error(`checks/${c}.json has no rules`);
}
const sum = JSON.parse(fs.readFileSync(path.join(D, "checks", "summary.json"), "utf8"));
const md = fs.readFileSync(path.join(D, "SUMMARY.md"), "utf8");
if (!/^## (P1|P2|P3|Checks with no blocker)/m.test(md) || !/^- Scope: /m.test(md)) throw new Error("SUMMARY.md has no scope line or ranked section");
console.log(`ok: ${ok} of ${scope.selected} pages (${scope.discovered ? "found by links" : scope.sitemapUrls + " in the sitemap"}), closest two requests ${(minGap / 1000).toFixed(1)} s apart, 8 check files, summary.json, SUMMARY.md`);
NODE
  RULE="$(grep -oE '^- \*\*[A-Z]+[0-9]+' "$D/SUMMARY.md" | head -1 | sed 's/^- \*\*//')"
  if [ -n "$RULE" ]; then
    node "$S/run.mjs" "$host" --show "$RULE" >/dev/null || fail "run.mjs --show $RULE"
    echo "run.mjs --show $RULE works"
  fi
  echo "-- SUMMARY.md (top) --"
  sed -n '1,22p' "$D/SUMMARY.md"
  echo "-- took $(( $(date +%s) - START )) s"
done

LAST="${TARGETS[${#TARGETS[@]}-1]}"; D="$(node "$S/run.mjs" "$LAST" --where)"
step "research scripts the agents call ($LAST, 2 pages)"
URLS=($(node -e 'const s=require(process.argv[1]); console.log(s.urls.slice(0,2).join(" "))' "$D/scope.json"))
mkdir -p "$D/research"
node "$S/compare.mjs" "${URLS[0]}" "${URLS[1]}" --out "$D/research/compare-test.json" > /dev/null || fail "compare.mjs"
[ -s "$D/research/compare-test.json" ] || fail "compare.mjs wrote nothing"
printf '%s\n' "${URLS[1]}" > "$D/research/prospects.txt"
node "$S/linkcheck.mjs" --ours example.com --brand Example --rivals example.org --file "$D/research/prospects.txt" --out "$D/research/backlinks.json" > /dev/null || fail "linkcheck.mjs"
[ -s "$D/research/backlinks.json" ] || fail "linkcheck.mjs wrote nothing"
echo "compare.mjs and linkcheck.mjs wrote their JSON"

printf '\nSELFTEST PASSED: %s\n' "${TARGETS[*]}"
[ "${KEEP:-0}" = 1 ] && echo "Files kept in $T" || true
