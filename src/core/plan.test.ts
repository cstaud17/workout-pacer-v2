import { expect, test } from 'vitest';
import { cutToFit, finishWorkout, lastTime, pace, paceSuggestion, startWorkout, templateChanges, templateFrom, todaysTemplate } from './plan';
import { begin, byEx, ids, sampleData, sec, T0 } from './testkit';
import { done, nudge, pair, removeEntry, setPlanned, skip } from './workout';
import type { Workout } from './types';

const finished = (w: Workout, at: number): Workout => ({ ...w, status: 'done', startedAt: at, endedAt: at + 3600e3 });

test('a workout starts from the template with its first exercise ready and last time filled in', () => {
  const data = sampleData();
  const old = begin(data, T0).w;
  done(old, begin(data).ctx, T0 + sec(5));
  data.workouts.push(finished(old, T0));
  const w = startWorkout(data, data.templates[0]!, { now: T0 + 864e5, id: 'x', newId: ids });
  expect(w.entries.map((e) => e.exerciseId)).toEqual(['bk', 'sq', 'row', 'pl', 'sc', 'ip', 'fp', 'cr', 'hc']);
  expect(w.run).toMatchObject({ phase: 'set', cur: w.entries[0]!.id });
  expect(w.last['bk:warmup']!.sets).toEqual([{ t: 30 }]);
  expect(byEx(w, 'ip').group).toBe(byEx(w, 'fp').group);
});

test('last time is the newest finished workout with that exercise, warm-ups apart', () => {
  const data = sampleData();
  const a = begin(data, T0).w, b = begin(data, T0).w;
  a.entries[1]!.sets = [{ w: 100, r: 5, at: T0 }];
  b.entries[1]!.sets = [{ w: 110, r: 5, at: T0 }];
  b.entries[1]!.next = { dir: 'up', note: 'try 115' };
  const ws = [finished(b, T0 + 2e8), finished(a, T0 + 1e8)];
  expect(lastTime(ws, 'sq')).toEqual({ date: T0 + 2e8, sets: [{ w: 110, r: 5 }], next: { dir: 'up', note: 'try 115' } });
  expect(lastTime(ws, 'sq', true)).toBeUndefined();
});

test('pace is the median of measured sets; assumed sets and odd ones do not count', () => {
  const { w } = begin();
  const ip = byEx(w, 'ip');
  ip.sets = [30, 34, 38, 300, 3].map((tookSec, i) => ({ w: 50, r: 10, at: T0 + i, tookSec }));
  ip.sets.push({ w: 50, r: 10, at: T0 + 9, tookSec: 10, assumed: true });
  const ws = [finished(w, T0)];
  expect(pace(ws, 'ip')).toBe(36);
  const x = sampleData().exercises.find((e) => e.id === 'ip')!;
  expect(paceSuggestion(x, 36)).toBe(35);
  expect(paceSuggestion(x, 41)).toBeUndefined();
  expect(paceSuggestion({ ...x, setSec: 0 }, 36)).toBeUndefined();
});

test('the rotation offers the next template and finishing moves it on', () => {
  const data = sampleData();
  data.templates.push({ ...data.templates[0]!, id: 'tc', name: 'Session C' });
  data.settings.rotation = ['tb', 'tc'];
  expect(todaysTemplate(data)!.id).toBe('tb');
  const { w } = begin(data);
  const s = finishWorkout(w, data.settings, T0 + 3600e3);
  expect(s).toMatchObject({ rotationNext: 1, sinceBackup: 1 });
  expect(w).toMatchObject({ status: 'done', endedAt: T0 + 3600e3 });
  expect(todaysTemplate({ ...data, settings: s })!.id).toBe('tc');
});

test('a time limit cuts exercises from the end, a superset whole, never warm-ups', () => {
  const data = sampleData();
  const t = data.templates[0]!;
  const all = cutToFit(data, t, 999);
  expect(all.cut).toEqual([]);
  const { cut, total } = cutToFit(data, t, Math.round(all.total / 60) - 12);
  expect(cut[0]).toBe('i8');
  expect(total).toBeLessThanOrEqual((Math.round(all.total / 60) - 12) * 60);
  if (cut.includes('i5')) expect(cut).toContain('i6');
  expect(cutToFit(data, t, 1).cut).not.toContain('i0');
});

test('mid-workout changes are listed once at the end and can be saved to the template', () => {
  const data = sampleData();
  const { w, ctx } = begin(data);
  const t = data.templates[0]!;
  expect(templateChanges(t, w, (id) => id)).toEqual([]);
  setPlanned(w, ctx, byEx(w, 'sq').id, 4, T0);
  pair(w, byEx(w, 'hc').id, byEx(w, 'cr').id);
  nudge(w, byEx(w, 'pl').id, -1);
  removeEntry(w, ctx, byEx(w, 'sc').id, T0);
  const changes = templateChanges(t, w, (id) => id);
  expect(changes).toEqual(expect.arrayContaining(['Back squat: 3 to 4 sets', 'New order', 'Supersets changed', 'Removed sc']));
  const saved = templateFrom(t, w, ids);
  expect(saved.items.map((i) => i.exerciseId)).toEqual(['bk', 'sq', 'pl', 'row', 'ip', 'fp', 'cr', 'hc']);
  expect(saved.items.find((i) => i.exerciseId === 'sq')!.sets).toBe(4);
  expect(saved.items.find((i) => i.exerciseId === 'cr')!.group).toBe(saved.items.find((i) => i.exerciseId === 'hc')!.group);
});

test('a workout started with some items cut puts them back in place when saving', () => {
  const data = sampleData();
  const t = data.templates[0]!;
  const w = startWorkout(data, t, { now: T0, id: 'cut', newId: ids, cut: ['i3', 'i4'] });
  expect(w.entries.map((e) => e.exerciseId)).not.toContain('pl');
  expect(templateChanges(t, w, (id) => id)).toEqual([]);
  expect(templateFrom(t, w, ids).items.map((i) => i.id)).toEqual(t.items.map((i) => i.id));
  skip(w, begin(data).ctx, T0);
});
