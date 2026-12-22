// Real touches, which Playwright's WebKit can't send: Edge, already on this computer, takes them through
// its debugging protocol and scrolls as a phone does. Checks swipe against press and hold.
import { chromium } from 'playwright';
import { check, failures, phone, server, shot, writeFixture } from './lib.mjs';

let browser;
try {
  browser = await chromium.launch({ channel: 'msedge' });
} catch {
  console.log('Edge is not here, so the touch checks were skipped.');
  process.exit(0);
}
const s = await server();
const { ctx, page, errors } = await phone(browser, { viewport: { width: 390, height: 844 } });
const cdp = await ctx.newCDPSession(page);
await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom: 34 } }).catch(() => console.log('  (no safe-area override in this Edge)'));
const wait = (ms) => page.waitForTimeout(ms);
const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
async function finger(x, y, toY, { still = 0, steps = 14, toX = x, up = true } = {}) {
  await touch('touchStart', x, y);
  if (still) await wait(still);
  for (let i = 1; i <= steps; i++) {
    await touch('touchMove', x + ((toX - x) * i) / steps, y + ((toY - y) * i) / steps);
    await wait(16);
  }
  if (up) await touch('touchEnd');
}

await page.goto(s.url);
await page.getByRole('button', { name: 'Settings' }).first().tap();
await page.locator('input[type=file]').setInputFiles(writeFixture());
await page.getByRole('button', { name: 'Bring it in' }).tap();
await page.getByText('Brought in').waitFor();
await page.getByRole('button', { name: '‹ Back' }).tap();
const gap = await page.evaluate(() => innerHeight - document.querySelector('#dock button').getBoundingClientRect().bottom);
check(Math.round(gap) === 34, `real safe-area value: ${Math.round(gap)} px under the button with a home bar`);
await page.locator('#dock button').tap();
const list = page.locator('#list');
await list.waitFor();
const names = async () => (await list.locator('.row .nm').allInnerTexts()).map((x) => x.split('\n')[0]);
const mid = async (n) => { const b = await list.locator('.row', { hasText: n }).first().boundingBox(); return { x: b.x + 300, y: b.y + b.height / 2, b }; };
const scroll = () => list.evaluate((l) => l.scrollTop);
const o0 = (await names()).join();

// Swipes with a right thumb, fast and slow, starting on rows.
for (const [what, opt] of [['a quick swipe', { steps: 6 }], ['a slow swipe', { steps: 60 }], ['a swipe after resting the thumb for 0.3 s', { still: 300 }], ['a slanted swipe', { toX: 340 }]]) {
  await list.evaluate((l) => (l.scrollTop = 0));
  await wait(150);
  const a = await mid('Incline press');
  await finger(a.x, a.y, a.y - 200, opt);
  await wait(300);
  check(await scroll() > 120 && (await names()).join() === o0 && await page.locator('.ghost').count() === 0, `${what} scrolls (${Math.round(await scroll())} px) and moves nothing`);
}

// Press and hold lifts; the list stays put while the finger moves; dropping between rows reorders.
await list.evaluate((l) => (l.scrollTop = 0));
await wait(200);
const a = await mid('Incline press'), b = await mid('One-arm row');
await finger(a.x, a.y, b.b.y + 5, { still: 620, up: false });
check(await page.locator('.ghost').count() === 1 && await scroll() === 0, 'holding lifts the row, and the list stays put under the drag');
await shot(page, 't1-drag');
await touch('touchEnd');
await wait(500);
const n1 = await names();
check(n1.indexOf('Incline press') === n1.indexOf('One-arm row') - 1, `dropped between rows (${n1.slice(1, 6).join(', ')})`);
check((await list.locator('.now .nm').innerText()).startsWith('Bike'), 'letting go is not also a tap');

const c = await mid('One-arm row'), d = await mid('Back squat');
await finger(c.x, c.y, d.y, { still: 620, up: false });
await shot(page, 't2-pair');
await touch('touchEnd');
await wait(500);
check(await list.locator('.unit.sup', { hasText: 'One-arm row' }).count() === 1, 'dropped on the middle of a row: a superset');

const e = await mid('Band walk');
const n2 = (await names()).join();
await touch('touchStart', e.x, e.y);
await wait(620);
await touch('touchEnd');
await wait(500);
check((await names()).join() === n2 && await page.locator('.ghost').count() === 0 && (await list.locator('.now .nm').innerText()).startsWith('Bike'), 'lifted and put back: nothing changes');

// Near the bottom edge the list scrolls by itself.
const f = await mid('Band walk');
const lb = await list.boundingBox();
await finger(f.x, f.y, lb.y + lb.height - 12, { still: 620, up: false });
await wait(700);
check(await scroll() > 60, `the list scrolls when the drag nears its edge (${Math.round(await scroll())} px)`);
await touch('touchCancel').catch(() => touch('touchEnd'));
await wait(500);

// Brushing the big button logs and starts nothing; holding does.
await list.evaluate((l) => (l.scrollTop = 0));
const dk = await page.locator('#dock button').boundingBox();
const x = dk.x + 200, y = dk.y + 40;
await finger(x, y, y - 90, { steps: 5 });
await touch('touchStart', x, y); await wait(120); await touch('touchEnd');
await wait(200);
check((await page.locator('#top').innerText()).includes('Set time') && (await page.locator('#dock').innerText()).includes('Start'), 'a brush and a tap on Start do nothing');
await touch('touchStart', x, y); await wait(650); await touch('touchEnd');
await wait(200);
check((await page.locator('#top').innerText()).includes('Get ready'), 'holding Start starts');
check(errors.length === 0, `no page errors ${errors.join(' / ')}`);
await browser.close();
s.close();
console.log(failures() ? `\n${failures()} checks failed` : '\nAll checks passed');
process.exit(failures() ? 1 : 0);
