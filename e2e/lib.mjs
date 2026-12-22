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
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return { ctx, page, errors };
}

export const launch = () => webkit.launch();

/** Press and hold: the finger stays down `ms` on the page's (fake) clock. */
export async function hold(page, locator, ms = 560) {
  await locator.waitFor().then(() => locator.evaluate((el) => el.scrollIntoView({ block: 'nearest' }))).catch(async (e) => {
    // Say what was there instead, so a failure explains itself.
    const seen = await page.evaluate(() => ({ body: document.body.className, top: document.getElementById('top')?.innerText, dock: document.getElementById('dock')?.innerText, now: document.querySelector('.now .nm')?.innerText }));
    throw new Error(`${e.message.split('\n')[0]} on screen: ${JSON.stringify(seen)}`);
  });
  const b = await locator.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.clock.runFor(ms);
  await page.mouse.up();
}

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
  async hold(locator) { this.n++; await hold(this.page, locator); }
  reset() { const n = this.n; this.n = 0; return n; }
}

export async function shot(page, name) {
  await page.screenshot({ path: `${OUT}/${name}.png` });
}

let fixturePath = '';
/** Written once per run: several phones read it at the same time. */
export function writeFixture() {
  if (!fixturePath) {
    fixturePath = `${OUT}/v1-fixture-${process.pid}.json`;
    writeFileSync(fixturePath, JSON.stringify(fixture()));
  }
  return fixturePath;
}
