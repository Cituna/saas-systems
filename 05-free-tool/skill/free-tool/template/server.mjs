// One-box checker: a page with one input, an answer in seconds, and the signup right after it.
// No dependencies. Run: node server.mjs   (PORT, HOST, DATA_DIR, SIGNUP_WEBHOOK, STATS_KEY, TRUST_PROXY are optional)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runChecks } from './lib/checks.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const DATA = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
const CONFIG = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
fs.mkdirSync(DATA, { recursive: true });

const STATS_FILE = path.join(DATA, 'stats.json');
const stats = fs.existsSync(STATS_FILE) ? JSON.parse(fs.readFileSync(STATS_FILE, 'utf8')) : { visits: 0, checks: 0, signups: 0 };
const bump = (k) => { stats[k] += 1; fs.writeFileSync(STATS_FILE, JSON.stringify(stats)); };
const BOT_UA = /bot|crawl|spider|slurp|preview|headless|monitor|curl|wget|python|node-fetch/i;

// A small per-IP limit so the checker cannot be used to hammer other sites.
const hits = new Map();
function limited(ip, max = Number(process.env.CHECKS_PER_MINUTE || 10)) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > max;
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, times] of hits) if (!times.some((t) => now - t < 60_000)) hits.delete(ip);
}, 60_000).unref();

// Behind one proxy, the last X-Forwarded-For entry is the one your proxy added. The first is
// whatever the client sent, so trusting it lets anyone pick a new IP per request.
const clientIp = (req) => (process.env.TRUST_PROXY === '1' && req.headers['x-forwarded-for']?.split(',').at(-1).trim()) || req.socket.remoteAddress;

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const send = (res, status, body, type = 'application/json') => {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};
const csv = (v) => `"${String(v ?? '').replace(/"/g, '""').replace(/^[=+\-@]/, "'$&")}"`;

function readBody(req, limit = 10_000) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > limit) { req.destroy(); reject(new Error('too large')); } });
    req.on('end', () => resolve(data));
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  const ip = clientIp(req);
  try {
    if (req.method === 'GET' && url.pathname === '/api/check') {
      if (limited(ip)) return send(res, 429, { error: 'Too many checks. Try again in a minute.' });
      bump('checks');
      try {
        return send(res, 200, await runChecks(url.searchParams.get('url')));
      } catch (e) {
        return send(res, 400, { error: e.message });
      }
    }
    if (req.method === 'POST' && url.pathname === '/api/signup') {
      if (limited(`signup:${ip}`, 5)) return send(res, 429, { error: 'Too many tries. Try again in a minute.' });
      let body;
      try { body = JSON.parse((await readBody(req)) || '{}'); } catch { return send(res, 400, { error: 'Bad request.' }); }
      const email = String(body.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) return send(res, 400, { error: 'That email does not look right.' });
      const site = String(body.site || '').slice(0, 300);
      const score = String(body.score || '').slice(0, 20);
      const file = path.join(DATA, 'signups.csv');
      if (!fs.existsSync(file)) fs.writeFileSync(file, 'time,email,site,score\n');
      fs.appendFileSync(file, [new Date().toISOString(), email, site, score].map(csv).join(',') + '\n');
      bump('signups');
      if (process.env.SIGNUP_WEBHOOK) {
        fetch(process.env.SIGNUP_WEBHOOK, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, site, score }) })
          .catch((e) => console.error('webhook failed:', e.message));
      }
      // The email stays out of the URL, where it would land in logs, history and analytics.
      const next = CONFIG.cta?.url ? `${CONFIG.cta.url}${CONFIG.cta.url.includes('?') ? '&' : '?'}site=${encodeURIComponent(site)}` : '';
      return send(res, 200, { ok: true, next });
    }
    if (req.method === 'GET' && url.pathname === '/api/stats') {
      if (!process.env.STATS_KEY || url.searchParams.get('key') !== process.env.STATS_KEY) return send(res, 404, { error: 'not found' });
      return send(res, 200, { ...stats, signup_rate: stats.visits ? +(stats.signups / stats.visits).toFixed(3) : 0 });
    }
    if (req.method === 'GET' && url.pathname === '/config.json') {
      const { product, headline, sub, placeholder, button, cta } = CONFIG;
      return send(res, 200, { product, headline, sub, placeholder, button, cta: { text: cta?.text, button: cta?.button } });
    }
    if (req.method === 'GET') {
      const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      const file = path.resolve(PUBLIC, rel);
      if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(res, 404, 'Not found', 'text/plain');
      if (rel === 'index.html' && !BOT_UA.test(req.headers['user-agent'] || '')) bump('visits');
      return send(res, 200, fs.readFileSync(file), TYPES[path.extname(file)] || 'application/octet-stream');
    }
    send(res, 405, { error: 'method not allowed' });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: 'Something broke on our side.' });
  }
});

const port = Number(process.env.PORT || 8787);
const host = process.env.HOST || '127.0.0.1'; // local only unless you say otherwise (the Dockerfile does)
server.listen(port, host, () => console.log(`checker on http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`));
