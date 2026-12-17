import assert from 'node:assert/strict';
import test from 'node:test';
import worker from './worker.js';

const origin = 'https://promptkeep-f16cc.web.app';
const env = { ALLOWED_ORIGINS: origin, FIREBASE_PROJECT_ID: 'promptkeep-f16cc' };
const request = (method, from = origin) =>
  new Request('https://worker.example/resolve', { method, headers: { Origin: from } });

test('allows preflight only from configured Hosting origins', async () => {
  const preflight = await worker.fetch(request('OPTIONS'), env);
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), origin);
  assert.equal((await worker.fetch(request('OPTIONS', 'https://unrelated.example'), env)).status, 403);
});

test('rejects unauthenticated requests before contacting a social site', async () => {
  assert.equal((await worker.fetch(request('POST'), env)).status, 401);
});
