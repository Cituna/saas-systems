// The example check: "Can AI search engines read your site?". Replace or extend it with the
// smallest useful thing YOUR product checks (the skill walks through that).
// Each check returns { id, label, status: 'pass'|'warn'|'fail'|'info', detail, fix }. 'info' is not scored.
import { parseRobots, robotsDecision } from './robots.mjs';
import { safeGet, normaliseInput } from './safeFetch.mjs';

// Search crawlers decide whether a page can appear in AI answers. Training crawlers do not,
// so they are reported for information only (from each vendor's crawler documentation).
const SEARCH_BOTS = [
  ['OAI-SearchBot', 'ChatGPT search'],
  ['Claude-SearchBot', 'Claude search'],
  ['PerplexityBot', 'Perplexity'],
  ['Googlebot', 'Google, including AI Overviews and AI Mode'],
  ['Bingbot', 'Bing, which Copilot reads'],
];
const TRAINING_BOTS = ['GPTBot', 'ClaudeBot', 'Google-Extended', 'CCBot'];

// Minified pages often drop attribute quotes, so read attributes in all three forms.
const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([a-zA-Z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)]
  .map((m) => [m[1].toLowerCase(), (m[2] ?? m[3] ?? m[4] ?? '').trim()]));
const tags = (html, name) => (html.match(new RegExp(`<${name}\\b[^>]*>`, 'gi')) || []).map(attrs);
const meta = (html, name) => tags(html, 'meta').find((a) => (a.name || a.property || '').toLowerCase() === name)?.content || '';
const text = (html) => html
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&[a-z#0-9]+;/gi, ' ')
  .replace(/\s+/g, ' ')
  .trim();

export async function runChecks(input) {
  const url = normaliseInput(input);
  const page = await safeGet(url);
  if (page.error || !page.status) {
    return { url: url.href, error: `Could not open ${url.hostname}: ${page.error || 'no answer'}.`, checks: [] };
  }
  const final = new URL(page.url);
  const origin = final.origin;
  const [robots, llms, sitemap] = await Promise.all([
    safeGet(`${origin}/robots.txt`),
    safeGet(`${origin}/llms.txt`),
    safeGet(`${origin}/sitemap.xml`),
  ]);

  const html = page.body || '';
  const checks = [];
  const add = (id, label, status, detail, fix = '') => checks.push({ id, label, status, detail, fix });

  add('opens', 'The page opens', page.status === 200 ? 'pass' : 'fail',
    `${final.href} answered ${page.status}.`, page.status === 200 ? '' : 'Make the home page answer 200.');
  add('https', 'Served over HTTPS', final.protocol === 'https:' ? 'pass' : 'fail',
    final.protocol === 'https:' ? 'Yes.' : 'The page ended on plain http.', 'Redirect http to https.');

  let groups = [];
  const robotsFound = robots.status === 200 && !/<html|<!doctype/i.test(robots.body || '');
  if (robotsFound) groups = parseRobots(robots.body);
  const path = final.pathname || '/';
  const blocked = SEARCH_BOTS.filter(([bot]) => !robotsDecision(groups, bot, path).allowed);
  add('ai-search', 'AI search engines may read it', blocked.length ? 'fail' : 'pass',
    blocked.length
      ? `robots.txt blocks ${blocked.map(([b, who]) => `${b} (${who})`).join(', ')}.`
      : robotsFound ? 'robots.txt lets every AI search crawler in.' : 'No robots.txt, so every crawler may read it.',
    blocked.length ? `Remove the Disallow rules for ${blocked.map(([b]) => b).join(', ')} in robots.txt.` : '');
  const trainingBlocked = TRAINING_BOTS.filter((bot) => !robotsDecision(groups, bot, path).allowed);
  add('training', 'Model training crawlers', 'info',
    trainingBlocked.length ? `You block ${trainingBlocked.join(', ')}. That is your choice and does not hide you from AI search.`
      : 'Allowed. Blocking them would not hide you from AI search either.');

  const words = text(html).split(' ').filter(Boolean).length;
  add('no-js', 'Readable without JavaScript', words >= 150 ? 'pass' : words >= 40 ? 'warn' : 'fail',
    `${words} words in the HTML before any script runs.`,
    words >= 150 ? '' : 'Many AI crawlers do not run JavaScript. Render the main text on the server.');

  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/\s+/g, ' ').trim() || '';
  add('title', 'Has a title', title ? 'pass' : 'fail', title ? `"${title}"` : 'No <title>.', 'Add a title that says what the business does.');
  const desc = meta(html, 'description');
  add('description', 'Has a meta description', desc ? 'pass' : 'warn', desc ? `"${desc.slice(0, 160)}"` : 'None.',
    'Add one sentence saying who it is for and what it does.');
  const h1s = (html.match(/<h1[\s>]/gi) || []).length;
  add('h1', 'One main heading (H1)', h1s === 1 ? 'pass' : 'warn', `${h1s} H1 tag(s).`, h1s === 1 ? '' : 'Use exactly one H1.');
  const canonical = tags(html, 'link').find((a) => (a.rel || '').toLowerCase().split(/\s+/).includes('canonical'))?.href || '';
  add('canonical', 'Says which URL is the real one', canonical ? 'pass' : 'warn', canonical || 'No canonical link.',
    'Add <link rel="canonical"> pointing at this page.');
  const ld = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter((m) => (attrs(m[1]).type || '').toLowerCase() === 'application/ld+json').map((m) => m[2]);
  const types = ld.flatMap((s) => { try { const j = JSON.parse(s); return [j].flat().flatMap((x) => x['@graph'] || [x]).map((x) => x['@type']).flat(); } catch { return []; } }).filter(Boolean);
  add('schema', 'Tells machines who you are (schema)', types.length ? 'pass' : 'warn',
    types.length ? `JSON-LD types: ${[...new Set(types)].join(', ')}.` : 'No JSON-LD found.',
    'Add Organization (and WebSite) JSON-LD with your name, logo and profiles.');
  const sitemapInRobots = /^\s*sitemap:/im.test(robotsFound ? robots.body : '');
  const sitemapOk = sitemapInRobots || (sitemap.status === 200 && /<(urlset|sitemapindex)/i.test(sitemap.body || ''));
  add('sitemap', 'Has a sitemap', sitemapOk ? 'pass' : 'warn', sitemapOk ? 'Found.' : 'No sitemap at /sitemap.xml or in robots.txt.',
    'Publish /sitemap.xml and name it in robots.txt.');
  const llmsOk = llms.status === 200 && !/<html|<!doctype/i.test(llms.body || '');
  add('llms', 'llms.txt (optional)', 'info', llmsOk ? 'Found.' : 'Not found. It is optional: no major engine requires it.');

  const scored = checks.filter((c) => c.status !== 'info');
  const passed = scored.filter((c) => c.status === 'pass').length;
  return { url: final.href, host: final.hostname, score: { passed, total: scored.length }, checks };
}
