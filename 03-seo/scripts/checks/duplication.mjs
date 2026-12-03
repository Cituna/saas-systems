// Duplication: shared titles, descriptions and H1s; exact and near-duplicate main content (site boilerplate removed);
// how alike each generated family is (scaled content); and title-level intent collisions (pseo.md X3).
// Per-page checks cannot see any of this: every page of a name-swap family passes them on its own.
import { rule, terms, jaccard, idOf } from "../common.mjs";

const K = 64, BANDS = 16, ROWS = K / BANDS, SH = 5;
const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const mix = (h, seed) => { let x = (h ^ seed) >>> 0; x = Math.imul(x ^ (x >>> 16), 0x85ebca6b); x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35); return (x ^ (x >>> 16)) >>> 0; };
const SEEDS = Array.from({ length: K }, (_, i) => fnv("seed" + i));
const shingles = (text) => { const w = text.split(/\s+/).filter(Boolean), s = new Set(); for (let i = 0; i + SH <= w.length; i++) s.add(fnv(w.slice(i, i + SH).join(" "))); return s; };
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };

export default function duplication(site) {
  const ix = site.pages.filter((p) => p.indexable), N = ix.length;
  const groupsBy = (k) => { const g = new Map(); for (const p of ix) { const v = typeof k === "function" ? k(p) : p[k]; if (v) (g.get(v) || g.set(v, []).get(v)).push(p); } return [...g.values()].filter((l) => l.length > 1); };
  const asRule = (id, level, title, groups) => { const r = rule(id, level, title, groups.flat(), N); r.groups = groups.map((g) => g.map((p) => p.url)); r.items = groups.map((g) => ({ url: g[0].url, detail: `${g.length} pages: ${g.slice(1, 4).map((p) => p.path).join("  ")}${g.length > 4 ? " ..." : ""}` })); r.count = groups.flat().length; return r; };

  // content fingerprints
  const bodies = site.bodies();
  const sets = new Map(), sigs = new Map();
  for (const p of ix) {
    const t = bodies.get(p.url) || ""; if (t.split(" ").length < 50) continue;
    const s = shingles(t); if (s.size < 10) continue;
    sets.set(p.url, s);
    const sig = SEEDS.map((seed) => { let m = 0xffffffff; for (const h of s) { const v = mix(h, seed); if (v < m) m = v; } return m; });
    sigs.set(p.url, sig);
  }
  // LSH buckets -> candidate pairs -> exact Jaccard
  const buckets = new Map();
  for (const [u, sig] of sigs) for (let b = 0; b < BANDS; b++) { const key = b + ":" + sig.slice(b * ROWS, b * ROWS + ROWS).join(","); (buckets.get(key) || buckets.set(key, []).get(key)).push(u); }
  const seen = new Set(), pairs = [];
  for (const l of buckets.values()) { if (l.length < 2 || l.length > 400) continue; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const k = l[i] < l[j] ? l[i] + "\n" + l[j] : l[j] + "\n" + l[i]; if (seen.has(k)) continue; seen.add(k); const sim = jaccard(sets.get(l[i]), sets.get(l[j])); if (sim >= 0.85) pairs.push([l[i], l[j], sim]); } }
  // union-find clusters of near-duplicates
  const parent = new Map(), find = (x) => { while (parent.get(x) !== x) x = parent.get(x); return x; };
  for (const [a, b] of pairs) { for (const x of [a, b]) if (!parent.has(x)) parent.set(x, x); parent.set(find(a), find(b)); }
  const clusters = new Map(); for (const x of parent.keys()) (clusters.get(find(x)) || clusters.set(find(x), []).get(find(x))).push(site.byUrl.get(x));
  const nearGroups = [...clusters.values()].sort((a, b) => b.length - a.length);
  const exactGroups = groupsBy((p) => (sets.has(p.url) ? [...sets.get(p.url)].sort().slice(0, 40).join(",") + "|" + sets.get(p.url).size : null));

  // family similarity: deterministic pairs inside each generated family
  // Families: configured generated families (seo.config.json), plus any 5+ pages whose slugs share a 3+-word prefix in one
  // folder (/learn/ai-visibility-for-businesses-in-<city>): a template does not have to be declared to be a template.
  const famKey = (p) => { if (p.kind !== "family") return null; if (p.depth > 1) return `/${p.seg}/`; const rx = site.cfg?.rootFamilyPattern; const m = rx ? p.seg.match(new RegExp(rx)) : null; return m ? `/${m[0]}*` : "(root family)"; };
  const fams = new Map(), inFam = new Set();
  for (const p of ix) { const k = famKey(p); if (k && sets.has(p.url)) { (fams.get(k) || fams.set(k, []).get(k)).push(p); inFam.add(p.url); } }
  const slugParts = (p) => { const parts = p.path.replace(/\/$/, "").split("/"); return { dir: parts.slice(0, -1).join("/") + "/", toks: (parts.at(-1) || "").split("-") }; };
  const prefCount = new Map();
  for (const p of ix) { if (inFam.has(p.url) || !sets.has(p.url)) continue; const { dir, toks } = slugParts(p); for (let k = 3; k < toks.length; k++) { const key = dir + toks.slice(0, k).join("-") + "-*"; prefCount.set(key, (prefCount.get(key) || 0) + 1); } }
  for (const p of ix) {
    if (inFam.has(p.url) || !sets.has(p.url)) continue; const { dir, toks } = slugParts(p);
    for (let k = toks.length - 1; k >= 3; k--) { const key = dir + toks.slice(0, k).join("-") + "-*"; if (prefCount.get(key) >= 5) { (fams.get(key) || fams.set(key, []).get(key)).push(p); break; } }
  }
  const family = [];
  for (const [k, l] of fams) {
    if (l.length < 3) continue;
    const sims = []; const n = l.length, want = Math.min(60, (n * (n - 1)) / 2);
    for (let i = 0; sims.length < want && i < n * 4; i++) { const a = i % n, b = (i * 7 + 3 + Math.floor(i / n)) % n; if (a !== b) sims.push(jaccard(sets.get(l[a].url), sets.get(l[b].url))); }
    family.push({ family: k, pages: n, medianWords: median(l.map((p) => p.words)), medianSimilarity: +median(sims).toFixed(2), maxSimilarity: +Math.max(...sims).toFixed(2), pairs: sims.length, examples: l.slice(0, 2).map((p) => p.url) });
  }
  family.sort((a, b) => b.medianSimilarity - a.medianSimilarity);
  const templated = family.filter((f) => f.medianSimilarity >= 0.5);

  // Intent collisions: URLs whose title topic words are nearly the same set. Prefix filtering keeps this exact at any
  // size: with words rarest first, two titles at Jaccard >= T share a word among the first |S| - ceil(T|S|) + 1.
  // two-letter words are kept here ("Car AC Repair Denver" is not "Car Repair Denver"); terms() drops them elsewhere
  const titleTerms = (t) => { const s = terms(t); for (const w of t.toLowerCase().match(/\b[\p{L}]{2}\b/gu) || []) if (!/^(a|an|to|in|of|on|at|by|or|is|be|we|us|me|my|it|vs|as|do|so|no|up|go|if)$/.test(w)) s.add(w); return s; };
  // The whole title less a trailing brand segment ("| Example"). Every segment counts: a directory titles a branch
  // "Brand - Main St", so the first segment alone would make every branch of a chain one intent.
  // Brand words inside the title stay: "Example vs Rival" is not "Other vs Rival".
  const stemHost = site.host.replace(/^www\./, "").split(".")[0].replace(/[^a-z0-9]/g, "");
  const isBrand = (seg) => { const l = seg.toLowerCase().replace(/[^a-z0-9]/g, ""); return l.length >= 3 && (l.includes(stemHost) || stemHost.includes(l)); };
  const unbranded = (t) => { const segs = t.split(/\s[|–\u2014·-]\s/); return segs.length > 1 && isBrand(segs[segs.length - 1]) ? segs.slice(0, -1).join(" ") : t; };
  const T = 0.8, tt = ix.map((p) => ({ p, t: titleTerms(unbranded(p.title)) })).filter((x) => x.t.size >= 2);
  const df = new Map(); for (const x of tt) for (const w of x.t) df.set(w, (df.get(w) || 0) + 1);
  const coll = [], index = new Map();
  tt.forEach((x, i) => {
    const pre = [...x.t].sort((a, b) => df.get(a) - df.get(b) || (a < b ? -1 : 1)).slice(0, x.t.size - Math.ceil(T * x.t.size) + 1);
    const cand = new Set(); for (const w of pre) for (const j of index.get(w) || []) cand.add(j);
    for (const j of cand) { const s = jaccard(x.t, tt[j].t); if (s >= T && idOf(x.p.url) !== idOf(tt[j].p.url)) coll.push([tt[j].p, x.p, s]); }
    for (const w of pre) (index.get(w) || index.set(w, []).get(w)).push(i);
  });

  // template grammar: the same slip on several pages is a template joining a fixed article or count to a variable noun
  const slipPages = new Map(); for (const p of ix) for (const s of p.slips || []) { const k = s.replace(/^[\w ]+: /, ""); slipPages.set(k, (slipPages.get(k) || 0) + 1); }
  const slipped = ix.filter((p) => p.slips?.length), repeated = [...slipPages.values()].some((n) => n > 1);
  // One business listed twice: two listings in one folder (/clinics/a, /clinics/b) whose own phone is the same. A page's
  // own number is its first: the JSON-LD telephone, else the first tel: link outside chrome. A number on 6+ listings is
  // the site's own or a chain's, so groups stop at 5.
  const byPhone = new Map(); for (const p of ix) if (p.phones?.length && p.depth > 1) { const k = `${p.seg}|${p.phones[0]}`; (byPhone.get(k) || byPhone.set(k, []).get(k)).push(p); }
  const metres = ([a, b], [c, d]) => { const r = Math.PI / 180, x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2; return Math.round(12742e3 * Math.asin(Math.sqrt(x))); };
  // Branches of a chain share a head-office number from different cities: where both pages have coordinates, only pages
  // within 100 m of each other count as one business. Sister brands that share a phone and a site are expected: verify.
  const close = (a, b) => !a.ld.geo || !b.ld.geo || metres(a.ld.geo, b.ld.geo) <= 100;
  const phoneGroups = [...byPhone].filter(([, l]) => l.length >= 2 && l.length <= 5).flatMap(([k, l]) => {
    const near = []; for (const p of l) { const c = near.find((c) => c.some((q) => close(p, q))); c ? c.push(p) : near.push([p]); }
    return near.filter((c) => c.length >= 2 && new Set(c.map((p) => idOf(p.url))).size > 1).map((c) => [k, c]);
  }).sort((a, b) => b[1].length - a[1].length);

  const rules = [
    asRule("D1", "warn", "groups of pages sharing one <title>", groupsBy("title")),
    asRule("D2", "warn", "groups of pages sharing one meta description", groupsBy("desc")),
    asRule("D3", "warn", "groups of pages sharing one <h1>", groupsBy((p) => p.h1s[0])),
    asRule("D4", "blocker", "exact-duplicate main content (boilerplate removed) - one page at two URLs? 301 into the owner", exactGroups),
    asRule("D5", "blocker", "near-duplicate main content: clusters at >= 85% shingle overlap", nearGroups.filter((g) => g.length > 1)),
    { id: "D6", level: templated.length ? "warn" : "info", title: "template family whose pages are alike (median 5-word-shingle overlap >= 0.50; a name-swap city or country family lands here): read two side by side", count: templated.reduce((a, f) => a + f.pages, 0), of: N, items: templated.map((f) => ({ url: f.examples[0], detail: `${f.family}: ${f.pages} pages, median ${f.medianSimilarity} (max ${f.maxSimilarity}) over ${f.pairs} pairs, ${f.medianWords} words` })) },
    { id: "D7", level: "warn", title: "title-level intent collisions: two URLs, near-identical title topic words (pick one owner, pseo.md X3)", count: coll.length, of: N, items: coll.sort((a, b) => b[2] - a[2]).slice(0, 200).map(([a, b, s]) => ({ url: a.url, detail: `${Math.round(s * 100)}% with ${b.path}: "${a.title}" / "${b.title}"` })) },
    rule("D8", repeated ? "warn" : "info", "template grammar: 'a' before a vowel sound, 'an' before a consonant, '1' with a plural noun, or a department where a job title belongs ('as a Sales'); the same slip on several pages is the template's", slipped, N, (p) => p.slips.slice(0, 3).map((s) => `${s} (${slipPages.get(s.replace(/^[\w ]+: /, ""))} pages)`).join("; ")),
    { id: "D9", level: "warn", title: "listings in one folder, within 100 m, that carry the same phone (one business listed twice? sister brands at one site stay separate)", count: phoneGroups.reduce((a, [, l]) => a + l.length, 0), of: N,
      items: phoneGroups.slice(0, 200).map(([k, l]) => ({ url: l[0].url, detail: `${l.length} pages share ...${k.slice(-4)}: ${l.slice(1, 4).map((p) => p.path + (l[0].ld.geo && p.ld.geo ? ` (${metres(l[0].ld.geo, p.ld.geo)} m apart)` : "")).join("  ")}` })) },
  ];
  const notes = [`${sigs.size} of ${N} indexable pages had enough main text (50+ words) to fingerprint`, "Search Console cannibalisation (queries split between URLs) is the live evidence for D7, when Search Console data is available"];
  return { check: "duplication", scope: `${N} indexable pages`, notes, rules, extra: { family, nearPairs: pairs.slice(0, 500).map(([a, b, s]) => ({ a, b, similarity: +s.toFixed(3) })) } };
}
