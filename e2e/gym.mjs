// The fixes from testing at the gym, in WebKit on a phone with a home bar: safe areas, press and hold,
// undo, the timer bar, warm-up, units, discarding and deleting. Screenshots go to e2e/out.
import { check, failures, hold, launch, phone, server, shot, writeFixture } from './lib.mjs';

const s = await server();
const browser = await launch();
const W = 390, H = 844;

/** A phone from the home screen: what it reports for its bars, and how much iOS already took off the page. */
async function open({ top = 47, bottom = 34, taken = 0, clock = true, size: [w, h] = [W, H] } = {}) {
  const p = await phone(browser, { viewport: { width: w, height: h - taken }, screen: { width: w, height: h } });
  if (clock) await p.page.clock.install({ time: Date.now() });
  await p.page.addInitScript(([t, b]) => {
    Object.defineProperty(navigator, 'standalone', { value: true });
    window.__opened = [];
    window.__wpOpen = (u) => window.__opened.push(u);
    new MutationObserver((_, o) => {
      if (!document.head) return;
      o.disconnect();
      document.head.insertAdjacentHTML('beforeend', `<style>:root{--env-top:${t}px!important;--env-bottom:${b}px!important}</style>`);
    }).observe(document, { childList: true, subtree: true });
  }, [top, bottom]);
  await p.page.goto(s.url);
  await p.page.waitForSelector('.page');
  return p;
}
const btn = (page, name) => page.getByRole('button', { name, exact: true });
async function importV1(page) {
  await btn(page, 'Settings').first().tap();
  await page.locator('input[type=file]').setInputFiles(writeFixture());
  await btn(page, 'Bring it in').tap();
  await page.getByText('Brought in').waitFor();
  await btn(page, '‹ Back').tap();
}
const db = (page) => page.evaluate(() => new Promise((res) => {
  const r = indexedDB.open('workout-pacer-v2');
  r.onsuccess = () => {
    const t = r.result.transaction(['workouts', 'kv']);
    const a = t.objectStore('workouts').getAll(), b = t.objectStore('kv').get('settings');
    t.oncomplete = () => { r.result.close(); res({ workouts: a.result, settings: b.result }); };
  };
}));
const rgb = (loc, prop = 'backgroundColor') => loc.evaluate((el, p) => getComputedStyle(el)[p], prop);

/** Last time for every set of the current exercise, from the open set and the table around it. */
const lastTimes = async (page) => (await page.locator('.now .on .sh > span, .now .set:not(.head) .was').allInnerTexts()).map((x) => x.replace('Last time ', '')).join(', ');

async function layout() {
  console.log('Layout');
  for (const [name, o, gap, pad] of [
    ['page covers the screen', {}, 34, 47],
    ['page starts below the status bar', { top: 0, taken: 47 }, 34, 0],
    ['iOS already took both bars off', { taken: 81 }, 14, 0],
    ['no home bar', { top: 0, bottom: 0, taken: 20 }, 14, 0],
  ]) {
    const { page, ctx } = await open(o);
    await importV1(page);
    const at = async () => page.evaluate(() => {
      const d = document.querySelector('#dock button').getBoundingClientRect();
      // Home starts with the green block, under a strip of paper for the phone's clock; the workout with its quiet line.
      const h = document.querySelector('header, .strip'), t = document.querySelector('header span, .hero p').getBoundingClientRect();
      return { below: innerHeight - d.bottom, left: d.left, headTop: h.getBoundingClientRect().top, text: t.top, bg: getComputedStyle(h.matches('header') ? h : document.getElementById('app')).backgroundColor, strip: h.matches('.strip') ? h.getBoundingClientRect().height : undefined };
    });
    const a = await at();
    await page.locator('#dock button').tap();
    await page.waitForSelector('#list');
    const b = await at();
    for (const [w, x] of [['home', a], ['workout', b]]) {
      check(Math.round(x.below) === gap && x.left === 14, `${name}, ${w}: ${Math.round(x.below)} px under the button`);
      check(x.headTop === 0 && x.text >= pad + 8 && x.text <= pad + 30 && (x.strip ?? pad) === pad && x.bg === 'rgb(243, 238, 221)', `${name}, ${w}: solid to the top, text at ${Math.round(x.text)}`);
    }
    if (gap === 34 && pad) {
      const clear = await page.locator('#list').evaluate((l) => {
        l.scrollTop = l.scrollHeight;
        return document.getElementById('dock').getBoundingClientRect().top - l.querySelector('.tail').getBoundingClientRect().bottom;
      });
      check(clear >= 16, `the last thing in the list scrolls ${Math.round(clear)} px clear of the button`);
      await shot(page, 'g01-list-end');
    }
    await ctx.close();
  }
}

async function buttons() {
  console.log('Buttons, timer bar, warm-up');
  const { page, ctx, errors } = await open();
  const dock = page.locator('#dock'), list = page.locator('#list'), top = page.locator('#top');
  const run = (ms) => page.clock.runFor(ms);
  const row = (n) => list.locator('.row', { hasText: n }).first();
  await importV1(page);
  await dock.getByRole('button', { name: /^Start/ }).tap();
  const done = dock.getByRole('button', { name: /^Done/ }), start = dock.getByRole('button', { name: /^Start/ }), skip = dock.getByRole('button', { name: /^Skip/ });
  const logged = () => list.locator('.set.ok').count();

  // Start
  check(await dock.getByRole('button').count() === 1, 'Start has the whole button');
  await start.tap();
  check((await dock.innerText()).includes('Hold to start') && (await top.innerText()).includes('Set time'), 'a tap on Start only says to hold');
  await run(1700);
  const size = () => top.locator('strong').evaluate((e) => getComputedStyle(e).fontSize + ' ' + Math.round(document.getElementById('top').getBoundingClientRect().height));
  const s1 = await size(), c1 = await rgb(top);
  await shot(page, 'g02-start');
  await hold(page, start);
  check((await top.innerText()).replace(/\s+/g, ' ').startsWith('Get ready Bike'), 'get ready, with the exercise under it');
  const s2 = await size(), c2 = await rgb(page.locator('#fill'));
  await shot(page, 'g03-ready');
  await skip.tap();
  check((await top.innerText()).includes('Get ready'), 'a tap on Skip does nothing');
  await hold(page, skip);
  check((await top.innerText()).includes('Time left'), 'holding Skip starts the set');

  // Done
  await run(800);
  await done.tap();
  check((await dock.innerText()).includes('Hold to log') && await logged() === 0, 'a tap on Done logs nothing');
  const b = await done.boundingBox();
  await page.mouse.move(b.x + 80, b.y + 40);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100)); // held still for the picture
  await page.mouse.down();
  await page.waitForTimeout(250);
  await shot(page, 'g04-filling');
  await page.mouse.move(b.x + 80, b.y - 60);
  await run(600);
  await page.mouse.up();
  await page.clock.resume();
  check(await logged() === 0, 'sliding off Done cancels it');
  await hold(page, done);
  check((await dock.innerText()).includes('Set 1 logged') && await list.locator('.set.just').count() === 1, 'the button and the row say it is logged');
  await shot(page, 'g05-logged');
  await run(1000);
  check((await list.locator('.now .nm').innerText()).startsWith('Band walk'), 'then it moves on');
  await dock.getByRole('button', { name: 'Undo' }).tap();
  check((await list.locator('.now .nm').innerText()).startsWith('Bike') && await logged() === 0 && (await top.innerText()).includes('Time left'), 'Undo goes back to the set, clock still running');
  await run(800);
  await hold(page, done);
  await run(5000);
  check(await dock.getByRole('button', { name: 'Undo' }).count() === 1, 'Undo is still there after 5 seconds');
  await run(1500);
  check(await dock.getByRole('button', { name: 'Undo' }).count() === 0, 'and gone after 6');
  await hold(page, done);
  await run(1000);

  // Rest
  await hold(page, done);
  await run(1000);
  const rest = (await top.innerText()).replace(/\s+/g, ' ');
  check(rest.startsWith('Rest Then Back squat, 185 × 5 1:59'), `rest bar: ${rest}`);
  const s3 = await size(), c3 = await rgb(page.locator('#fill'));
  check(s1 === s2 && s2 === s3, `one size for every timer (${s1})`);
  check(c1 === 'rgb(23, 63, 43)' && c2 === c1 && c3 === 'rgb(47, 116, 80)', 'set time and get ready dark green, rest lighter');
  await shot(page, 'g06-rest');
  const sync = () => page.evaluate(() => {
    const [m, sec] = document.querySelector('#top strong').textContent.split(':').map(Number);
    const f = document.getElementById('fill').getBoundingClientRect().width / document.getElementById('top').getBoundingClientRect().width;
    return { shown: m * 60 + sec, bar: f * 120 };
  });
  for (const ms of [20_300, 40_000]) {
    await run(ms);
    const x = await sync();
    check(Math.abs(x.shown - x.bar) <= 1.3, `bar and time agree (${x.shown} s, bar at ${x.bar.toFixed(1)} s)`);
  }
  // Away with the screen locked: no timers ran, only the time moved on.
  const locked = await page.evaluate(() => Date.now() + 31_000);
  await page.clock.setSystemTime(locked);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(60);
  const y = await sync();
  check(Math.abs(y.shown - y.bar) <= 1.3 && y.shown < 30, `right again after the screen was locked (${y.shown} s, bar at ${y.bar.toFixed(1)} s)`);
  check(await page.locator('#top.soon').count() === 0, 'no gold before the last 10 seconds');
  await run((y.shown - 9) * 1000);
  check(await rgb(page.locator('#fill')) === 'rgb(242, 177, 52)', 'gold in the last 10 seconds');
  await shot(page, 'g07-last-seconds');
  await dock.getByRole('button', { name: '−15' }).tap();
  check((await top.innerText()).includes('Then ') && (await top.innerText()).includes('0:05'), '−15 leaves 5 seconds, never ends the rest');
  await run(6000);
  check((await top.innerText()).includes('Rest over') && await rgb(top) === 'rgb(47, 116, 80)', 'rest over is green again');
  await run(3000);
  await shot(page, 'g08-rest-over');

  // Edit
  await btn(page, 'Edit').tap();
  await list.getByRole('button', { name: 'more set time' }).tap();
  await run(50);
  check(await list.locator('input[aria-label="get-ready time"]').inputValue() === '0:10', 'get ready reads 0:10');
  const warm = list.getByRole('button', { name: 'Part of warm-up' });
  await warm.tap();
  const names = async () => (await list.locator('h2, .row .nm').allInnerTexts()).map((x) => x.split('\n')[0]);
  check((await names()).slice(0, 4).join() === 'Warm-Up,Bike,Band walk,Back squat', `Part of warm-up moves it up (${(await names()).slice(0, 6).join(', ')})`);
  await shot(page, 'g09-edit-warmup');
  await warm.tap();
  await btn(page, 'Edit').tap();

  // Units
  for (const [n, want] of [['Dead bug', '10 reps, 10 reps each side'], ['Plank', '45 sec, 45 sec, 40 sec'], ['Suitcase carry', '50 × 40 yd, 50 × 40 yd each side'], ['Lat pulldown', '100 × 10 reps, 100 × 10 reps, 100 × 9 reps']]) {
    await row(n).locator('.nm').tap();
    if (await list.locator('small.arm').count()) await row(n).locator('.nm').tap();
    const got = await lastTimes(page) + ((await list.locator('.now .nm').innerText()).includes('each side') ? ' each side' : '');
    check(got === want, `last time for ${n}: ${got}`);
  }

  // A running clock isn't lost to one tap on another row.
  await row('Plank').locator('.nm').tap();
  await run(800);
  await hold(page, start);
  await row('Lat pulldown').locator('.nm').tap();
  check((await list.locator('.now .nm').innerText()).startsWith('Plank') && await list.locator('small.arm').count() === 1, 'switching away from a running clock asks for a second tap');
  check(errors.length === 0, `no page errors ${errors.join(' / ')}`);
  await ctx.close();
}

async function removing() {
  console.log('Discard and delete');
  const { page, ctx, errors } = await open();
  const dock = page.locator('#dock'), list = page.locator('#list'), dlg = page.locator('#ask');
  const run = (ms) => page.clock.runFor(ms);
  const doneB = dock.getByRole('button', { name: /^Done/ });
  await importV1(page);
  const rec = page.locator('.rec');
  await rec.first().locator('.nm').tap();
  check(await page.getByText('Send again').count() === 0 && await page.getByText('Send to Obsidian').count() === 0, 'nothing offers to send a V1 workout');
  await shot(page, 'g10-recent-v1');
  const before = await db(page);
  const begin = async () => { await dock.getByRole('button', { name: /^Start/ }).tap(); await page.waitForSelector('#list'); };
  const squat = async (lb) => {
    await list.locator('.row', { hasText: 'Back squat' }).first().locator('.nm').tap();
    if (lb) { await list.locator('.on input[aria-label=lb]').fill(String(lb)); await page.keyboard.press('Enter'); }
    await run(800);
    await hold(page, doneB);
    await run(1000);
  };

  // Discard from the workout
  await begin();
  await squat(300);
  await btn(page, 'Discard workout').tap();
  await shot(page, 'g11-discard');
  await dlg.getByRole('button', { name: 'Keep going' }).tap();
  check(await list.count() === 1, 'Keep going keeps it');
  await btn(page, 'Discard workout').tap();
  await dlg.getByRole('button', { name: 'Discard workout' }).tap();
  await page.waitForSelector('.page');
  await page.waitForTimeout(150);
  let now = await db(page);
  check(JSON.stringify(now) === JSON.stringify(before), 'discarding leaves the saved data exactly as it was');

  // Discard from the finish screen
  await begin();
  await squat(300);
  await btn(page, 'Finish early').tap();
  await page.locator('textarea').fill('typed, then discarded');
  await run(800);
  await shot(page, 'g12-finish');
  await btn(page, 'Discard workout').tap();
  await dlg.getByRole('button', { name: 'Discard workout' }).tap();
  await page.waitForTimeout(150);
  now = await db(page);
  check(JSON.stringify(now) === JSON.stringify(before) && (await page.evaluate(() => window.__opened.length)) === 0, 'and so does discarding instead of saving');

  // Finish one, then delete it
  await begin();
  await squat(300);
  await btn(page, 'Finish early').tap();
  await run(800);
  await dock.getByRole('button', { name: /^Save/ }).tap();
  await dock.getByRole('button', { name: /^Done/ }).tap();
  check((await page.locator('.hero').innerText()).includes('Session C'), 'finishing moved the rotation on');
  check(await rec.count() === 2, 'two in Recent');
  await rec.first().locator('.nm').tap();
  await shot(page, 'g13-recent');
  await btn(page, 'Delete workout').tap();
  check((await dlg.innerText()).includes('note stays in your Obsidian vault'), 'deleting says the note stays in the vault');
  await shot(page, 'g14-delete');
  await dlg.getByRole('button', { name: 'Delete workout' }).tap();
  await page.waitForTimeout(150);
  now = await db(page);
  check(JSON.stringify(now) === JSON.stringify(before) && (await page.locator('.hero').innerText()).includes('Session B'), 'deleted: rotation back to Session B, reminder count back');
  await begin();
  await list.locator('.row', { hasText: 'Back squat' }).first().locator('.nm').tap();
  check(await lastTimes(page) === '185 × 5 reps, 185 × 5 reps, 185 × 4 reps', 'last time falls back to the session before');
  await btn(page, 'Discard workout').tap();
  await dlg.getByRole('button', { name: 'Discard workout' }).tap();

  // Delete the imported one
  await rec.first().locator('.nm').tap();
  await btn(page, 'Delete workout').tap();
  check((await dlg.innerText()).includes('note stays in your Obsidian vault'), 'same for one from V1');
  await dlg.getByRole('button', { name: 'Delete workout' }).tap();
  await page.waitForTimeout(150);
  check((await db(page)).workouts.length === 0 && await rec.count() === 0, 'the V1 workout is gone');
  await begin();
  await list.locator('.row', { hasText: 'Back squat' }).first().locator('.nm').tap();
  check((await list.locator('.now').innerText()).includes('First time'), 'with no session left, it is the first time');
  check(errors.length === 0, `no page errors ${errors.join(' / ')}`);
  await ctx.close();
}

async function templates() {
  console.log('Templates');
  const { page, ctx, errors } = await open();
  await importV1(page);
  await btn(page, 'Templates').tap();
  await page.locator('.li', { hasText: 'Session B' }).first().tap();
  const p = page.locator('.page');
  const names = async () => (await p.locator('h2, .row .nm').allInnerTexts()).map((x) => x.split('\n')[0]);
  const drag = async (from, to, f) => {
    const a = await p.locator('.row', { hasText: from }).first().boundingBox();
    await page.mouse.move(a.x + 80, a.y + a.height / 2);
    await page.mouse.down();
    await page.clock.runFor(560);
    const b = await p.locator('.row', { hasText: to }).first().boundingBox();
    for (let i = 1; i <= 8; i++) await page.mouse.move(a.x + 80, a.y + a.height / 2 + ((b.y + b.height * f - a.y - a.height / 2) * i) / 8);
    const hint = await page.locator('.ghost small').innerText();
    if (from === 'One-arm row') await shot(page, 'g15-template-drag');
    await page.mouse.up();
    await page.clock.runFor(500);
    return hint;
  };
  await page.clock.runFor(200); // the editor is drawn before it can be dragged in, by a frame
  const h1 = await drag('One-arm row', 'Bike', 0.95);
  check(h1 === 'Joins the warm-up' && (await names()).slice(0, 5).join() === 'Warm-Up,Bike,One-arm row,Band walk,Exercises', `dragged into the warm-up (${(await names()).slice(0, 5).join(', ')})`);
  const h2 = await drag('Bike', 'Back squat', 0.95);
  check(h2 === 'Leaves the warm-up' && (await names()).slice(0, 6).join() === 'Warm-Up,One-arm row,Band walk,Exercises,Back squat,Bike', `dragged out of it (${(await names()).slice(0, 6).join(', ')})`);
  await drag('Bike', 'Incline press', 0.5);
  check(await p.locator('.unit.sup', { hasText: 'Bike' }).count() === 1, 'dropped on the middle: a superset');
  await p.locator('.row', { hasText: 'Face pull' }).first().locator('.nm').tap();
  await p.getByRole('button', { name: 'Part of warm-up' }).tap();
  check((await names()).indexOf('Face pull') === 3, 'the setting under Edit does the same');
  await shot(page, 'g16-template');
  check(errors.length === 0, `no page errors ${errors.join(' / ')}`);
  await ctx.close();
}

/** The sheet of 2026-12-22: folding the exercise and the set, thirteen on one screen, long names, wide numbers, a superset. */
async function sheet() {
  console.log('Sheet');
  for (const [phoneName, o] of [['390 × 844', {}], ['393 × 852 with a Dynamic Island', { top: 59, size: [393, 852] }]]) {
    const { page, ctx, errors } = await open(o);
    const dock = page.locator('#dock'), list = page.locator('#list');
    const run = (ms) => page.clock.runFor(ms);
    const row = (n) => list.locator('.row', { hasText: n }).first();
    const small = !!o.size;
    await importV1(page);
    // Session C has 13 exercises, 2 of them warm-ups.
    await page.locator('.r', { hasText: 'Session C' }).tap();
    check((await page.locator('.hero').innerText()).includes('13 exercises'), `${phoneName}: picked Session C`);
    const fold = page.getByRole('button', { name: /^In this workout/ });
    check(await page.locator('.unit > div.r').count() === 0, 'home starts with the exercises folded away');
    if (small) await shot(page, 's00-home-folded');
    await fold.tap();
    await page.locator('.unit > div.r').first().waitFor();
    if (small) await shot(page, 's00-home-open');
    await page.waitForTimeout(150);
    await page.reload();
    await page.locator('.unit > div.r').first().waitFor();
    check(await fold.getAttribute('aria-expanded') === 'true', 'and remembers when I open them');
    await page.locator('.r', { hasText: 'Session C' }).tap();
    await page.locator('.hero', { hasText: 'Session C' }).waitFor();
    const home = (await page.locator('.unit > div.r').allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
    check(home.length === 12 && /^Warm-Up \d+ min$/.test(home[0]) && home.every((x) => /^[\w -]+ \d+ min$/.test(x)), `home lists exercises with minutes only (${home.slice(0, 3).join(', ')}…)`);
    await dock.getByRole('button', { name: /^Start/ }).tap();
    for (let i = 0; i < 2; i++) { await run(800); await hold(page, dock.getByRole('button', { name: /^Start|^Done/ })); await run(200); if (await dock.getByRole('button', { name: /^Skip/ }).count()) { await run(800); await hold(page, dock.getByRole('button', { name: /^Skip/ })); await run(800); await hold(page, dock.getByRole('button', { name: /^Done/ })); } await run(7000); }
    check(await list.locator('.fin').count() === 1 && await list.locator('h2').count() === 0, 'a done warm-up is one row');

    // The set folds by itself, and stays folded as the workout moves on.
    const setHead = list.locator('.now .sh');
    await setHead.tap();
    check(await list.locator('.now .on').count() === 0 && (await list.locator('.set.cs').innerText()).replace(/\s+/g, ' ') === '1 185 × 5 reps 185 × 5', 'the current set shrinks to a table row');
    if (small) await shot(page, 's01-set-folded');
    await run(800);
    await hold(page, dock.getByRole('button', { name: /^Done/ }));
    await run(1000);
    check((await list.locator('.set.cs').innerText()).startsWith('2'), 'and the next set stays shrunk');
    await row('Incline press').locator('.nm').tap();
    check(await list.locator('.now .set.cs').count() === 1, 'on another exercise too');
    const tip = await list.locator('.now').evaluate((n) => { const a = n.querySelector('.hd').getBoundingClientRect(), b = n.querySelector('.tip').getBoundingClientRect(); return [n.querySelector('.tip').textContent, Math.round(b.top - a.bottom)]; });
    check(tip[0] === '↑ Go up' && tip[1] === 0, `next time’s arrow sits right under the name (${tip.join(', ')})`);
    await list.locator('.now .nm').tap();
    check(await list.locator('.now.mini').count() === 1, 'folding the exercise is separate');
    await list.locator('.now .nm').tap();
    check(await list.locator('.now .set.cs').count() === 1, 'and leaves the set as it was');
    await page.reload();
    await page.waitForSelector('#list');
    check(await list.locator('.now .set.cs').count() === 1, 'kept after closing the app');
    await list.locator('.now .set.cs').tap();
    check(await list.locator('.now .on').count() === 1, 'a tap opens it again');

    // Thirteen exercises on one screen, with the timer band showing.
    await list.locator('.now .nm').tap();
    await list.evaluate((l) => (l.scrollTop = 0));
    const fit = await list.evaluate((l) => ({ n: l.querySelectorAll('.unit').length, over: Math.round(l.querySelector('.unit:last-of-type') && [...l.querySelectorAll('.unit')].at(-1).getBoundingClientRect().bottom - l.getBoundingClientRect().bottom) }));
    check(fit.n === 12 && fit.over <= 0 && await page.locator('#top').isVisible(), `13 exercises fit without scrolling, ${-fit.over} px to spare`);
    await shot(page, `s02-minimized-${small ? 'island' : 'notch'}`);
    check(await list.evaluate((l) => l.scrollWidth <= l.clientWidth), 'nothing runs off the side');
    check(errors.length === 0, `no page errors ${errors.join(' / ')}`);
    await ctx.close();
  }
}

/** In real time: the bar moves in small steps on every frame, and script stays out of it. */
async function smooth() {
  console.log('Smooth countdown');
  const { page, ctx } = await open({ clock: false });
  await importV1(page);
  await page.locator('#dock button').tap();
  await page.waitForSelector('#list');
  const b = await page.locator('#dock button').boundingBox();
  await page.mouse.move(b.x + 90, b.y + 40);
  await page.mouse.down();
  await page.waitForTimeout(650);
  await page.mouse.up();
  const r = await page.evaluate(() => new Promise((res) => {
    let changes = 0;
    const ob = new MutationObserver((m) => (changes += m.length));
    ob.observe(document.getElementById('top'), { subtree: true, childList: true, characterData: true, attributes: true });
    const w = [], f = document.getElementById('fill'), t0 = performance.now();
    const go = () => {
      w.push([performance.now() - t0, f.getBoundingClientRect().width]);
      if (performance.now() - t0 < 3000) requestAnimationFrame(go);
      else res({ w, changes });
    };
    requestAnimationFrame(go);
  }));
  const steps = r.w.slice(1).map((x, i) => ({ d: r.w[i][1] - x[1], ms: x[0] - r.w[i][0] }));
  const moved = steps.filter((x) => x.d > 0).length / steps.length;
  const rate = (r.w[0][1] - r.w.at(-1)[1]) / (r.w.at(-1)[0] - r.w[0][0]);
  const jump = Math.max(...steps.map((x) => Math.abs(x.d - rate * x.ms)));
  check(moved > 0.9 && jump < 2.5, `moves on ${Math.round(moved * 100)}% of ${steps.length} frames, never off by more than ${jump.toFixed(2)} px`);
  check(r.changes <= 5, `the page itself changed ${r.changes} times in 3 seconds, once a second`);
  await ctx.close();
}

// Each part has its own phone, so they run side by side; the timing check runs alone after them.
// `node e2e/gym.mjs removing sheet` runs only those parts.
const only = process.argv.slice(2);
const all = { layout, buttons, removing, templates, sheet };
const parts = await Promise.allSettled(Object.entries(all).filter(([k]) => !only.length || only.includes(k)).map(([, f]) => f()));
for (const p of parts) if (p.status === 'rejected') check(false, `stopped: ${p.reason?.stack ?? p.reason}`);
if (!only.length || only.includes('smooth')) await smooth();
await browser.close();
s.close();
console.log(failures() ? `\n${failures()} checks failed` : '\nAll checks passed');
process.exit(failures() ? 1 : 0);
