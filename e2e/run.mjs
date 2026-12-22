// End-to-end checks in WebKit at iPhone size: a whole workout with jumping around, a superset made
// halfway, a set the clock logged, closing and reopening, going offline, dragging, typing while a
// timer ends, and the note sent to Obsidian. Counts taps for every tap budget. Screenshots go to e2e/out.
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { check, failures, hold, launch, OUT, phone, server, shot, Taps, writeFixture } from './lib.mjs';

if (!process.argv.includes('--no-build')) execSync('npm run build', { stdio: 'inherit' });
const s = await server();
const browser = await launch();
const { ctx, page, errors } = await phone(browser);
const t = new Taps(page);
const budgets = [];
const budget = (what, n, max, min = 1) => {
  budgets.push([what, n, max]);
  check(n >= min && n <= max, `tap budget: ${what}: ${n} (allowed ${max})`);
};

const dock = page.locator('#dock');
const list = page.locator('#list');
const btn = (name, where = page) => where.getByRole('button', { name, exact: true });
const doneBtn = () => dock.getByRole('button', { name: /^Done/ });
const startBtn = () => dock.getByRole('button', { name: /^Start/ });
const nameBtn = (n) => list.locator('button.nm', { hasText: n }).first();
/** Switches exercise; a running clock asks for a second tap. */
const switchTo = async (n, tapper = (l) => l.tap()) => {
  await tapper(nameBtn(n));
  if (await list.locator('small.arm').count()) await tapper(nameBtn(n));
};
/** A timed set with nothing logged yet has only Start: go through get ready to its clock. */
const startNow = async () => { await startIt(); if (await skipBtn().count()) await skipIt(); };
const current = () => list.locator('.now .nm').first().innerText();
const run = (ms) => page.clock.runFor(ms);
/** Past the guard against accidental taps on a dock button that just appeared. */
const settle = () => run(800);
const text = () => page.locator('body').innerText();
const has = (str) => page.getByText(str).first().waitFor({ timeout: 3000 }).then(() => true, () => false);
const dockTap = async (l) => { await settle(); await l.tap(); };
/** Done, with the moment the logged set shows. */
const logIt = async () => { await settle(); await hold(page, doneBtn()); await run(1000); };
const startIt = async () => { await settle(); await hold(page, startBtn()); };
const skipBtn = () => dock.getByRole('button', { name: /^Skip/ });
const skipIt = async () => { await settle(); await hold(page, skipBtn()); await run(50); };

await page.clock.install({ time: Date.now() });
await page.addInitScript(() => {
  window.__opened = [];
  window.__wpOpen = (u) => window.__opened.push(u);
});
await page.goto(s.url);

// ---------- import ----------
console.log('Import');
await btn('Settings').first().tap();
await page.locator('input[type=file]').setInputFiles(writeFixture());
check(await has('15 exercises, 2 templates, the rotation, and 1 finished workout'), 'V1 backup report');
await shot(page, '01-import');
await btn('Bring it in').tap();
check(await has('Brought in 15 exercises'), 'import done');
await btn('‹ Back').tap();
check((await text()).includes('Session B') && (await text()).includes('14 exercises'), 'home offers Session B with 14 exercises');
await shot(page, '02-home');

// ---------- start, warm-ups ----------
console.log('Workout');
t.reset();
await t.tap(startBtn());
budget('start today’s workout', t.reset(), 1);
check((await current()).startsWith('Bike'), 'first exercise is the bike warm-up');
await shot(page, '03-start');
await startIt();
check((await text()).includes('Get ready'), 'get-ready countdown');
await skipIt();
check(await page.locator('#top.work').isVisible(), 'set clock running');
await run(5000);
await shot(page, '04-timer');
await logIt();
check((await current()).startsWith('Band walk'), 'band walk next');
await logIt();
check(await list.locator('.unit.fin', { hasText: 'Warm-up' }).isVisible(), 'warm-ups fold into one line');
check(await list.locator('.nm', { hasText: 'Bike' }).count() === 0, 'folded warm-ups hide their names');
const wu = list.locator('.unit.fin .nm', { hasText: 'Warm-up' });
await wu.tap();
check((await list.innerText()).includes('Bike, Band walk'), 'warm-up line reopens');
await wu.tap();

// ---------- log as filled in ----------
check((await current()).startsWith('Back squat'), 'back squat is current');
const w0 = await list.locator('.set.on input[aria-label=lb]').inputValue();
check(w0 === '185', `pre-filled weight from last time (${w0})`);
await settle();
t.reset();
await t.hold(doneBtn());
budget('log a set as filled in', t.reset(), 1);
await run(1000);
check(await page.locator('body.resting').count() === 1, 'resting');
check((await page.locator('#top').innerText()).includes('Next: Back squat 185 × 5'), 'rest shows what is next');
await shot(page, '05-rest');

// ---------- typing while the rest ends ----------
const wIn = list.locator('.set.on input[aria-label=lb]');
t.reset();
await t.tap(wIn);
await run(20);
await page.keyboard.type('167.5');
const fits = await wIn.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
check(fits, '167.5 fits without being cut off');
await shot(page, '06-typing');
await wIn.fill('');
await page.keyboard.type('190');
await run(125_000);
check(await wIn.evaluate((el) => document.activeElement === el), 'keypad stays open when the rest ends');
check((await wIn.inputValue()) === '190', 'typed value kept when the rest ends');
check((await page.locator('#top').innerText()).includes('Rest over'), 'rest over shows');
await page.keyboard.press('Enter');
t.n++;
await settle();
await t.hold(doneBtn());
budget('log a set with one number changed', t.reset(), 3);
await run(1000);
const sq = await list.locator('.now .set.ok').allInnerTexts();
check(sq.length === 2 && sq[1].includes('190'), `changed weight logged (${sq.join(' | ').replace(/\n/g, ' ')})`);
await skipIt();
check((await wIn.inputValue()) === '190', 'changed weight carries to the next set');
await shot(page, '07-over-or-set');

// ---------- minimize ----------
await nameBtn('Back squat').tap();
check((await list.locator('.now .nm small').innerText()).startsWith('Set 3 of 3'), 'minimized shows the next set');
await shot(page, '07b-minimized');
await logIt();
await skipIt();
check(await list.locator('.now .set').count() === 0 || !(await current()).startsWith('Back squat'), 'stays minimized as the workout advances');

// ---------- switch, cues, plank ----------
t.reset();
await switchTo('Plank', (l) => t.tap(l));
budget('switch to another unfinished exercise', t.reset(), 2);
check((await current()).startsWith('Plank'), 'plank is current');
await t.tap(btn('Cues', list));
budget('see cues', t.reset(), 1);
check((await list.innerText()).includes('Elbows under shoulders'), 'cues show');
await shot(page, '08-cues');
await startIt();
await run(10_500);
check(await page.locator('#top.work').count() === 1, 'plank clock starts after get-ready');
await run(46_000);
check((await dock.innerText()).includes('Still going'), 'plank logged by the clock offers Still going');
await shot(page, '09-still-going');
await btn('Still going', dock).tap();
await run(6000);
await logIt();
const pl = await list.locator('.has .set.ok, .now .set.ok').allInnerTexts();
check(pl.some((x) => /5[0-9]/.test(x)), `still going adds the extra seconds (${pl.join(' | ').replace(/\n/g, ' ')})`);
await skipIt();

// ---------- superset made halfway ----------
await switchTo('Incline press');
await startNow();
await logIt();
await skipIt();
await settle();
t.reset();
await t.tap(btn('Edit', list));
await t.tap(btn('Pair', list));
budget('pair two exercises', t.reset(), 3);
check(await list.locator('.unit.sup', { hasText: 'Face pull' }).count() === 1, 'superset block made halfway');
await shot(page, '10-superset');
await logIt();
check((await current()).startsWith('Face pull') && !(await page.locator('body.resting').count()), 'no rest between superset exercises');
await shot(page, '11-superset-mid');
await logIt();
check(await page.locator('body.resting').count() === 1 && (await current()).startsWith('Incline press'), 'rest after the round, then back to incline press');
t.reset();
await t.tap(list.locator('.bar').getByRole('button', { name: 'Split' }));
budget('split a superset', t.reset(), 3);
check(await list.locator('.unit.sup').count() === 0, 'superset split');
await skipIt();

// ---------- sides, auto rest ----------
await switchTo('Calf raise');
t.reset();
await t.tap(btn('Edit', list));
await t.tap(list.getByRole('button', { name: 'Together' }));
budget('switch one and two sides', t.reset(), 3);
check((await list.innerText()).includes('Each side'), 'calf raise is now each side');
await list.getByRole('button', { name: 'Each side', exact: true }).tap();
await list.getByRole('button', { name: 'Wait for me' }).tap();
check(await list.getByRole('button', { name: 'Start rest' }).count() === 1, 'calf raise starts rest by itself');
await shot(page, '12-edit');
await btn('Close', list).tap();
await startNow();
await run(31_000);
check((await dock.innerText()).includes('Logged when time ran out'), 'unfinished auto-advance set is logged as assumed');
check((await list.innerText()).includes('by clock') || (await list.locator('.unit', { hasText: 'Calf raise' }).innerText()).includes('1 of 2'), 'assumed set marked');
await shot(page, '13-assumed');

// ---------- close and reopen, offline ----------
const before = [await current(), await list.locator('.now .set.ok').count()];
await page.reload();
await page.waitForSelector('#list');
await shot(page, '13b-reopened');
const after = [await current(), await list.locator('.now .set.ok').count()];
check(before.join() === after.join(), `reopened where it was (${after.join(', ').replace(/\n/g, ' ')})`);
await ctx.setOffline(true);
await page.reload().catch(() => undefined);
const offline = await page.waitForSelector('#list', { timeout: 5000 }).then(() => true, () => false);
check(offline, 'works offline after reload');
await ctx.setOffline(false);
if (!offline) await page.reload();
await page.waitForSelector('#list');
if (await skipBtn().count()) await skipIt(); // the rest may have ended during the reloads

// ---------- a weighted carry, sides that differ, next time ----------
await switchTo('Suitcase carry');
await shot(page, '13c-carry');
check((await list.locator('.set.on input[aria-label=lb]').inputValue()) === '50' && (await list.locator('.set.on input[aria-label=yd]').inputValue()) === '40', 'carry filled 50 lb × 40 yd from V1 meters');
await logIt();
await skipIt();
await btn('Sides differed', list).tap();
const right = list.locator('.set.on.r2');
await right.getByRole('button', { name: 'less right yd' }).tap();
await right.getByRole('button', { name: 'less right yd' }).tap();
await shot(page, '14-sides-differ');
await logIt();
check((await dock.innerText()).includes('Suitcase carry next time'), 'next-time arrows after the last set');
await dock.getByRole('button', { name: 'Go up' }).tap();
await shot(page, '15-next-time');
await skipIt();

// ---------- drag ----------
const box = async (n) => (await list.locator('[data-unit]', { hasText: n }).first().boundingBox());
const order = async () => (await list.locator('.unit .nm').allInnerTexts()).map((x) => x.split('\n')[0]);
const drag = async (from, toY) => {
  const g = await list.locator('[data-grip]', { hasText: from }).first().boundingBox();
  const x = g.x + 90, y = g.y + g.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await run(560);
  for (let i = 1; i <= 12; i++) await page.mouse.move(x, y + ((toY - y) * i) / 12);
  await run(50);
  await page.mouse.up();
  await run(500);
};
await list.evaluate((el) => (el.scrollTop = el.scrollHeight));
const lp = await box('Lat pulldown');
await drag('Dead bug', lp.y + lp.height / 2);
check(await list.locator('.unit.sup', { hasText: 'Dead bug' }).count() === 1, 'drop on the middle makes a superset');
await list.locator('[data-unit]', { hasText: 'Hammer curl' }).first().scrollIntoViewIfNeeded();
const rd = await box('Romanian deadlift');
const o1 = await order();
await drag('Hammer curl', rd.y + rd.height - 3);
const o2 = await order();
check(o2.indexOf('Hammer curl') === o2.indexOf('Romanian deadlift') + 1 && o1.join() !== o2.join(), `drag near an edge reorders (${o2.join(', ')})`);
await shot(page, '16-dragged');

// ---------- no-drag reorder ----------
await switchTo('Pallof press');
await btn('Edit', list).tap();
const open = async () => (await list.locator('[data-unit] .nm').allInnerTexts()).map((x) => x.split('\n')[0]);
const o3 = await open();
const prev = o3[o3.indexOf('Pallof press') - 1];
await list.getByRole('button', { name: 'Up', exact: true }).tap();
const o4 = await open();
check(o4.indexOf('Pallof press') === o4.indexOf(prev) - 1, `Move up in Edit moves above ${prev}`);

// ---------- finish ----------
console.log('Finish');
await btn('Finish early').tap();
await shot(page, '17-finish');
await page.getByRole('button', { name: '4', exact: true }).tap();
t.reset();
await settle();
await t.tap(dock.getByRole('button', { name: /^Finish/ }));
budget('save to Obsidian from the finish screen', t.reset(), 1);
const opened = await page.evaluate(() => window.__opened);
check(opened.length === 1 && opened[0].startsWith('obsidian://new?vault=Main&file=Health%2FFitness%2FWorkout%20Log%2F'), 'Obsidian link');
const note = decodeURIComponent(new URL(opened[0]).searchParams.get('content') ?? '');
writeFileSync(`${OUT}/note.md`, note);
const saved = await page.evaluate(() => new Promise((res) => {
  const r = indexedDB.open('workout-pacer-v2');
  r.onsuccess = () => { const q = r.result.transaction('workouts').objectStore('workouts').getAll(); q.onsuccess = () => res(q.result); };
}));
writeFileSync(`${OUT}/workouts.json`, JSON.stringify(saved));
check(/\| Suitcase carry +\| 2 sets per side \| 50 x 40yd +\| 50 x L40yd \/ R30yd \|[ |]*next: up \|/.test(note), 'note has the weighted carry with sides that differed');
check(note.includes('energy: 4'), 'note has energy');
await shot(page, '18-saved');
await dock.getByRole('button', { name: /^Done/ }).tap();
await page.locator('.rec', { hasText: 'Session B' }).first().getByRole('button').first().tap();
check(await btn('Send again').count() === 1, 'home lists the workout with Send again');
check((await text()).includes('Session C'), 'rotation moved on to Session C');
await shot(page, '19-home-after');

// ---------- other screens ----------
for (const [b, n] of [['Templates', '20-templates'], ['Exercises', '22-exercises'], ['Settings', '24-settings']]) {
  await btn(b).first().tap();
  await shot(page, n);
  if (b === 'Templates') {
    await page.locator('.li', { hasText: 'Session B' }).first().tap();
    await shot(page, '21-template');
    await btn('‹ Back').tap();
  }
  if (b === 'Exercises') {
    await page.locator('.li', { hasText: 'Suitcase carry' }).first().tap();
    await shot(page, '23-exercise');
    await btn('‹ Back').tap();
  }
  await btn('‹ Back').tap();
}

check(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join(' / ') : ''}`);
console.log('\nTap budgets');
for (const [w, n, m] of budgets) console.log(`  ${w}: ${n} (≤ ${m})`);
await browser.close();
s.close();
console.log(failures() ? `\n${failures()} checks failed` : '\nAll checks passed');
process.exit(failures() ? 1 : 0);
