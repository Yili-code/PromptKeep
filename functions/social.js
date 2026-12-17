import { parse } from 'parse5';

function socialUrl(value) {
  if (typeof value !== 'string' || value.length > 4096) return;
  let url;
  try { url = new URL(value); } catch { return; }
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return;
  const host = url.hostname;
  const instagram = /^(www\.)?instagram\.com$/.test(host);
  if (!instagram && !/^(www\.)?threads\.(com|net)$/.test(host)) return;
  const canonical = instagram ? /^\/(?:p|reel|tv)\/[\w-]+\/?$/ : /^\/@[\w.]+\/post\/[\w-]+\/?$/;
  const share = instagram ? /^\/share\/(?:(?:reel|p)\/)?[\w-]+\/?$/ : /^\/share\/[\w-]+\/?$/;
  if (!canonical.test(url.pathname) && !share.test(url.pathname)) return;
  return { url: 'https://www.' + (instagram ? 'instagram.com' : 'threads.com') + url.pathname, instagram, canonical: canonical.test(url.pathname) };
}

function metadata(html, page) {
  const head = parse(html).childNodes.find(node => node.tagName === 'html')?.childNodes.find(node => node.tagName === 'head');
  const values = new Map();
  let canonical;
  for (const node of head?.childNodes ?? []) {
    const attrs = Object.fromEntries((node.attrs ?? []).map(({ name, value }) => [name, value]));
    if (node.tagName === 'meta' && attrs.content) values.set(attrs.property || attrs.name, attrs.content);
    if (node.tagName === 'link' && attrs.rel === 'canonical') canonical = attrs.href;
  }
  const target = socialUrl(canonical || values.get('og:url'));
  if (target?.canonical && target.instagram === page.instagram && target.url !== page.url &&
      target.url.replace(/\/$/, '') !== page.url.replace(/\/$/, '')) return { target };
  if (!page.canonical) return {};
  let caption = '';
  for (const key of ['og:description', 'description', 'twitter:description']) {
    const value = (values.get(key) ?? '').trim();
    const instagramCaption = /^[^\n]{0,350} on .{1,80}?:\s*["“]([\s\S]+?)["”]\.??\s*$/.exec(value);
    const candidate = (page.instagram ? instagramCaption?.[1] : value)?.trim();
    if (candidate && !/^(?:log in|sign up|join threads|see photos and videos|threads,? an instagram app)\b/i.test(candidate) &&
        !/^see (?:this|instagram) (?:post|reel|photos)/i.test(candidate)) {
      caption = candidate.slice(0, 4000);
      break;
    }
  }
  return { caption };
}

async function readHead(response) {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let html = '';
  let size = 0;
  try {
    while (size < 1048576 && !/<\/head\s*>/i.test(html)) {
      const { value, done } = await reader.read();
      if (done) break;
      html += decoder.decode(value.subarray(0, 1048576 - size), { stream: true });
      size += value.length;
    }
    html += decoder.decode();
    const end = /<\/head\s*>/i.exec(html);
    return end ? html.slice(0, end.index + end[0].length) : html;
  } finally { void reader.cancel().catch(() => {}); }
}

export async function readSocialPost(input, fetchPage = fetch) {
  let page = socialUrl(input);
  if (!page) return null;
  const instagram = page.instagram;
  const signal = AbortSignal.timeout(9500);
  const seen = new Set();
  let resolved = null;
  try {
    for (let hop = 0; page && page.instagram === instagram && hop < 5 && !seen.has(page.url); hop++) {
      seen.add(page.url);
      if (page.canonical) resolved = { url: page.url, caption: '' };
      const response = await fetchPage(page.url, {
        redirect: 'manual', credentials: 'omit', signal,
        headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'text/html' },
      });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        void response.body?.cancel().catch(() => {});
        const location = response.headers.get('location');
        page = location ? socialUrl(new URL(location, page.url).href) : undefined;
        continue;
      }
      if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) {
        void response.body?.cancel().catch(() => {});
        break;
      }
      const { target, caption } = metadata(await readHead(response), page);
      if (target) { page = target; continue; }
      if (resolved && caption) return { ...resolved, caption };
      break;
    }
  } catch { /* A resolved post URL can still be used by Gemini. */ }
  return resolved;
}
