export const meta = {
  name: 'seo-check-agents',
  description: 'Verify every SEO check on one site with an agent per check, then compare against competitors and find backlink prospects',
  whenToUse: 'Launched by the seo-check skill after prep.mjs has written findings for a host. args: {host, skillDir, dataDir, checks, research, outreachDrafts, focus, repo, rivals, pages, brand, category, comparePages, agentsDir, effort}. skillDir = the installed seo-check folder (required). dataDir = the folder run.mjs --where prints (required). checks = the checks to verify (default all eight; [] for research only). research = ["compare", "backlinks"] (default both; [] for none).',
  phases: [
    { title: 'Verify', detail: 'one agent per check confirms or refutes each finding on the real pages and finds its source' },
    { title: 'Research', detail: 'competitor comparison and backlink prospects' },
  ],
}

const A = typeof args === 'string' ? { host: args } : (args || {})
if (!A.host) throw new Error('args.host is required, e.g. {host: "example.com", skillDir: "/abs/path/to/skills/seo-check", dataDir: "/abs/path"}')
if (!A.skillDir || !A.dataDir) throw new Error('args.skillDir and args.dataDir are required: absolute paths (the skill folder, and what `node <skillDir>/scripts/run.mjs <host> --where` prints)')
const host = A.host.replace(/^https?:\/\//, '').replace(/\/.*$/, '')
const K = A.skillDir.replace(/\/$/, ''), D = A.dataDir.replace(/\/$/, '')
const S = `${K}/scripts`, R = `${K}/../seo-standard/references`, AGENTS = (A.agentsDir || `${K}/../../agents`).replace(/\/$/, '')
const CHECKS = A.checks || ['meta', 'headings', 'images', 'canonical', 'duplication', 'structure', 'sitemap', 'links']
const RESEARCH = A.research || ['compare', 'backlinks']
// A verifier confirms findings a script already listed, so medium effort is enough; the comparison feeds the plan.
const EFFORT = { verify: 'medium', compare: 'inherit', backlinks: 'medium', ...(A.effort || {}) }
const eff = (stage) => (EFFORT[stage] && EFFORT[stage] !== 'inherit' ? { effort: EFFORT[stage] } : {})

const str = { type: 'string' }, strs = { type: 'array', items: { type: 'string' } }
const CHECK_SCHEMA = {
  type: 'object',
  properties: {
    check: str, host: str, scope: str,
    findings: { type: 'array', items: { type: 'object', properties: {
      rule: str, level: str, verdict: { type: 'string', enum: ['confirmed', 'false_positive', 'partly', 'needs_owner'] },
      count: str, verified_on: strs, evidence: str, cause: str, fix: str, could_be_wrong: str, checker_missed: { type: 'boolean' },
      priority: { type: 'string', enum: ['P1', 'P2', 'P3'] },
    }, required: ['rule', 'verdict', 'evidence', 'fix', 'priority'] } },
    not_verified: strs, notes: str,
  },
  required: ['check', 'scope', 'findings'],
}
const COMPARE_SCHEMA = {
  type: 'object',
  properties: {
    host: str,
    rivals: { type: 'array', items: { type: 'object', properties: { domain: str, source: str }, required: ['domain'] } },
    pages: { type: 'array', items: { type: 'object', properties: {
      url: str, query: str,
      compared_with: { type: 'array', items: { type: 'object', properties: { url: str, fetched: str }, required: ['url'] } },
      weaker: strs, stronger: strs,
      topic_gaps: { type: 'array', items: { type: 'object', properties: { topic: str, rivals_covering: { type: 'number' }, why_the_searcher_needs_it: str }, required: ['topic'] } },
    }, required: ['url'] } },
    new_page_topics: { type: 'array', items: { type: 'object', properties: { topic: str, intent: str, evidence: str, priority: str }, required: ['topic', 'evidence'] } },
    not_checked: strs,
  },
  required: ['rivals', 'pages', 'new_page_topics'],
}
const BACKLINK_SCHEMA = {
  type: 'object',
  properties: {
    host: str, brand: str, rivals: strs, sources_used: strs,
    prospects: { type: 'array', items: { type: 'object', properties: {
      url: str, class: str, kind: str, rivals_linked: strs, why_it_fits: str, ask: str, contact: str, nofollow: { type: 'boolean' }, priority: str,
    }, required: ['url', 'class', 'why_it_fits', 'ask'] } },
    drafts: { type: 'array', items: { type: 'object', properties: { url: str, draft: str }, required: ['url', 'draft'] } },
    skipped: { type: 'array', items: { type: 'object', properties: { url: str, reason: str } } },
  },
  required: ['prospects', 'sources_used'],
}

const paths = `Paths: S=${S}  D=${D}  R=${R}  protocol=${K}/references/check-protocol.md`
const source = A.repo ? `Site source: ${A.repo}.` : 'Site source: not available (verify on the pages).'
const checkPrompt = (c) => `Host: ${host}. Check: ${c}.\n${paths}\nFindings: ${D}/checks/${c}.json (re-run your check only if the file is missing or older than the crawl, the "at" in ${D}/scope.json).\n${source}\nFollow your protocol and return the JSON.`
const research = {
  compare: () => `Host: ${host}.\n${paths}\n${A.rivals ? `Rivals: ${A.rivals.join(', ')}.` : 'Find the rivals.'} ${A.pages ? `Pages to compare: ${A.pages.join(' ')}.` : `Pick up to ${A.comparePages || 3} pages.`}${A.category ? ` Category: ${A.category}.` : ''}${A.focus ? ` The owner's focus: ${A.focus}.` : ''} Compare each with 2-3 rival pages for the same intent and list the topic gaps. Then list new_page_topics (up to 15): pages rivals have that this site lacks. Return the JSON.`,
  backlinks: () => `Host: ${host}.\n${paths}\n${A.brand ? `Brand: ${A.brand}. ` : ''}${A.rivals ? `Rivals: ${A.rivals.join(', ')}. ` : ''}${A.category ? `Category: ${A.category}. ` : ''}Find and check backlink and mention prospects and rank them.${A.outreachDrafts ? ' Draft the top 5 asks (never send anything).' : ' Do NOT write outreach drafts: give each prospect a one-line ask and leave "drafts" empty.'} Return the JSON.`,
}
const TYPE = { compare: 'seo-competitor-compare', backlinks: 'seo-backlink-finder' }

// Agent types load when a session starts. If this one is missing (installed mid-session), run a general agent
// that reads the same definition file, so the result is the same.
const run = async (type, prompt, opts) => {
  try { return await agent(prompt, { ...opts, agentType: type }) }
  catch (e) {
    if (!/not found/i.test(String(e && e.message))) throw e
    log(`${type} is not loaded in this session: running it from its definition file`)
    return agent(`Your instructions are in ${AGENTS}/${type}.md. Read that file first and follow it exactly (skip its frontmatter). Do not edit any file outside ${D}.\n\n${prompt}`, opts)
  }
}
log(`${host}: ${CHECKS.length} check agents + ${RESEARCH.length} research agents, all in parallel`)
const jobs = [
  ...CHECKS.map((c) => () => run(`seo-check-${c}`, checkPrompt(c), { label: `check:${c}`, phase: 'Verify', schema: CHECK_SCHEMA, ...eff('verify') })),
  ...RESEARCH.map((r) => () => run(TYPE[r], research[r](), { label: `research:${r}`, phase: 'Research', schema: r === 'compare' ? COMPARE_SCHEMA : BACKLINK_SCHEMA, ...eff(r) })),
]
const out = await parallel(jobs)
const checks = out.slice(0, CHECKS.length), res = out.slice(CHECKS.length)
const missing = CHECKS.filter((c, i) => !checks[i])
if (missing.length) log(`no result from: ${missing.join(', ')} (skipped or failed): these checks are NOT verified`)

// one ranked work list: confirmed or partly confirmed findings, P1 first. False positives are kept and reported.
const rank = { P1: 0, P2: 1, P3: 2 }
const all = checks.filter(Boolean).flatMap((c) => c.findings.map((f) => ({ check: c.check, ...f })))
const work = all.filter((f) => f.verdict === 'confirmed' || f.verdict === 'partly').sort((a, b) => rank[a.priority] - rank[b.priority])
const falsePositives = all.filter((f) => f.verdict === 'false_positive')
const ownerDecisions = all.filter((f) => f.verdict === 'needs_owner')
log(`${work.length} confirmed findings (${work.filter((f) => f.priority === 'P1').length} P1), ${falsePositives.length} false positives, ${ownerDecisions.length} for the owner`)

return {
  host,
  unverified: missing,
  work, ownerDecisions, falsePositives,
  checks: checks.filter(Boolean),
  compare: RESEARCH.includes('compare') ? res[RESEARCH.indexOf('compare')] : null,
  backlinks: RESEARCH.includes('backlinks') ? res[RESEARCH.indexOf('backlinks')] : null,
}
