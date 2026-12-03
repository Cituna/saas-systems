import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runChecks } from '../lib/checks.mjs';
import { startFixture } from './fixture.mjs';

test('the example check reads a site and explains each result', async () => {
  const { server, base } = await startFixture();
  process.env.CHECKER_ALLOW_HOSTS = '127.0.0.1';
  try {
    const r = await runChecks(base);
    const by = Object.fromEntries(r.checks.map((c) => [c.id, c]));
    assert.equal(by.opens.status, 'pass');
    assert.equal(by['ai-search'].status, 'fail');
    assert.match(by['ai-search'].detail, /OAI-SearchBot/);
    assert.match(by['ai-search'].fix, /OAI-SearchBot/);
    assert.equal(by['no-js'].status, 'pass');
    assert.equal(by.title.status, 'pass');
    assert.equal(by.description.status, 'pass');
    assert.equal(by.h1.status, 'warn');
    assert.equal(by.canonical.status, 'pass');
    assert.equal(by.schema.status, 'pass');
    assert.equal(by.sitemap.status, 'pass');
    assert.equal(by.https.status, 'fail');
    assert.deepEqual(r.score, { passed: 7, total: 10 });
  } finally {
    delete process.env.CHECKER_ALLOW_HOSTS;
    server.close();
  }
});
