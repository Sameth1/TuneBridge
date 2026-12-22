import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveMusicUrl } from './resolve.js';

test('a catalog that never answers does not hold up the others', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (url, { signal } = {}) => {
    const href = String(url);
    const json = value => Promise.resolve(new Response(JSON.stringify(value)));
    if (href.includes('itunes.apple.com/lookup')) return json({ results: [{ wrapperType: 'track', trackId: 594786564, trackName: 'Divane', artistName: 'Yaşar', collectionName: 'Divane', trackTimeMillis: 232000 }] });
    if (href.includes('api.deezer.com/search')) return json({ data: [{ id: 7, title: 'Divane', artist: { name: 'Yaşar' }, album: { title: 'Divane' }, duration: 232, link: 'https://www.deezer.com/track/7' }] });
    // Everything else hangs until its own timeout.
    return new Promise((resolve, reject) => signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))));
  };
  const started = Date.now();
  try {
    const result = await resolveMusicUrl('https://music.apple.com/tr/song/594786564', 'tr');
    const match = Object.fromEntries(result.platforms.map(platform => [platform.id, platform.match]));
    assert.equal(match.apple, 'exact');
    assert.equal(match.deezer, 'exact');
    assert.equal(match.spotify, 'search');
    assert.ok(Date.now() - started < 18_000, `took ${Date.now() - started} ms`);
  } finally { globalThis.fetch = original; }
});
