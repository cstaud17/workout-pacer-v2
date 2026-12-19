// Shared pieces for the end-to-end checks: a preview server at the real path, WebKit at iPhone size, tap counting.
import { mkdirSync, writeFileSync } from 'node:fs';
import { devices, webkit } from 'playwright';
import { preview } from 'vite';
import { fixture } from './fixture.mjs';

export const OUT = 'e2e/out';
mkdirSync(OUT, { recursive: true });

export async function server() {
  const s = await preview({ preview: { port: 4319, strictPort: false }, logLevel: 'warn' });
  return { url: s.resolvedUrls.local[0], close: () => s.httpServer.close() };
}

export async function phone(browser, o = {}) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2, ...o });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return { ctx, page, errors };
}

export const launch = () => webkit.launch();

let fails = 0;
export function check(ok, what) {
  console.log(`${ok ? '  ok ' : '  FAIL'} ${what}`);
  if (!ok) fails++;
}
export const failures = () => fails;

/** Counts taps per task, for the tap budgets. */
export class Taps {
  constructor(page) { this.page = page; this.n = 0; }
  async tap(locator) { this.n++; await locator.tap(); }
  reset() { const n = this.n; this.n = 0; return n; }
}

export async function shot(page, name) {
  await page.screenshot({ path: `${OUT}/${name}.png` });
}

export function writeFixture() {
  const path = `${OUT}/v1-fixture.json`;
  writeFileSync(path, JSON.stringify(fixture()));
  return path;
}
