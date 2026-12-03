// Fetch a URL a stranger typed, without letting them reach your own network (SSRF).
// The IP is checked inside the socket's own DNS lookup, so a hostname cannot pass the
// check and then resolve somewhere private (DNS rebinding). Every redirect is re-checked.
import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

const MAX_BYTES = 1_500_000;
const IDLE_MS = 8000;
const DEADLINE_MS = 15_000; // for the whole request, redirects included: a slow drip cannot hold a socket open
const MAX_REDIRECTS = 4;
export const USER_AGENT = 'OneBoxChecker/1.0 (+https://github.com)';

// Tests and local development name the private hosts they need; every other host is checked.
const allowed = (host) => (process.env.CHECKER_ALLOW_HOSTS || '').split(',').map((h) => h.trim()).filter(Boolean).includes(host);

// BlockList matches IPv4 rules against IPv4-mapped IPv6 in every spelling (::ffff:7f00:1 is
// 127.0.0.1), which a text pattern misses. Never add ::ffff:0:0/96: it would block all of IPv4.
const BLOCKED = new net.BlockList();
for (const [base, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
]) BLOCKED.addSubnet(base, bits, 'ipv4');
for (const [base, bits] of [
  ['::', 96],            // unspecified, loopback and IPv4-compatible (::7f00:1)
  ['64:ff9b::', 96], ['64:ff9b:1::', 48], // NAT64, which can reach IPv4 inside your network
  ['100::', 64], ['2001::', 32], ['2001:db8::', 32], ['2002::', 16], // discard, Teredo, docs, 6to4
  ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8],
]) BLOCKED.addSubnet(base, bits, 'ipv6');

export function isPrivateIp(ip) {
  const addr = String(ip).replace(/^\[|\]$/g, '');
  const family = net.isIP(addr);
  if (!family) return true;
  return BLOCKED.check(addr, family === 4 ? 'ipv4' : 'ipv6');
}

function guardedLookup(hostname, options, callback) {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err);
    const bad = addresses.find((a) => isPrivateIp(a.address));
    if (bad && !allowed(hostname)) {
      const e = new Error(`refused: ${hostname} resolves to a private address`);
      e.code = 'EPRIVATE';
      return callback(e);
    }
    const first = addresses[0];
    if (options.all) return callback(null, addresses);
    callback(null, first.address, first.family);
  });
}

/** Turn what a person typed into a URL, or throw a message you can show them. */
export function normaliseInput(raw) {
  let s = String(raw ?? '').trim();
  if (!s) throw new Error('Type a website address.');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = `https://${s}`;
  let u;
  try { u = new URL(s); } catch { throw new Error('That does not look like a website address.'); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('Only http and https addresses.');
  if (u.username || u.password) throw new Error('Leave the username and password out of the address.');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (u.port && !['80', '443'].includes(u.port) && !allowed(host)) throw new Error('Only the standard web ports.');
  if (!allowed(host)) {
    if (net.isIP(host) && isPrivateIp(host)) throw new Error('That address is private.');
    if (/^(localhost|.*\.local|.*\.internal|.*\.localhost)$/i.test(host)) throw new Error('That address is private.');
  }
  return u;
}

function once(url, deadline) {
  return new Promise((resolve, reject) => {
    const left = deadline - Date.now();
    if (left <= 0) return reject(new Error('timed out'));
    const lib = url.protocol === 'https:' ? https : http;
    const req = lib.request(url, {
      method: 'GET',
      lookup: guardedLookup,
      headers: { 'user-agent': USER_AGENT, accept: 'text/html,text/plain,*/*;q=0.5' },
      timeout: IDLE_MS,
    }, (res) => {
      const chunks = [];
      let size = 0;
      res.on('data', (c) => {
        size += c.length;
        if (size > MAX_BYTES) { req.destroy(); resolve({ res, body: Buffer.concat(chunks).toString('utf8'), truncated: true }); return; }
        chunks.push(c);
      });
      res.on('end', () => resolve({ res, body: Buffer.concat(chunks).toString('utf8'), truncated: false }));
      res.on('error', reject);
    });
    const timer = setTimeout(() => req.destroy(new Error('timed out')), left);
    req.on('close', () => clearTimeout(timer));
    req.on('timeout', () => req.destroy(new Error('timed out')));
    req.on('error', reject);
    req.end();
  });
}

/** GET with redirects re-checked. Resolves to { status, url, headers, body } or { error }. */
export async function safeGet(input) {
  // A URL object goes through the same check as typed text: no caller can skip it.
  let url;
  try { url = normaliseInput(input instanceof URL ? input.href : input); } catch (e) { return { error: e.message, url: String(input) }; }
  const deadline = Date.now() + DEADLINE_MS;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let out;
    try { out = await once(url, deadline); } catch (e) { return { error: e.code === 'EPRIVATE' ? 'private address' : e.message, url: url.href }; }
    const { res, body } = out;
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
      try { url = normaliseInput(new URL(res.headers.location, url).href); } catch (e) { return { error: e.message, url: url.href }; }
      continue;
    }
    return { status: res.statusCode, url: url.href, headers: res.headers, body };
  }
  return { error: 'too many redirects', url: url.href };
}
