import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPrivateIp, normaliseInput, safeGet } from '../lib/safeFetch.mjs';
import { startFixture } from './fixture.mjs';

test('private and reserved addresses are recognised', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1']) {
    assert.equal(isPrivateIp(ip), true, ip);
  }
  for (const ip of ['93.184.215.14', '1.1.1.1', '2606:4700:4700::1111']) assert.equal(isPrivateIp(ip), false, ip);
});

test('typed input is normalised, and private targets are refused before any request', () => {
  delete process.env.CHECKER_ALLOW_HOSTS;
  assert.equal(normaliseInput('example.com').href, 'https://example.com/');
  for (const bad of ['http://127.0.0.1/', 'localhost', 'http://169.254.169.254/latest/', 'ftp://example.com', 'http://user:pw@example.com', 'https://example.com:8443', 'http://[::1]/', '']) {
    assert.throws(() => normaliseInput(bad), bad);
  }
});

test('a public name that resolves to a private address is refused at connect time', async () => {
  delete process.env.CHECKER_ALLOW_HOSTS;
  const r = await safeGet('http://127.0.0.1.nip.io/');
  assert.equal(r.error, 'private address');
});

test('a redirect to the cloud metadata address is refused', async () => {
  const { server, base } = await startFixture();
  process.env.CHECKER_ALLOW_HOSTS = '127.0.0.1';
  try {
    assert.equal((await safeGet(`${base}/robots.txt`)).status, 200);
    const r = await safeGet(`${base}/hop`);
    assert.equal(r.error, 'That address is private.');
  } finally {
    delete process.env.CHECKER_ALLOW_HOSTS;
    server.close();
  }
});
