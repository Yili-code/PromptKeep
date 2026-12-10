import { classifyHealth, normalizeUrl, unverifiedLinkReason } from './library.ts';

function publicRequest(url: string, signal: AbortSignal, method = 'GET') {
  return fetch(normalizeUrl(url), {
    method, signal, mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer',
    redirect: 'error', cache: 'no-store',
  });
}

async function readBounded(response: Response, cap: number, truncate = false) {
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array(0);
  const bytes = new Uint8Array(cap);
  let length = 0;
  try {
    while (length < cap) {
      const { value, done } = await reader.read();
      if (done) return bytes.slice(0, length);
      if (length + value.length >= cap && !truncate) throw new Error('Response exceeds limit');
      bytes.set(value.subarray(0, cap - length), length);
      length += Math.min(value.length, cap - length);
    }
    return bytes;
  } finally {
    void reader.cancel().catch(() => {});
  }
}

function declaredIcon(html: string, page: URL) {
  for (const tag of html.matchAll(/<link\b[^>]{1,2048}>/gi)) {
    const attributes = new Map<string, string>();
    for (const [, name, double, single, bare] of tag[0].matchAll(/\s([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
      attributes.set(name.toLowerCase(), double ?? single ?? bare);
    }
    if (!attributes.get('rel')?.toLowerCase().split(/\s+/).includes('icon') || !attributes.get('href')) continue;
    try {
      const icon = new URL(attributes.get('href')!, page);
      if (icon.origin === page.origin) return icon.href;
    } catch { /* Ignore malformed icon paths. */ }
  }
  return '';
}

async function readIcon(url: string, signal: AbortSignal) {
  try {
    const res = await publicRequest(url, signal);
    const type = res.headers.get('content-type')?.split(';')[0] ?? '';
    if (!res.ok || !/^image\/(?:png|webp|x-icon|vnd\.microsoft\.icon)$/.test(type)) {
      void res.body?.cancel().catch(() => {});
      return '';
    }
    const bytes = await readBounded(res, 8192);
    return bytes.length ? 'data:' + type + ';base64,' + btoa(String.fromCharCode(...bytes)) : '';
  } catch { return ''; }
}

export async function getSiteInfo(url: string, signal: AbortSignal) {
  const page = new URL(normalizeUrl(url));
  const fallbackUrl = page.origin + '/favicon.ico';
  const [htmlResult, fallback] = await Promise.allSettled([
    (async () => {
      const res = await publicRequest(page.href, signal);
      if (!res.ok || !res.headers.get('content-type')?.toLowerCase().includes('text/html')) {
        void res.body?.cancel().catch(() => {});
        return '';
      }
      return new TextDecoder().decode(await readBounded(res, 65536, true));
    })(),
    readIcon(fallbackUrl, signal),
  ]);
  const html = htmlResult.status === 'fulfilled' ? htmlResult.value : '';
  const raw = html.match(/<title\b[^>]*>([^<]{1,2048})<\/title\s*>/i)?.[1] ?? '';
  const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  const title = raw.replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, key: string) => entities[key])
    .replace(/\s+/g, ' ').trim().slice(0, 160);
  const icon = declaredIcon(html, page);
  const favicon = icon && icon !== fallbackUrl ? await readIcon(icon, signal) : '';
  return { title, favicon: favicon || (fallback.status === 'fulfilled' ? fallback.value : '') };
}

export async function checkLink(url: string, signal: AbortSignal) {
  try {
    const res = await publicRequest(url, signal, 'HEAD');
    if (res.status === 405 || res.status === 501) {
      const retry = await publicRequest(url, signal);
      void retry.body?.cancel().catch(() => {});
      return classifyHealth(retry.status);
    }
    return classifyHealth(res.status);
  } catch {
    return {
      health: 'unknown' as const,
      healthReason: unverifiedLinkReason,
    };
  }
}
