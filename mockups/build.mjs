// Joins each mockup's CSS and view with the shared code and its font: node mockups/build.mjs
import { readFileSync as r, writeFileSync as w } from 'node:fs';
const d = new URL('./src/', import.meta.url), t = (f) => r(new URL(f, d), 'utf8');
const list = { ledger: ['Workout ledger', 'public-sans', '100 900', ''], route: ['Workout route', 'national-park', '200 800', ''], clock: ['Workout pace clock', 'archivo', '100 900', 'font-stretch:62% 125%;'] };
for (const [k, [title, font, wght, extra]] of Object.entries(list)) {
  const data = r(new URL(`fonts/${font}.woff2`, d)).toString('base64');
  w(new URL(`./${k}.html`, import.meta.url), `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<meta name="claude:search" content="Clickable phone mockup of a gym workout screen with an invented workout: log sets, rest timer, supersets, jumping between exercises and an exercise editor.">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>@font-face{font-family:F;src:url(data:font/woff2;base64,${data}) format("woff2");font-weight:${wght};${extra}}
${t('base.css')}${t(k + '.css')}</style></head><body>
<label class="demo"><select id="demo" aria-label="Show a state"></select></label><div id="app"></div>
<script>${t(k + '.js')}${t('core.js')}</script></body></html>`);
}
