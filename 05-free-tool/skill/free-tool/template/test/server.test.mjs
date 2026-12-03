import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startFixture } from './fixture.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('page, check, signup and stats work end to end', async () => {
  const { server: site, base } = await startFixture();
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'checker-'));
  const port = 20000 + Math.floor(Math.random() * 20000);
  const app = spawn(process.execPath, ['server.mjs'], {
    cwd: ROOT, env: { ...process.env, PORT: String(port), DATA_DIR: data, STATS_KEY: 'k', CHECKER_ALLOW_HOSTS: '127.0.0.1' },
  });
  try {
    await new Promise((resolve) => app.stdout.on('data', (d) => String(d).includes('checker on') && resolve()));
    const url = `http://127.0.0.1:${port}`;
    const page = await fetch(url + '/', { headers: { 'user-agent': 'Mozilla/5.0' } }).then((r) => r.text());
    assert.match(page, /<input id="site"/);
    const check = await fetch(`${url}/api/check?url=${encodeURIComponent(base)}`).then((r) => r.json());
    assert.equal(check.score.total, 10);
    const bad = await fetch(url + '/api/signup', { method: 'POST', body: JSON.stringify({ email: 'nope' }) });
    assert.equal(bad.status, 400);
    const ok = await fetch(url + '/api/signup', { method: 'POST', body: JSON.stringify({ email: 'Ana@Example.com', site: '=HYPERLINK("x")', score: '7/10' }) }).then((r) => r.json());
    assert.equal(ok.ok, true);
    assert.doesNotMatch(ok.next, /ana@example\.com|email=/i);
    const rows = fs.readFileSync(path.join(data, 'signups.csv'), 'utf8').trim().split('\n');
    assert.equal(rows.length, 2);
    assert.match(rows[1], /"ana@example.com","'=HYPERLINK/);
    const stats = await fetch(`${url}/api/stats?key=k`).then((r) => r.json());
    assert.deepEqual([stats.visits, stats.checks, stats.signups], [1, 1, 1]);
    assert.equal((await fetch(`${url}/api/stats?key=wrong`)).status, 404);
    assert.equal((await fetch(`${url}/../server.mjs`)).status, 404);
  } finally {
    app.kill();
    site.close();
  }
});

test('behind a proxy, a client cannot dodge the rate limit by rewriting X-Forwarded-For', async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'checker-'));
  const port = 20000 + Math.floor(Math.random() * 20000);
  const app = spawn(process.execPath, ['server.mjs'], {
    cwd: ROOT, env: { ...process.env, PORT: String(port), DATA_DIR: data, TRUST_PROXY: '1', CHECKS_PER_MINUTE: '2' },
  });
  try {
    await new Promise((resolve) => app.stdout.on('data', (d) => String(d).includes('checker on') && resolve()));
    const codes = [];
    for (let i = 1; i <= 3; i++) {
      const r = await fetch(`http://127.0.0.1:${port}/api/check?url=`, { headers: { 'x-forwarded-for': `10.0.0.${i}, 203.0.113.7` } });
      codes.push(r.status);
    }
    assert.deepEqual(codes, [400, 400, 429]);
  } finally {
    app.kill();
  }
});
