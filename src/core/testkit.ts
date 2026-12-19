// Invented exercises and templates for tests. Never real data.
import { newExercise, startWorkout } from './plan';
import type { Data, Exercise, Template, Workout } from './types';
import { DEFAULT_SETTINGS } from './types';
import type { Ctx } from './workout';

export const T0 = Date.UTC(2026, 11, 1, 17, 0, 0);
export const sec = (n: number) => n * 1000;

export function sampleExercises(): Exercise[] {
  const s = { restSec: 90 };
  return [
    newExercise('sq', 'Back squat', s, { restSec: 120 }),
    newExercise('row', 'One-arm row', s, { sides: true, restSec: 60 }),
    newExercise('pl', 'Plank', s, { fields: ['t'], restSec: 45 }),
    newExercise('sc', 'Suitcase carry', s, { fields: ['w', 'd'], sides: true, restSec: 60 }),
    newExercise('ip', 'Incline press', s, { restSec: 90, setSec: 40 }),
    newExercise('fp', 'Face pull', s, { restSec: 60 }),
    newExercise('cr', 'Calf raise', s, { restSec: 45, setSec: 30, autoRest: true, readySec: 0 }),
    newExercise('hc', 'Hammer curl', s, { restSec: 60, alternatives: ['cc'] }),
    newExercise('cc', 'Cable curl', s, { restSec: 60 }),
    newExercise('bk', 'Bike', s, { fields: ['t'], restSec: 0, warmup: true, readySec: 0 }),
  ];
}

export function sampleTemplate(): Template {
  return {
    id: 'tb', name: 'Session B', groupRest: { a: 0 },
    items: [
      { id: 'i0', exerciseId: 'bk', sets: 1, warmup: true },
      { id: 'i1', exerciseId: 'sq', sets: 3 },
      { id: 'i2', exerciseId: 'row', sets: 3 },
      { id: 'i3', exerciseId: 'pl', sets: 3 },
      { id: 'i4', exerciseId: 'sc', sets: 2 },
      { id: 'i5', exerciseId: 'ip', sets: 3, group: 'a' },
      { id: 'i6', exerciseId: 'fp', sets: 3, group: 'a' },
      { id: 'i7', exerciseId: 'cr', sets: 2 },
      { id: 'i8', exerciseId: 'hc', sets: 2 },
    ],
  };
}

export function sampleData(): Data {
  return { exercises: sampleExercises(), templates: [sampleTemplate()], workouts: [], settings: { ...DEFAULT_SETTINGS, rotation: ['tb'], rotationNext: 0 } };
}

let n = 0;
export const ids = () => `id${++n}`;

export function begin(data = sampleData(), now = T0): { w: Workout; ctx: Ctx; data: Data } {
  const w = startWorkout(data, data.templates[0]!, { now, id: 'w' + ++n, newId: ids, fromRotation: true });
  const byId = new Map(data.exercises.map((x) => [x.id, x]));
  return { w, data, ctx: { ex: (id) => byId.get(id)! } };
}

export const byEx = (w: Workout, exerciseId: string) => w.entries.find((e) => e.exerciseId === exerciseId)!;
