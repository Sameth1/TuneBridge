// App Store screenshots: the real interface at Apple's sizes, showing an invented song with its own cover.
// Needs Playwright (npx playwright install chromium). Run: node tools/store-screenshots.mjs
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { handler } from '../server.js';
import { PLATFORMS } from '../lib.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const output = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'mobile', 'store', 'screenshots');
const SIZES = { iphone: { width: 440, height: 956, scale: 3 }, ipad: { width: 1032, height: 1376, scale: 2 } };
const cover = (a, b, c) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="${a}"/><circle cx="300" cy="330" r="170" fill="${b}"/><path d="M0 400q150-60 300 0t300 0v200H0z" fill="${c}"/><path d="M0 480q150-60 300 0t300 0v120H0z" fill="${a}"/></svg>`)}`;
const COVER = cover('#12355b', '#ff8a5b', '#2f6f8f');
const SONGS = { en: ['Harbour Lights', 'The Paper Lanterns'], tr: ['Liman Işıkları', 'Kâğıt Fenerler'] };
const PAST = { en: [['Slow Morning', 'Ada Vale', cover('#2f4538', '#e9d8a6', '#94a684')], ['Second Avenue', 'North & Pine', cover('#5a1f3d', '#f2b5a7', '#a13d63')]], tr: [['Ağır Sabah', 'Ada Vadi', cover('#2f4538', '#e9d8a6', '#94a684')], ['İkinci Cadde', 'Kuzey ve Çam', cover('#5a1f3d', '#f2b5a7', '#a13d63')]] };
const LINK = 'https://music.apple.com/us/song/1000000001';

const server = http.createServer(handler).listen(0);
const base = `http://localhost:${server.address().port}`;
const browser = await chromium.launch();
await Promise.all(Object.entries(SIZES).flatMap(([device, size]) => ['en', 'tr'].map(async language => {
  const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.scale, reducedMotion: 'reduce', locale: language === 'tr' ? 'tr-TR' : 'en-US' });
  const [title, artist] = SONGS[language];
  await context.addInitScript(({ past, song }) => {
    navigator.share = async () => {};
    const saved = [[...song], ...past].map(([name, by, artwork], i) => ({ url: `https://music.apple.com/us/song/${i + 1}`, title: name, artist: by, artwork, kind: 'track' }));
    localStorage.setItem('tunebridge-history-enabled', '1');
    localStorage.setItem('tunebridge-history', JSON.stringify(saved));
    localStorage.setItem('tunebridge-preferred-platform', 'none');
  }, { past: PAST[language], song: [title, artist, COVER] });
  const page = await context.newPage();
  await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.TUNEBRIDGE = { app: true };' }));
  await page.route('**/api/resolve*', route => route.fulfill({ json: { kind: 'track', song: { title, artist, album: title, artwork: COVER, duration: 214000 }, platforms: PLATFORMS.map(platform => ({ ...platform, url: '#', exact: true, match: 'exact' })) } }));
  const folder = path.join(output, device, language);
  await fs.mkdir(folder, { recursive: true });
  // The status bar's height, which env(safe-area-inset-top) supplies on a device.
  const inset = () => page.evaluate(top => document.documentElement.style.setProperty('--safe-area-inset-top', top), device === 'iphone' ? '59px' : '24px');
  const shot = async name => { await page.mouse.move(0, 0); await page.screenshot({ path: path.join(folder, name) }); };
  await page.goto(base);
  await inset();
  await shot('1-home.png');
  await page.fill('#music-url', LINK);
  await page.click('#submit-button');
  await page.waitForSelector('.platform');
  await shot('2-share.png');
  await page.goto(`${base}/s?url=${encodeURIComponent(LINK)}`);
  await page.waitForSelector('.platform');
  await inset();
  await shot('3-listen.png');
})));
await browser.close();
server.close();
console.log(`Screenshots in ${output}`);
