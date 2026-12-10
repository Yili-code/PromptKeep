import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categoryOf, classifyHealth, matchesSearch, normalizeUrl, sortLinks } from '../src/lib/library.ts';
import { getSiteInfo, checkLink } from '../src/lib/siteInfo.ts';

test('normalizes domains and preserves query and fragment', () => {
  assert.equal(normalizeUrl(' Example.COM./path?q=1#detail '), 'https://example.com/path?q=1#detail');
  assert.equal(normalizeUrl('example.com:443/path'), 'https://example.com/path');
  assert.equal(normalizeUrl('http://example.com:80'), 'http://example.com/');
  assert.equal(normalizeUrl('https://台灣.tw/').startsWith('https://xn--'), true);
});

test('rejects unsafe protocols, private hostnames, IPs, credentials and custom ports', () => {
  for (const url of [
    'javascript:alert(1)', 'ftp://example.com', 'https://user@example.com',
    'https://127.1', 'https://[::1]', 'https://0x7f000001',
    'https://169.254.169.254/', 'https://localhost', 'https://demo.internal.',
    'https://example.com:6500', 'https://example.com\\x', 'https://a..com',
  ]) assert.throws(() => normalizeUrl(url), { name: 'Error' }, url);
});

test('sorts pinned items first and applies every requested sort within each group', () => {
  const first = { id: 'a', pinned: false, title: 'Zulu', createdAt: 1, lastOpenedAt: 3, openCount: 1, sortOrder: 1 };
  const second = { id: 'b', pinned: false, title: 'Alpha', createdAt: 2, lastOpenedAt: 1, openCount: 2, sortOrder: 2 };
  const pinned = { ...first, id: 'c', pinned: true };
  const source = [second, pinned, first];
  for (const [mode, expected] of Object.entries({
    newest: 'cba', oldest: 'cab', recent: 'cab', frequent: 'cba', manual: 'cab', name: 'cba',
  })) assert.equal(sortLinks(source, mode).map(item => item.id).join(''), expected);
  assert.equal(source.map(item => item.id).join(''), 'bca');
});

test('searches case-insensitively and treats missing category references as uncategorized', () => {
  const categories = [{ id: 'a', name: 'JavaScript' }];
  assert.equal(categoryOf('missing', categories), undefined);
  assert.equal(categoryOf(undefined, categories), undefined);
  assert.equal(matchesSearch(' script ', undefined, categoryOf('a', categories)?.name), true);
  assert.equal(matchesSearch('SQL', undefined, 'JavaScript'), false);
});

test('health distinguishes success, 404/410, and inconclusive HTTP results', () => {
  for (const status of [200, 204]) assert.equal(classifyHealth(status).health, 'healthy');
  for (const status of [404, 410]) assert.equal(classifyHealth(status).health, 'broken');
  for (const status of [301, 302, 401, 403, 429, 500, 503]) assert.equal(classifyHealth(status).health, 'unknown');
});

test('metadata reads bounded HTML and raster icons through credential-free browser requests', async t => {
  const urls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    urls.push(url);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    assert.equal(options.referrerPolicy, 'no-referrer');
    if (url.endsWith('/favicon.ico')) return new Response(Uint8Array.of(1, 2, 3), { headers: { 'content-type': 'image/x-icon' } });
    return new Response('<html><head><title>Project &amp; Docs</title></head>', { headers: { 'content-type': 'text/html' } });
  });
  const result = await getSiteInfo('https://example.com/path?x=1', AbortSignal.timeout(1000));
  assert.equal(result.title, 'Project & Docs');
  assert.equal(result.favicon, 'data:image/x-icon;base64,AQID');
  assert.deepEqual(urls, ['https://example.com/path?x=1', 'https://example.com/favicon.ico']);
});

test('retains fallback metadata when requests fail or exceed the icon size limit', async t => {
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.endsWith('/favicon.ico')) return new Response(new Uint8Array(9000), { headers: { 'content-type': 'image/png' } });
    throw new TypeError('CORS');
  });
  assert.deepEqual(await getSiteInfo('https://example.com/', AbortSignal.timeout(1000)), { title: '', favicon: '' });
});

test('checks HEAD, retries an unsupported method, and treats blocked redirects and timeout as inconclusive', async t => {
  const methods = [];
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    methods.push(options.method);
    return new Response(null, { status: options.method === 'HEAD' ? 405 : 410 });
  });
  assert.equal((await checkLink('https://example.com/', AbortSignal.timeout(1000))).health, 'broken');
  assert.deepEqual(methods, ['HEAD', 'GET']);
  t.mock.restoreAll();
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('Redirect denied'); });
  assert.equal((await checkLink('https://example.com/', AbortSignal.timeout(1000))).health, 'unknown');
  assert.equal((await checkLink('http://127.0.0.1/', AbortSignal.timeout(1000))).health, 'unknown');
  assert.equal(fetch.mock.callCount(), 1);
  t.mock.restoreAll();
  t.mock.method(globalThis, 'fetch', async (_url, { signal }) => { signal.throwIfAborted(); });
  assert.equal((await checkLink('https://example.com/', AbortSignal.abort())).health, 'unknown');
});
