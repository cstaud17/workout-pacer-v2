import { expect, test } from 'vitest';
import { begin, byEx, ids, sec, T0 } from './testkit';
import {
  addEntry, adjust, advance, blocksOf, current, done, entrySecondsLeft, go, move, nudge, pair, removeEntry, restNow, setGroupRest,
  setNext, setPlanned, setSkipped, sideAt, skip, split, start, stillGoing, swap, SWITCH_SEC, workLen, fixSet, foldSet, setWarmup, undoLog,
} from './workout';

test('a whole workout runs to the end, resting after each set', () => {
  const { w, ctx } = begin();
  let now = T0;
  let guard = 0;
  while (w.run.phase !== 'end' && guard++ < 200) {
    if (w.run.phase === 'rest' || w.run.phase === 'ready') skip(w, ctx, (now += sec(1)));
    else if (w.run.phase === 'work') done(w, ctx, (now += sec(5)));
    else done(w, ctx, (now += sec(30)));
  }
  expect(w.run.phase).toBe('end');
  expect(w.entries.every((e) => e.sets.length === e.planned)).toBe(true);
  expect(current(w)).toBeUndefined();
});

test('Done logs the pre-filled numbers and rests; the next set carries a changed weight', () => {
  const { w, ctx } = begin();
  done(w, ctx, T0 + sec(60)); // the bike warm-up has no rest
  expect(current(w)!.exerciseId).toBe('sq');
  w.run.draft.w = 190;
  done(w, ctx, T0 + sec(120));
  const sq = byEx(w, 'sq');
  expect(sq.sets[0]).toMatchObject({ w: 190, r: 10, tookSec: 60 });
  expect(w.run.phase).toBe('rest');
  expect(w.run.endsAt).toBe(T0 + sec(120) + sec(120));
  expect(w.run.draft.w).toBe(190);
});

test('last time fills the numbers, set by set', () => {
  const { w, ctx } = begin();
  w.last['row'] = { date: 0, sets: [{ w: 55, r: 10 }, { w: 55, r: 9, right: { r: 8 } }] };
  go(w, ctx, byEx(w, 'row').id, T0);
  expect(w.run.draft).toEqual({ w: 55, r: 10 });
  done(w, ctx, T0 + sec(30));
  skip(w, ctx, T0 + sec(31));
  expect(w.run.draft).toEqual({ w: 55, r: 9, right: { r: 8 } });
});

test('rest that ended while the phone was locked shows how long ago, and nothing runs twice', () => {
  const { w, ctx } = begin();
  done(w, ctx, T0);
  done(w, ctx, T0 + sec(30)); // squat set 1, rest 120
  const events = advance(w, ctx, T0 + sec(30 + 120 + 45));
  expect(events).toEqual(['rest-over']);
  expect(w.run.phase).toBe('over');
  expect(w.run.endsAt).toBe(T0 + sec(150));
  expect(advance(w, ctx, T0 + sec(400))).toEqual([]);
});

test('rest can be shortened, lengthened and skipped, never into the past', () => {
  const { w, ctx } = begin();
  done(w, ctx, T0);
  done(w, ctx, T0 + sec(10));
  adjust(w, 15, T0 + sec(20));
  expect(w.run.endsAt).toBe(T0 + sec(145));
  adjust(w, -600, T0 + sec(20));
  expect(w.run.endsAt).toBe(T0 + sec(25)); // −15 never ends the rest
  skip(w, ctx, T0 + sec(21));
  expect(w.run.phase).toBe('set');
});

test('a timed exercise: Start, get ready, then later sets start by themselves after rest', () => {
  const { w, ctx } = begin();
  const ip = byEx(w, 'ip');
  go(w, ctx, ip.id, T0);
  start(w, ctx, T0);
  expect(w.run.phase).toBe('ready');
  advance(w, ctx, T0 + sec(10));
  expect(w.run).toMatchObject({ phase: 'work', len: 40, endsAt: T0 + sec(50) });
  // It waits for me: past the end the clock counts over time.
  advance(w, ctx, T0 + sec(70));
  expect(w.run.phase).toBe('work');
  done(w, ctx, T0 + sec(70));
  expect(ip.sets[0]!.tookSec).toBe(70);
  // Superset with face pull, no rest between: face pull is next, at once.
  expect(current(w)!.exerciseId).toBe('fp');
  expect(w.run.phase).toBe('set');
  done(w, ctx, T0 + sec(100));
  expect(w.run.phase).toBe('rest');
  expect(current(w)!.exerciseId).toBe('ip');
  expect(advance(w, ctx, T0 + sec(100 + 60))).toEqual(['go']);
  expect(w.run).toMatchObject({ phase: 'work', since: T0 + sec(160) });
});

test('an exercise that starts rest by itself logs an assumed set; Still going takes it back', () => {
  const { w, ctx } = begin();
  const cr = byEx(w, 'cr');
  go(w, ctx, cr.id, T0);
  start(w, ctx, T0); // no get-ready for calf raise
  expect(w.run.phase).toBe('work');
  advance(w, ctx, T0 + sec(31));
  expect(cr.sets[0]).toMatchObject({ assumed: true });
  expect(cr.sets[0]!.tookSec).toBeUndefined();
  expect(w.run.phase).toBe('rest');
  stillGoing(w, ctx, T0 + sec(35));
  expect(cr.sets).toHaveLength(0);
  expect(w.run).toMatchObject({ phase: 'work', cur: cr.id, endsAt: T0 + sec(50) });
  done(w, ctx, T0 + sec(40));
  expect(cr.sets[0]!.assumed).toBeUndefined();
});

test('sets that ran out while the phone was locked are all marked assumed', () => {
  const { w, ctx } = begin();
  const cr = byEx(w, 'cr');
  go(w, ctx, cr.id, T0);
  start(w, ctx, T0);
  // 30s set, 45s rest, 30s set, then the rest before the next exercise: all pass while away.
  const events = advance(w, ctx, T0 + sec(200));
  expect(events).toEqual(['assumed', 'go', 'assumed', 'rest-over']);
  expect(cr.sets.map((s) => s.assumed)).toEqual([true, true]);
  expect(cr.sets[1]!.at).toBe(T0 + sec(105));
});

test('a plank counts down its own time and logs it; Still going keeps counting what was held', () => {
  const { w, ctx } = begin();
  const pl = byEx(w, 'pl');
  w.last['pl'] = { date: 0, sets: [{ t: 45 }] };
  go(w, ctx, pl.id, T0);
  expect(w.run.draft.t).toBe(45);
  start(w, ctx, T0);
  advance(w, ctx, T0 + sec(10)); // get ready
  advance(w, ctx, T0 + sec(55));
  expect(pl.sets[0]).toMatchObject({ t: 45, assumed: true });
  stillGoing(w, ctx, T0 + sec(57));
  done(w, ctx, T0 + sec(62));
  expect(pl.sets[0]!.t).toBe(52);
  expect(pl.sets[0]!.assumed).toBeUndefined();
});

test('Done during a timed plank logs the time held', () => {
  const { w, ctx } = begin();
  const pl = byEx(w, 'pl');
  go(w, ctx, pl.id, T0);
  start(w, ctx, T0);
  skip(w, ctx, T0 + sec(2));
  done(w, ctx, T0 + sec(24));
  expect(pl.sets[0]!.t).toBe(22);
});

test('two-sided timed sets switch sides on their own', () => {
  const { ctx } = begin();
  const x = { ...ctx.ex('pl'), sides: true };
  expect(workLen(x, { t: 30 })).toBe(60 + SWITCH_SEC);
  expect(sideAt(x, { t: 30 }, 10)).toEqual({ side: 1, left: 20 });
  expect(sideAt(x, { t: 30 }, 32)).toEqual({ side: 'switch', left: 3 });
  expect(sideAt(x, { t: 30 }, 40)).toEqual({ side: 2, left: 25 });
});

test('a superset alternates, rests after each round, and can rest between when asked', () => {
  const { w, ctx } = begin();
  const ip = byEx(w, 'ip'), fp = byEx(w, 'fp');
  go(w, ctx, ip.id, T0);
  done(w, ctx, T0 + sec(1));
  expect([current(w)!.id, w.run.phase]).toEqual([fp.id, 'set']);
  setGroupRest(w, ip.group!, 30);
  done(w, ctx, T0 + sec(2));
  expect([current(w)!.id, w.run.phase, w.run.len]).toEqual([ip.id, 'rest', 60]);
  skip(w, ctx, T0 + sec(3));
  done(w, ctx, T0 + sec(4));
  expect([current(w)!.id, w.run.phase, w.run.len]).toEqual([fp.id, 'rest', 30]);
});

test('a superset made halfway alternates in list order rather than catching up', () => {
  const { w, ctx } = begin();
  const ip = byEx(w, 'ip'), fp = byEx(w, 'fp');
  split(w, ip.group!);
  go(w, ctx, ip.id, T0);
  done(w, ctx, T0 + sec(1));
  skip(w, ctx, T0 + sec(2));
  pair(w, fp.id, ip.id);
  done(w, ctx, T0 + sec(3)); // incline 2
  expect([current(w)!.id, w.run.phase]).toEqual([fp.id, 'set']);
  done(w, ctx, T0 + sec(4)); // face pull 1
  expect([current(w)!.id, w.run.phase]).toEqual([ip.id, 'rest']);
  skip(w, ctx, T0 + sec(5));
  done(w, ctx, T0 + sec(6)); // incline 3, its last
  expect([current(w)!.id, w.run.phase]).toEqual([fp.id, 'set']);
  done(w, ctx, T0 + sec(7)); // face pull 2: only face pull is left, so rest
  expect([current(w)!.id, w.run.phase]).toEqual([fp.id, 'rest']);
});

test('a rest can start on the spot mid-superset', () => {
  const { w, ctx } = begin();
  go(w, ctx, byEx(w, 'ip').id, T0);
  done(w, ctx, T0 + sec(1));
  restNow(w, ctx, T0 + sec(2));
  expect(w.run).toMatchObject({ phase: 'rest', len: 90, cur: byEx(w, 'fp').id });
});

test('jumping around keeps partly finished exercises, and a running rest keeps running', () => {
  const { w, ctx } = begin();
  const row = byEx(w, 'row'), sc = byEx(w, 'sc');
  go(w, ctx, row.id, T0);
  done(w, ctx, T0 + sec(20));
  expect(w.run.phase).toBe('rest');
  go(w, ctx, sc.id, T0 + sec(25));
  expect(w.run).toMatchObject({ phase: 'rest', cur: sc.id });
  skip(w, ctx, T0 + sec(30));
  done(w, ctx, T0 + sec(60));
  expect(row.sets).toHaveLength(1);
  expect(sc.sets).toHaveLength(1);
  go(w, ctx, row.id, T0 + sec(61));
  expect(current(w)).toBe(row);
});

test('tapping the current exercise folds it; tapping another opens that one', () => {
  const { w, ctx } = begin();
  const first = current(w)!;
  go(w, ctx, first.id, T0);
  expect(w.run.small).toBe(true);
  done(w, ctx, T0 + sec(5));
  expect(w.run.small).toBe(true);
  go(w, ctx, byEx(w, 'pl').id, T0 + sec(6));
  expect(w.run.small).toBe(false);
});

test('the current set shrinks separately, and stays that way as the workout moves on', () => {
  const { w, ctx } = begin();
  foldSet(w);
  expect([w.run.smallSet, w.run.small]).toEqual([true, undefined]);
  go(w, ctx, byEx(w, 'sq').id, T0);
  const before = { entry: w.run.cur!, run: structuredClone(w.run) };
  done(w, ctx, T0 + sec(30));
  skip(w, ctx, T0 + sec(31));
  expect(w.run.smallSet).toBe(true);
  go(w, ctx, w.run.cur!, T0 + sec(32)); // fold the exercise and open it again
  go(w, ctx, w.run.cur!, T0 + sec(33));
  go(w, ctx, byEx(w, 'pl').id, T0 + sec(34));
  expect([w.run.smallSet, w.run.small]).toEqual([true, false]);
  foldSet(w); // opened since: Undo leaves it open
  undoLog(w, ctx, { ...before, at: byEx(w, 'sq').sets[0]!.at }, T0 + sec(35));
  expect(byEx(w, 'sq').sets).toHaveLength(0);
  expect(w.run.smallSet).toBe(false);
});

test('a superset can be made and split even with sets done, and blocks move', () => {
  const { w, ctx } = begin();
  const cr = byEx(w, 'cr'), hc = byEx(w, 'hc'), sq = byEx(w, 'sq');
  go(w, ctx, cr.id, T0);
  done(w, ctx, T0 + sec(5));
  pair(w, hc.id, cr.id);
  expect(hc.group).toBe(cr.group);
  expect(blocksOf(w).map((b) => b.map((e) => e.exerciseId).join('+'))).toContain('cr+hc');
  split(w, cr.group!);
  expect(cr.group ?? hc.group).toBeUndefined();
  move(w, [hc.id], sq.id, false);
  expect(w.entries[1]).toBe(hc);
  nudge(w, hc.id, 1);
  expect(w.entries[2]).toBe(hc);
  // Moving past a finished exercise skips over it.
  hc.sets = [{ w: 1, r: 1, at: T0 }, { w: 1, r: 1, at: T0 }];
  const row = byEx(w, 'row');
  nudge(w, row.id, -1);
  expect(w.entries.slice(1, 4).map((e) => e.exerciseId)).toEqual(['row', 'sq', 'hc']);
  // Dragging one exercise out of a superset takes it out of the superset.
  const ip = byEx(w, 'ip');
  move(w, [ip.id], sq.id, false);
  expect(ip.group).toBeUndefined();
  expect(byEx(w, 'fp').group).toBeUndefined();
});

test('sets can be added and removed, exercises skipped, removed, swapped and added', () => {
  const { w, ctx } = begin();
  const bk = current(w)!;
  setPlanned(w, ctx, bk.id, 3, T0);
  expect(bk.planned).toBe(3);
  done(w, ctx, T0 + sec(5));
  setPlanned(w, ctx, bk.id, 0, T0);
  expect(bk.planned).toBe(1);
  expect(current(w)!.exerciseId).toBe('sq');
  setSkipped(w, ctx, current(w)!.id, true, T0);
  expect(current(w)!.exerciseId).toBe('row');
  const hc = byEx(w, 'hc');
  swap(w, ctx, hc.id, ctx.ex('cc'), undefined, ids(), T0);
  expect(hc).toMatchObject({ exerciseId: 'cc', name: 'Cable curl' });
  removeEntry(w, ctx, hc.id, T0);
  expect(w.entries.some((e) => e === hc)).toBe(false);
  addEntry(w, ctx, { id: 'new', exerciseId: 'hc', name: 'Hammer curl', planned: 2, sets: [] }, { date: 0, sets: [{ w: 25, r: 12 }] }, T0);
  go(w, ctx, 'new', T0);
  expect(w.run.draft).toEqual({ w: 25, r: 12 });
});

test('a swap after sets were done keeps them and moves the rest to the new exercise', () => {
  const { w, ctx } = begin();
  const hc = byEx(w, 'hc');
  go(w, ctx, hc.id, T0);
  done(w, ctx, T0 + sec(5));
  swap(w, ctx, hc.id, ctx.ex('cc'), undefined, 'swapped', T0 + sec(6));
  expect(hc).toMatchObject({ planned: 1, exerciseId: 'hc' });
  expect(current(w)).toMatchObject({ id: 'swapped', exerciseId: 'cc', planned: 1 });
});

test('fixing a set replaces its numbers and clears assumed; next time is kept on the entry', () => {
  const { w, ctx } = begin();
  done(w, ctx, T0);
  const bk = w.entries[0]!;
  bk.sets[0]!.assumed = true;
  fixSet(w, bk.id, 0, { t: 300 });
  expect(bk.sets[0]).toMatchObject({ t: 300, at: T0 });
  expect(bk.sets[0]!.assumed).toBeUndefined();
  setNext(w, bk.id, { dir: 'up', note: '  longer  ' });
  expect(bk.next).toEqual({ dir: 'up', note: 'longer' });
  setNext(w, bk.id, { note: ' ' });
  expect(bk.next).toBeUndefined();
});

test('the last set of an exercise asks for next time', () => {
  const { w, ctx } = begin();
  done(w, ctx, T0);
  expect(w.run.nextFor).toBe(w.entries[0]!.id);
  done(w, ctx, T0 + sec(9));
  expect(w.run.nextFor).toBeUndefined();
  // It lasts through the rest after the last set, and no longer.
  const sq = current(w)!;
  skip(w, ctx, T0 + sec(19));
  done(w, ctx, T0 + sec(20)); // squat 2
  skip(w, ctx, T0 + sec(21));
  done(w, ctx, T0 + sec(22)); // squat 3, its last
  expect([w.run.nextFor, w.run.phase]).toEqual([sq.id, 'rest']);
  skip(w, ctx, T0 + sec(30));
  expect(w.run.nextFor).toBeUndefined();
});

test('time left counts sets and rests, half a rest for supersets', () => {
  const { w, ctx } = begin();
  const ip = byEx(w, 'ip');
  expect(entrySecondsLeft(w, ctx, ip)).toBe(3 * (40 + 45));
  expect(entrySecondsLeft(w, ctx, byEx(w, 'sq'))).toBe(3 * (40 + 120));
});

test('Undo takes back the last set and puts everything back as it was', () => {
  const { w, ctx } = begin();
  go(w, ctx, byEx(w, 'sq').id, T0);
  w.run.draft = { w: 190, r: 5 };
  const run = structuredClone(w.run);
  done(w, ctx, T0 + sec(30));
  const u = { entry: byEx(w, 'sq').id, at: T0 + sec(30), run };
  undoLog(w, ctx, u, T0 + sec(33));
  expect(byEx(w, 'sq').sets).toEqual([]);
  expect(w.run).toEqual(run);
  undoLog(w, ctx, u, T0 + sec(34)); // a second tap does nothing
  expect(w.run).toEqual(run);
});

test('Undo during a timed set lets its clock carry on, but never logs it again by itself', () => {
  const { w, ctx } = begin();
  const cr = byEx(w, 'cr');
  go(w, ctx, cr.id, T0);
  start(w, ctx, T0);
  const run = structuredClone(w.run);
  done(w, ctx, T0 + sec(28));
  const other = structuredClone(w);
  const u = { entry: cr.id, at: T0 + sec(28), run };
  undoLog(w, ctx, u, T0 + sec(29));
  expect(w.run).toMatchObject({ phase: 'work', endsAt: T0 + sec(30) });
  undoLog(other, ctx, u, T0 + sec(32));
  advance(other, ctx, T0 + sec(32));
  expect(other.run.phase).toBe('set');
  expect(byEx(other, 'cr').sets).toEqual([]);
});

test('the warm-up stays together at the top, and moving across its edge changes the setting', () => {
  const { w } = begin();
  const names = () => w.entries.map((e) => e.exerciseId + (e.warmup ? '*' : '')).join(' ');
  const id = (x: string) => byEx(w, x).id;
  w.last['row'] = { date: 0, sets: [{ w: 55, r: 10 }] };
  setWarmup(w, id('row'), true);
  expect(names()).toBe('bk* row* sq pl sc ip fp cr hc');
  expect(w.last['row:warmup']).toEqual(w.last['row']); // last time comes along
  move(w, [id('pl')], id('bk'), false); // dragged in
  expect(names()).toBe('pl* bk* row* sq sc ip fp cr hc');
  move(w, [id('bk')], id('sq'), false); // dropped just past the edge: out
  expect(names()).toBe('pl* row* bk sq sc ip fp cr hc');
  nudge(w, id('bk'), -1); // Up at the edge steps in
  expect(names()).toBe('pl* row* bk* sq sc ip fp cr hc');
  nudge(w, id('bk'), 1);
  expect(names()).toBe('pl* row* bk sq sc ip fp cr hc');
  setWarmup(w, id('ip'), true); // a superset goes as a whole
  expect(names()).toBe('pl* row* ip* fp* bk sq sc cr hc');
  pair(w, id('sq'), id('row'));
  expect(names()).toBe('pl* row* sq* ip* fp* bk sc cr hc');
  // A finished warm-up is folded away: Up stops below it.
  for (const e of w.entries) if (e.warmup) e.skipped = true;
  nudge(w, id('bk'), -1);
  expect(names()).toBe('pl* row* sq* ip* fp* bk sc cr hc');
});
