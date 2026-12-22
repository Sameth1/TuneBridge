// Draws every PNG icon and splash screen (web, iOS, Android) from public/icons/app.svg.
// Run after changing the logo: node tools/build-icons.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...parts) => path.join(root, ...parts);
const svg = await fs.readFile(at('public/icons/app.svg'), 'utf8');
const maskable = await fs.readFile(at('public/icons/app-maskable.svg'), 'utf8');
const square = svg.replace(' rx="112"', '');
const round = svg.replace('rx="112"', 'rx="256"').replace('<g ', '<g transform="translate(51 49) scale(.8)" ');
const markOnly = maskable.replace(/<rect[^>]*>/, '');
const plate = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1" fill="#d9b5ff"/></svg>';
const BACKGROUND = '#0d0b12';

const draw = (source, size) => sharp(Buffer.from(source), { density: Math.min(2400, Math.max(72, size / 5)) }).resize(size, size);
// The App Store rejects icons with an alpha channel.
const opaque = (source, size, file) => draw(source, size).flatten({ background: '#d9b5ff' }).removeAlpha().png().toFile(file);
const save = (source, size, file) => draw(source, size).png().toFile(file);

await opaque(square, 180, at('public/icons/apple-touch-icon.png'));
await save(svg, 192, at('public/icons/icon-192.png'));
await save(svg, 512, at('public/icons/icon-512.png'));
await opaque(maskable, 512, at('public/icons/icon-maskable-512.png'));

const ios = at('mobile/ios/App/App/Assets.xcassets');
await opaque(square, 1024, path.join(ios, 'AppIcon.appiconset/AppIcon-512@2x.png'));

async function splash(width, height, file) {
  const size = Math.round(Math.min(width, height) * 0.16);
  const logo = await draw(svg, size).png().toBuffer();
  await sharp({ create: { width, height, channels: 3, background: BACKGROUND } }).composite([{ input: logo }]).png({ palette: true }).toFile(file);
}
await splash(2732, 2732, path.join(ios, 'Splash.imageset/splash.png'));

const android = at('mobile/android/app/src/main/res');
for (const folder of await fs.readdir(android)) {
  for (const file of await fs.readdir(path.join(android, folder))) {
    if (!file.endsWith('.png')) continue;
    const target = path.join(android, folder, file);
    const { width, height } = await sharp(target).metadata();
    if (file === 'splash.png') await splash(width, height, target);
    else await save({ 'ic_launcher.png': svg, 'ic_launcher_round.png': round, 'ic_launcher_foreground.png': markOnly, 'ic_launcher_background.png': plate }[file], width, target);
  }
}
