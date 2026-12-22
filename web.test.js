import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { SECURITY_HEADERS, appleAppSiteAssociation, wantsPreview } from './server.js';
import { typedLink, bridgeLink } from './public/share.js';
import { initialLanguage } from './public/language.js';
import { STRINGS } from './public/i18n.js';

const SITE = 'https://tunebridgeapp.com';

test('reads what people type into the link field', () => {
  assert.equal(typedLink(' open.spotify.com/track/3V9Cf4pENsRh02WTMJ726n?si=x '), 'https://open.spotify.com/track/3V9Cf4pENsRh02WTMJ726n');
  assert.equal(typedLink('Dinle: https://youtu.be/abcdefghijk?si=1'), 'https://youtu.be/abcdefghijk');
  for (const text of ['', 'divane yaşar', 'spotify.com']) assert.equal(typedLink(text), null);
});

test('a TuneBridge link stands for the song inside it', () => {
  const song = 'https://music.apple.com/tr/song/594786564';
  assert.equal(bridgeLink(`${SITE}/s?url=${encodeURIComponent(song)}`, SITE), song);
  assert.equal(bridgeLink(`tunebridge://share?url=${encodeURIComponent(song)}`, SITE), song);
  assert.equal(bridgeLink(song, SITE), null);
  assert.equal(bridgeLink(`https://example.com/s?url=${encodeURIComponent(song)}`, SITE), null);
});

test('the stored language wins, then the device language, then English', () => {
  assert.equal(initialLanguage(['en', 'tr'], 'en', ['tr-TR']), 'en');
  assert.equal(initialLanguage(['en', 'tr'], null, ['de-DE', 'tr-TR']), 'tr');
  assert.equal(initialLanguage(['en', 'tr'], null, ['de-DE']), 'en');
});

test('both languages have the same strings, and the page uses only known ones', async () => {
  assert.deepEqual(Object.keys(STRINGS.tr).sort(), Object.keys(STRINGS.en).sort());
  assert.deepEqual(Object.keys(STRINGS.tr.errors).sort(), Object.keys(STRINGS.en.errors).sort());
  const html = await fs.readFile(new URL('./public/index.html', import.meta.url), 'utf8');
  for (const [, key] of html.matchAll(/data-i18n(?:-html|-aria)?="(\w+)"/g)) assert.ok(key in STRINGS.en, key);
});

test('link previews get song metadata; a browser visit does not wait for it', () => {
  const browser = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1';
  assert.equal(wantsPreview({ 'user-agent': browser, 'sec-fetch-dest': 'document' }), false);
  assert.equal(wantsPreview({ 'user-agent': browser }), true);
  assert.equal(wantsPreview({ 'user-agent': 'WhatsApp/2.24', 'sec-fetch-dest': 'document' }), true);
});

test('app links are published only with a valid team id', () => {
  assert.equal(appleAppSiteAssociation(undefined), null);
  assert.deepEqual(appleAppSiteAssociation('ABCDE12345').applinks.details[0].appIDs, ['ABCDE12345.com.tunebridgeapp.app']);
});

test('Vercel sends the same security headers as the server', async () => {
  const config = JSON.parse(await fs.readFile(new URL('./vercel.json', import.meta.url), 'utf8'));
  const all = config.headers.find(rule => rule.source === '/(.*)').headers;
  assert.deepEqual(Object.fromEntries(all.map(({ key, value }) => [key, value])), SECURITY_HEADERS);
});
