// Draws the app icons into public/: three stacked blocks on trail-sign green, the top one gold.
// Run with `node scripts/icons.mjs` when the icon changes; the PNGs are committed.
import { webkit } from 'playwright';

const svg = (size, pad) => {
  const s = size, p = s * pad, w = s - 2 * p, h = w * 0.2, gap = w * 0.085, r = w * 0.07;
  const top = (s - (3 * h + 2 * gap)) / 2;
  const bar = (i, fill) => `<rect x="${p}" y="${top + i * (h + gap)}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}"><rect width="${s}" height="${s}" fill="#1d4a32"/>${bar(0, '#f4b52e')}${bar(1, '#fbf7e7')}${bar(2, '#fbf7e7')}</svg>`;
};

const browser = await webkit.launch();
const page = await browser.newPage();
for (const [name, size, pad] of [['icon-192.png', 192, 0.2], ['icon-512.png', 512, 0.22], ['apple-touch-icon.png', 180, 0.18]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0">${svg(size, pad)}</body>`);
  await page.screenshot({ path: `public/${name}`, clip: { x: 0, y: 0, width: size, height: size } });
}
await browser.close();
console.log('icons written');
