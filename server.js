import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolveMusicUrl } from './resolve.js';
import { parseMusicUrl, isShortMusicLink, UserError } from './lib.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const port = Number(process.env.PORT || 3000);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8' };
const cache = new Map();
const CACHE_LIMIT = 500;

// vercel.json sets the same headers on the static files (web.test.js keeps the two in step).
export const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' https: data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Content-Type-Options': 'nosniff'
};

// Lets iPhones with the app installed open https://<site>/s?url=… in it. Needs the Apple Developer team id.
export function appleAppSiteAssociation(teamId) {
  if (!/^[A-Z0-9]{10}$/.test(teamId || '')) return null;
  return { applinks: { details: [{ appIDs: [`${teamId}.com.tunebridgeapp.app`], components: [{ '/': '/s', '?': { url: '?*' } }] }] } };
}

// Only link-preview crawlers read the song's metadata in the page head. Browsers announce a page visit with
// Sec-Fetch-Dest and get the page at once, without waiting for the catalogs; anything unsure gets the metadata.
export function wantsPreview(headers) {
  const agent = String(headers['user-agent'] || '');
  if (/bot|crawl|spider|facebookexternalhit|facebot|whatsapp|preview|slack|skype|embed|vkshare|pinterest/i.test(agent)) return true;
  return headers['sec-fetch-dest'] !== 'document';
}

const isComplete = data => data.platforms.every(platform => platform.match !== 'search');

// A complete answer may be shared from the CDN for an hour, one with missing platforms for five minutes.
function resolveCaching(data) {
  if (!data.song.artist) return 'no-store';
  return `public, max-age=0, s-maxage=${isComplete(data) ? 3600 : 300}`;
}

async function cachedResolve(source, country = 'us') {
  const key = `${country}:${isShortMusicLink(source) ? source.trim() : parseMusicUrl(source).url}`;
  const cached = cache.get(key);
  if (cached && cached.until > Date.now()) return cached.value;
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
  const value = resolveMusicUrl(source, country);
  cache.set(key, { value, until: Date.now() + 60 * 60 * 1000 });
  try {
    const result = await value;
    if (!result.song.artist) cache.set(key, { value: Promise.resolve(result), until: Date.now() + 15_000 });
    // A platform may be missing only because its catalog was slow: look again soon.
    else if (!isComplete(result)) cache.set(key, { value: Promise.resolve(result), until: Date.now() + 5 * 60_000 });
    return result;
  } catch (error) { cache.delete(key); throw error; }
}

function escapeHTML(value) {
  return String(value || '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

// One request handler for both `node server.js` and Vercel's function (api/index.js).
export async function handler(req, res) {
  try {
    // Behind Vercel's proxy the original scheme arrives in x-forwarded-proto.
    const scheme = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0];
    const base = `${scheme}://${req.headers.host || 'localhost'}`;
    const url = new URL(req.url, base);
    if (url.pathname === '/api/resolve') {
      if (req.method !== 'GET') return respond(res, 405, { error: 'Method not allowed' });
      const source = url.searchParams.get('url') || '';
      const requestedCountry = url.searchParams.get('country') || 'us';
      const country = /^[a-z]{2}$/i.test(requestedCountry) ? requestedCountry.toLowerCase() : 'us';
      if (source.length > 1500) return respond(res, 400, { code: 'url_too_long', error: 'The link is too long.' });
      try {
        const data = await cachedResolve(source, country);
        return respond(res, 200, data, resolveCaching(data));
      }
      catch (error) { return respond(res, 400, errorBody(error)); }
    }
    if (url.pathname === '/api/check') {
      try {
        const source = url.searchParams.get('url') || '';
        if (!isShortMusicLink(source)) parseMusicUrl(source);
        return respond(res, 200, { valid: true });
      }
      catch (error) { return respond(res, 400, errorBody(error)); }
    }
    if (url.pathname === '/.well-known/apple-app-site-association') {
      const association = appleAppSiteAssociation(process.env.APPLE_TEAM_ID || process.env.APPLE_MUSIC_TEAM_ID);
      return association ? respond(res, 200, association) : respond(res, 404, { error: 'Not found' });
    }
    // /share is the installed app's share-sheet entry; the page reads the shared text and moves on to /s.
    const file = ['/', '/s', '/share'].includes(url.pathname) ? '/index.html' : url.pathname;
    const filename = path.resolve(root, `.${file}`);
    if (!filename.startsWith(root + path.sep)) return respond(res, 404, { error: 'Not found' });
    let content = await fs.readFile(filename);
    if (url.pathname === '/s' && url.searchParams.has('url') && url.search.length < 5000 && wantsPreview(req.headers)) {
      try {
        const data = await cachedResolve(url.searchParams.get('url'));
        const title = escapeHTML(`${data.song.title} — TuneBridge`);
        const description = escapeHTML(`${data.song.artist || 'Song'} · Open it in your own music app`);
        const image = data.song.artwork ? `<meta property="og:image" content="${escapeHTML(data.song.artwork)}">` : '';
        const publicBase = process.env.PUBLIC_BASE_URL || base;
        const canonical = escapeHTML(new URL(url.pathname + url.search, publicBase).href);
        const metadata = `<meta property="og:type" content="${data.kind === 'album' ? 'music.album' : 'music.song'}"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:url" content="${canonical}">${image}<meta name="twitter:card" content="summary_large_image">`;
        content = Buffer.from(content.toString().replace('</head>', () => `${metadata}</head>`));
      } catch { /* The page still displays a useful error in its UI. */ }
    }
    res.writeHead(200, { 'Content-Type': types[path.extname(filename)] || 'application/octet-stream', 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
    res.end(content);
  } catch (error) {
    if (error.code === 'ENOENT') return respond(res, 404, { error: 'Not found' });
    respond(res, 500, { code: 'server_error', error: 'Server error.' });
  }
}

// Catalog and network failures are not shown verbatim; the browser gets a generic, translatable code.
function errorBody(error) {
  return error instanceof UserError ? { code: error.code, error: error.message } : { code: 'resolve_failed', error: 'The song could not be resolved.' };
}

// The API is public and read-only; the mobile apps call it from their own local origin.
function respond(res, status, data, caching = 'no-store') {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': caching, 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify(data));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  http.createServer(handler).listen(port, () => console.log(`TuneBridge: http://localhost:${port}`));
}
