import { createRemoteJWKSet, jwtVerify } from 'jose';
import { readSocialPost } from './social.js';

const keys = createRemoteJWKSet(new URL(
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
));

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    if (!origin || !env.ALLOWED_ORIGINS.split(',').includes(origin)) return new Response(null, { status: 403 });
    const headers = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Cache-Control': 'no-store',
      Vary: 'Origin',
    };
    const reply = (data, status = 200) => Response.json(data, { status, headers });
    if (new URL(request.url).pathname !== '/resolve') return reply(null, 404);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return reply(null, 405);

    const token = request.headers.get('Authorization')?.match(/^Bearer ([\w.-]+)$/)?.[1];
    if (!token || token.length > 8192) return reply(null, 401);
    try {
      await jwtVerify(token, keys, {
        algorithms: ['RS256'],
        issuer: 'https://securetoken.google.com/' + env.FIREBASE_PROJECT_ID,
        audience: env.FIREBASE_PROJECT_ID,
        requiredClaims: ['sub', 'iat', 'exp'],
      });
    } catch { return reply(null, 401); }
    const reader = request.body?.getReader();
    if (!reader) return reply(null, 400);
    const decoder = new TextDecoder();
    let body = '';
    let bytes = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        bytes += value.length;
        if (bytes > 8192) return reply(null, 413);
        body += decoder.decode(value, { stream: true });
      }
      return reply(await readSocialPost(JSON.parse(body + decoder.decode())?.url));
    } catch { return reply(null, 400); }
    finally { void reader.cancel().catch(() => {}); }
  },
};
