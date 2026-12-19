import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { makeBackup, readBackup } from './backup';
import { fromV1 } from './importV1';
import { notesCell, obsidianUrl, setCell, workoutToNote } from './note';
import { parseCell, parseNote } from './noteFormat';
import { finishWorkout, lastTime } from './plan';
import { begin, byEx, sampleData, sec, T0 } from './testkit';
import { DEFAULT_SETTINGS, type Data } from './types';
import { done, go, setNext, skip } from './workout';

test('cells for every kind of set, read back by the shared parser', () => {
  expect(setCell({ at: 0, w: 50, d: 40 })).toBe('50 x 40yd');
  expect(setCell({ at: 0, w: 50, d: 40, right: { d: 30 } })).toBe('50 x L40yd / R30yd');
  expect(setCell({ at: 0, w: 40, r: 10, right: { r: 8 } })).toBe('40 x L10 / R8');
  expect(setCell({ at: 0, t: 30, right: { t: 25 } })).toBe('L30s / R25s');
  expect(setCell({ at: 0, w: 25, t: 45 })).toBe('25 x 45s');
  expect(setCell({ at: 0, w: 0, r: 12 })).toBe('BW x 12');
  expect(setCell({ at: 0, w: 167.5, r: 5 })).toBe('167.5 x 5');
  expect(parseCell(setCell({ at: 0, w: 50, d: 40, right: { d: 30 } }))).toMatchObject({ weight: 50, dist: 40, right: { dist: 30 } });
  expect(notesCell({ id: '', exerciseId: '', name: '', planned: 1, sets: [], next: { dir: 'up', note: 'slower; on the way down' } })).toBe('next: up; slower, on the way down');
});

test('a finished workout becomes a note that reads back with every value', () => {
  const data = sampleData();
  const { w, ctx } = begin(data);
  let now = T0;
  const sc = byEx(w, 'sc');
  go(w, ctx, sc.id, now);
  w.run.draft = { w: 50, d: 40 };
  done(w, ctx, (now += sec(60)));
  skip(w, ctx, (now += sec(1)));
  w.run.draft = { w: 50, d: 40, right: { d: 30 } };
  done(w, ctx, (now += sec(60)));
  setNext(w, sc.id, { dir: 'up', note: 'slower on the way down' });
  w.notes = 'Good day\nLeft grip weak';
  w.energy = 4;
  w.pain = 'none';
  finishWorkout(w, data.settings, now);
  const note = workoutToNote(w, (id) => ctx.ex(id).sides);
  expect(note.fileName).toBe('2026-12-01 Session B');
  const n = parseNote(note.text);
  expect(n.props).toMatchObject({ session: { value: 'B' }, energy: { value: '4' }, pain: { value: 'none' }, 'pacer-id': { value: w.id } });
  const row = n.rows.find((r) => r.exercise === 'Suitcase carry')!;
  expect(row.target).toBe('2 sets per side');
  expect(row.sets[0]).toMatchObject({ weight: 50, dist: 40, distUnit: 'yd' });
  expect(row.sets[1]).toMatchObject({ weight: 50, dist: 40, right: { dist: 30 } });
  expect(row.notes).toEqual({ comment: 'slower on the way down', setNotes: {}, next: 'up' });
  expect(n.notes).toEqual(['Good day', 'Left grip weak']);
  const url = obsidianUrl('Main', '/Health/Fitness/Workout Log/', note);
  expect(url.startsWith('obsidian://new?vault=Main&file=Health%2FFitness%2FWorkout%20Log%2F2026-12-01%20Session%20B&content=')).toBe(true);
});

test('a backup reads back, and damaged files change nothing', () => {
  const data = sampleData();
  const r = readBackup(JSON.stringify(makeBackup(data, T0)));
  expect(r.kind).toBe('v2');
  if (r.kind === 'v2') expect(r.backup.data).toEqual(data);
  expect(readBackup('nope').kind).toBe('error');
  expect(readBackup(JSON.stringify({ app: 'workout-pacer-v2', format: 1, data: { exercises: [{}] } })).kind).toBe('error');
});

/** A small invented V1 backup with each case the importer handles. */
function v1Backup() {
  const ex = (id: string, name: string, trackingType: string, o = {}) => ({ id, name, muscleGroups: [], trackingType, cues: `${name} cue`, alternativeIds: [], defaultRestSec: 60, archived: false, ...o });
  const item = (id: string, exerciseId: string, o = {}) => ({ id, exerciseId, sets: 2, restSec: 45, priority: 'core', ...o });
  const log = (id: string, sessionId: string, exerciseId: string, itemId: string | undefined, setIndex: number, o = {}) => ({ id, sessionId, exerciseId, ...(itemId && { itemId }), setIndex, type: 'working', completedAt: T0 + setIndex * 1000 + id.length, ...o });
  return {
    app: 'workout-pacer', format: 1, exportedAt: T0,
    data: {
      exercises: [
        ex('a', 'Back squat', 'weight_reps'), ex('b', 'Suitcase carry', 'distance_time', { alternativeIds: ['a', 'zz'] }),
        ex('c', 'Plank', 'time'), ex('d', 'Old thing', 'reps', { archived: true }), ex('e', 'Band walk', 'reps', { warmup: true }),
      ],
      splits: [{ id: 's', name: 'Full body', templateIds: ['t1'], nextIndex: 0, active: true, archived: false }],
      templates: [{ id: 't1', name: 'Session A', archived: false, items: [
        item('i0', 'e', { warmup: true, restSec: 10 }), item('i1', 'a', { workSec: 45, supersetGroup: 'x' }), item('i2', 'b', { perSide: true, restSec: 60 }),
        item('i3', 'c', { supersetGroup: 'x', workSec: 30 }), item('i4', 'd'),
      ] }],
      sessions: [
        { id: 'w1', templateId: 't1', title: 'Session A', startedAt: T0, endedAt: T0 + 3600e3, plannedItems: [], status: 'completed', exportedAt: T0 },
        { id: 'w2', startedAt: T0 + 1e8, plannedItems: [], status: 'abandoned' },
      ],
      setLogs: [
        log('l1', 'w1', 'a', 'i1', 0, { weight: 185, weightUnit: 'lb', reps: 5 }),
        log('l2', 'w1', 'a', 'i1', 1, { weight: 100, weightUnit: 'kg', reps: 5, note: 'grip slipped', nextTime: 'up' }),
        log('l3', 'w1', 'b', undefined, 0, { weight: 50, weightUnit: 'lb', distance: 36.576, durationSec: 40 }),
        log('l4', 'w1', 'c', undefined, 0, { durationSec: 45, nextTime: 'same' }),
        log('l5', 'w2', 'a', 'i1', 0, { weight: 1, reps: 1 }),
      ],
      settings: [{ id: 'settings', units: 'lb', weightStep: 5, timersEnabled: true, sound: true, vibrate: true, defaultRestSec: 30, defaultWorkSec: 45, vaultName: 'Main', vaultFolder: 'Health/Fitness/Workout Log' }],
    },
  };
}

const empty = (): Data => ({ exercises: [], templates: [], workouts: [], settings: { ...DEFAULT_SETTINGS } });

test('a V1 backup comes in: per side moves to the exercise, only finished workouts, nothing silently lost', () => {
  const r = readBackup(JSON.stringify(v1Backup()));
  expect(r.kind).toBe('v1');
  if (r.kind !== 'v1') return;
  const { data, report } = fromV1(r.backup, empty());
  expect(report).toMatchObject({ exercises: 4, templates: 1, rotation: 1, workouts: 1, sets: 4 });
  expect(report.notes.join(' ')).toMatch(/1 archived exercise.*1 unfinished workout.*1 set in kilograms.*1 note on a set/);
  const ex = (id: string) => data.exercises.find((x) => x.id === id)!;
  expect(ex('a')).toMatchObject({ fields: ['w', 'r'], sides: false, setSec: 45, restSec: 45, cues: 'Back squat cue' });
  expect(ex('b')).toMatchObject({ fields: ['w', 'd'], sides: true, restSec: 60, alternatives: ['a'] });
  expect(ex('c')).toMatchObject({ fields: ['t'], setSec: 0, autoRest: true });
  expect(ex('e').warmup).toBe(true);
  expect(data.templates[0]!.items.map((i) => i.exerciseId)).toEqual(['e', 'a', 'b', 'c']);
  expect(data.templates[0]!.items[1]).toMatchObject({ group: 'x' });
  const w = data.workouts[0]!;
  expect(w).toMatchObject({ id: 'v1:w1', status: 'done', exportedAt: T0, fromV1: true });
  expect(w.notes).toContain('Back squat, set 2: grip slipped');
  expect(lastTime(data.workouts, 'a')).toMatchObject({ sets: [{ w: 185, r: 5 }, { w: 220.5, r: 5 }], next: { dir: 'up' } });
  expect(lastTime(data.workouts, 'b')!.sets).toEqual([{ w: 50, d: 40 }]);
  expect(lastTime(data.workouts, 'c')).toEqual({ date: T0, sets: [{ t: 45 }] });
  expect(data.settings).toMatchObject({ rotation: ['t1'], rotationNext: 0, vault: 'Main' });
  // Importing again replaces rather than duplicates.
  const again = fromV1(r.backup, data).data;
  expect([again.exercises.length, again.templates.length, again.workouts.length]).toEqual([4, 1, 1]);
});

// The real backup stays in private/ and is never committed; this runs only where it exists.
const dir = new URL('../../private/', import.meta.url);
const real = existsSync(dir) ? readdirSync(dir).filter((f) => /^workout-pacer-.*\.json$/.test(f)) : [];
test.runIf(real.length > 0)('the real V1 backup imports, and every imported workout exports and reads back', () => {
  const r = readBackup(readFileSync(new URL(real.at(-1)!, dir), 'utf8'));
  expect(r.kind).toBe('v1');
  if (r.kind !== 'v1') return;
  const { data, report } = fromV1(r.backup, empty());
  const v1 = r.backup.data;
  const finished = new Set(v1.sessions.filter((s) => s.status === 'completed').map((s) => s.id));
  const known = new Set(v1.exercises.filter((x) => !x.archived).map((x) => x.id));
  expect(report.sets).toBe(v1.setLogs.filter((l) => finished.has(l.sessionId) && known.has(l.exerciseId)).length);
  expect(report.templates).toBe(v1.templates.filter((t) => !t.archived).length);
  expect(data.templates.every((t) => t.items.length >= 10)).toBe(true);
  for (const w of data.workouts) {
    const n = parseNote(workoutToNote(w, (id) => data.exercises.find((x) => x.id === id)!.sides).text);
    const cells = n.rows.flatMap((row) => row.sets).filter((c) => c.raw);
    expect(cells.length).toBe(w.entries.reduce((t, e) => t + e.sets.length, 0));
    expect(cells.every((c) => Object.keys(c).length > 1)).toBe(true); // every cell reads as a set
  }
});
