import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPrivateIp, normaliseInput, safeGet } from '../lib/safeFetch.mjs';
import { startFixture } from './fixture.mjs';

test('private and reserved addresses are recognised', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1',
    '::ffff:7f00:1', '::ffff:a9fe:a9fe', '[::ffff:7f00:1]', '::7f00:1', '::', 'fec0::1', '64:ff9b::a9fe:a9fe', '64:ff9b:1::1']) {
    assert.equal(isPrivateIp(ip), true, ip);
  }
  for (const ip of ['93.184.215.14', '1.1.1.1', '8.8.8.8', '::ffff:808:808', '2606:4700:4700::1111']) assert.equal(isPrivateIp(ip), false, ip);
});

test('typed input is normalised, and private targets are refused before any request', () => {
  delete process.env.CHECKER_ALLOW_HOSTS;
  assert.equal(normaliseInput('example.com').href, 'https://example.com/');
  for (const bad of ['http://127.0.0.1/', 'localhost', 'http://169.254.169.254/latest/', 'ftp://example.com', 'http://user:pw@example.com', 'https://example.com:8443', 'http://[::1]/', '',
    'http://[::ffff:127.0.0.1]/', 'http://[::ffff:169.254.169.254]/latest/meta-data/', 'http://[::ffff:7f00:1]/', 'http://2130706433/']) {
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

test('a URL object gets the same check as typed text', async () => {
  delete process.env.CHECKER_ALLOW_HOSTS;
  const r = await safeGet(new URL('http://[::ffff:169.254.169.254]/latest/meta-data/'));
  assert.equal(r.error, 'That address is private.');
});
