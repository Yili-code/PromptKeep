import assert from 'node:assert/strict';
import test from 'node:test';
import { readSocialPost } from './social.js';

const html = markup => new Response('<html><head>' + markup + '</head></html>', {
  headers: { 'content-type': 'text/html' },
});

test('resolves a Threads share link and extracts the original public caption', async () => {
  const original = 'https://www.threads.com/@creator/post/ABC123';
  const requested = [];
  const result = await readSocialPost('https://www.threads.net/share/example?tracking=1', async url => {
    requested.push(url);
    return requested.length === 1 ? Response.redirect(original + '?tracking=2') :
      html('<meta name="description" content="Internships &amp; fellowships">');
  });
  assert.deepEqual(requested, ['https://www.threads.com/share/example', original]);
  assert.deepEqual(result, { url: original, caption: 'Internships & fellowships' });
});

test('extracts the Instagram Reel caption without engagement counters', async () => {
  const url = 'https://www.instagram.com/reel/ABC123/';
  const result = await readSocialPost(url, async () =>
    html('<meta property="og:description" content="42 likes - maker on December 15, 2026: &quot;An SVG profile animation.&quot;.">'));
  assert.deepEqual(result, { url, caption: 'An SVG profile animation.' });
});

test('does not follow a redirect outside public posts or use generic Instagram metadata', async () => {
  let calls = 0;
  assert.equal(await readSocialPost('https://www.instagram.com/share/example', async () => {
    calls++;
    return Response.redirect('https://example.com/reel/other');
  }), null);
  assert.equal(calls, 1);
  const url = 'https://www.instagram.com/reel/ABC123/';
  assert.deepEqual(await readSocialPost(url, async () => html('<meta name="description" content="Log in to Instagram">')), {
    url, caption: '',
  });
});
