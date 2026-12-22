// Pictures of the awkward cases, to compare with workout-sheet-mockup.html by eye: long names, wide weights,
// 14 exercises, a superset, the keypad open, every open panel. `npm run e2e` runs it.
// Two halves that can run side by side: node e2e/review.mjs sheet, node e2e/review.mjs after
// Writes e2e/out/review-*.png, and checks that nothing is cut off.
import { readFileSync, writeFileSync } from 'node:fs';
import { check, failures, hold, launch, OUT, phone, server, writeFixture } from './lib.mjs';

const part = process.argv[2] === 'after' ? 'after' : 'sheet';
const s = await server();
const browser = await launch();
const { page, errors } = await phone(browser, { viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 } });
await page.clock.install({ time: Date.now() });
await page.addInitScript(() => {
  const css = () => document.head.insertAdjacentHTML('beforeend', '<style>:root{--env-top:47px!important;--env-bottom:34px!important}</style>');
  document.addEventListener('DOMContentLoaded', css);
});
const v1 = JSON.parse(readFileSync(writeFixture(), 'utf8'));
const long = { ip: 'Incline Dumbbell Press, Neutral Grip', sc: 'Single-Arm Suitcase Carry with Kettlebell', fp: 'Seated Cable Face Pull with Rope Attachment', rdl: 'Romanian Deadlift from Deficit' };
for (const x of v1.data.exercises) x.name = long[x.id] ?? x.name;
for (const l of v1.data.setLogs) {
  if (l.exerciseId === 'ip') l.weight = 167.5;
  if (l.nextTime && l.exerciseId === 'ip') l.nextTimeNote = 'Slower on the way down';
}
const file = `${OUT}/review-${part}.json`;
writeFileSync(file, JSON.stringify(v1));

const shots = [];
const shot = async (n) => {
  const f = `${OUT}/review-${n}.png`;
  await page.screenshot({ path: f });
  shots.push(f);
  const cut = await page.evaluate(() => {
    const bad = [];
    for (const el of document.querySelectorAll('#list, .page, .step input, .btn, .done, .nm, .ed *, .r *, .set *')) if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth && getComputedStyle(el).display !== 'inline' && !el.closest('option,select') && !el.matches('option')) bad.push(`${el.className || el.tagName}: ${(el.value ?? el.textContent).slice(0, 30)}`);
    return bad;
  });
  check(!cut.length, `${n}: nothing cut off ${cut.slice(0, 4).join(' | ')}`);
};
const b = (name) => page.getByRole('button', { name, exact: true });
const dock = page.locator('#dock'), list = page.locator('#list');
const run = (ms) => page.clock.runFor(ms);
const press = async (name) => { await run(800); await hold(page, dock.getByRole('button', { name })); await run(1100); };
const to = (n) => list.locator('.nm', { hasText: n }).first().tap();

await page.goto(s.url);
await b('Settings').first().tap();
await page.locator('input[type=file]').setInputFiles(file);
await b('Bring it in').tap();
await page.getByText('Brought in').waitFor();
await b('‹ Back').tap();
if (part === 'sheet') {
await shot('01-home');
await page.getByRole('button', { name: /^In this workout/ }).tap();
await page.locator('.unit > div.r').first().waitFor();
await shot('01b-home-open');
await page.getByRole('button', { name: 'more minutes' }).tap();
await page.locator('.hero', { hasText: 'about 4' }).waitFor();
await page.locator('.page').evaluate((l) => (l.scrollTop = 330));
await shot('02-time-limit');
await page.locator('.field input').fill('0');
await page.keyboard.press('Enter');
await dock.getByRole('button').tap();
await shot('03-warmup');
await press(/^Start/); await press(/^Skip/); await press(/^Done/); await run(6000); await press(/^Done/); await run(6000);
await to('Incline');
await shot('04-long-name-167');
await press(/^Start/); await press(/^Skip/); await press(/^Done/);
await shot('05-rest-undo');
await run(6000);
await list.locator('.now .sh').tap();
await shot('06-set-folded');
await list.locator('.set.cs').tap();
await list.locator('.now .nm').tap();
await list.evaluate((l) => (l.scrollTop = 0));
await shot('07-fourteen-minimized');
await list.locator('.now .nm').tap();
await press(/^Skip/);
await b('Edit').tap();
await shot('08-edit');
await list.evaluate((l) => (l.scrollTop += 420));
await shot('09-edit-more');
await b('Pair').tap();
await b('Edit').tap();
await shot('10-superset');
await list.locator('.now .nm').tap();
await shot('11-superset-minimized');
await list.locator('.now .nm').tap();
// The keypad: the visible page gets 336 px shorter, as an iPhone reports it.
await page.evaluate(() => {
  const vv = window.visualViewport;
  Object.defineProperty(vv, 'height', { configurable: true, get: () => 844 - 336 });
});
const lb = list.locator('.on input').first();
await lb.focus();
await page.evaluate(() => window.visualViewport.dispatchEvent(new Event('resize')));
await run(700);
await shot('12-keypad');
const above = await lb.evaluate((el) => el.closest('.step').getBoundingClientRect().bottom <= 844 - 336);
check(above, 'the number being typed, and its unit, sit above the keypad');
await page.keyboard.press('Enter');
await page.evaluate(() => { delete window.visualViewport.height; window.visualViewport.dispatchEvent(new Event('resize')); });
await run(300);
} else {
await dock.getByRole('button').tap();
await to('Incline');
await press(/^Start/); await press(/^Skip/); await press(/^Done/);
await press(/^Skip/); await press(/^Done/);
await press(/^Skip/); await press(/^Done/);
await shot('13-next-time');
await dock.getByRole('button', { name: 'Note' }).tap();
await shot('14-next-note');
await run(100_000);
await to('Single-Arm');
if (await list.locator('.arm').count()) await to('Single-Arm');
await list.getByRole('button', { name: 'Sides differed' }).tap();
await shot('15-sides-differ');
await press(/^Done/); await press(/^Skip/);
await list.locator('.set.ok').first().tap();
await shot('16-fixing');
await dock.getByRole('button', { name: 'Cancel' }).tap();
await list.evaluate((l) => (l.scrollTop = l.scrollHeight));
await shot('17-list-end');
await b('Finish early').tap();
await shot('18-finish');
await page.locator('.page').evaluate((l) => (l.scrollTop = l.scrollHeight));
await shot('19-finish-end');
await dock.getByRole('button', { name: 'Back' }).tap();
await b('Home').tap();
await shot('20-resume');
for (const n of ['Templates', 'Exercises', 'Settings']) {
  await b(n).tap();
  await shot(`${20 + shots.length}-${n}`);
  if (n !== 'Settings') {
    await page.locator('.li', { hasText: n === 'Templates' ? 'Session B' : 'Incline' }).first().tap();
    if (n === 'Templates') await page.locator('.nm', { hasText: 'Back squat' }).tap();
    await shot(`${20 + shots.length}-${n}-one`);
    await b('‹ Back').tap();
  }
  await b('‹ Back').tap();
}
}
check(errors.length === 0, `no page errors ${errors.join(' / ')}`);
const sheet = await browser.newPage({ viewport: { width: 1640, height: 1720 } });
for (let k = 0; k < shots.length; k += 8) {
  await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(4,400px);gap:10px;background:#888">${shots.slice(k, k + 8).map((f) => `<img width=390 src="data:image/png;base64,${readFileSync(f, 'base64')}">`).join('')}`);
  await sheet.waitForTimeout(200);
  await sheet.screenshot({ path: `${OUT}/review-all-${part}${k / 8}.png` });
}
await browser.close();
s.close();
console.log(failures() ? `\n${failures()} checks failed` : '\nAll checks passed');
process.exit(failures() ? 1 : 0);
