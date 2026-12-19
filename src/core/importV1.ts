// Brings in a Workout Pacer V1 backup: exercises, cues, templates, rotation and finished workouts.
// "Per side", rest and set time lived on V1's template items; here they live on the exercise.
import type { Backup as V1Backup } from './v1/backup';
import type { Exercise as V1Exercise, SetLog as V1Log, TemplateItem as V1Item } from './v1/types';
import type { Data, Entry, Exercise, Field, SetLog, Template, Workout } from './types';

export interface V1Report {
  exercises: number;
  templates: number;
  rotation: number;
  workouts: number;
  sets: number;
  /** Lines saying what was left out or changed. */
  notes: string[];
}

const yards = (m: number) => Math.round((m / 0.9144) * 10) / 10;
const KG = 2.20462;

/** The value seen most often (ties go to the first seen). */
function most<T>(list: T[]): T | undefined {
  const n = new Map<T, number>();
  for (const v of list) n.set(v, (n.get(v) ?? 0) + 1);
  let best: T | undefined, top = 0;
  for (const [v, c] of n) if (c > top) { best = v; top = c; }
  return best;
}

function fieldsFor(x: V1Exercise, logs: V1Log[]): Field[] {
  const has = (k: 'weight' | 'reps' | 'durationSec' | 'distance') => logs.some((l) => l[k] !== undefined && l[k] !== 0);
  switch (x.trackingType) {
    case 'weight_reps': return ['w', 'r'];
    case 'reps': return has('weight') ? ['w', 'r'] : ['r'];
    case 'time': return has('weight') ? ['w', 't'] : ['t'];
    case 'distance_time': return has('weight') ? ['w', 'd'] : ['d'];
  }
}

/**
 * What a V1 backup becomes. Records keep V1's ids (workouts get a `v1:` prefix), so importing the
 * same backup again replaces rather than duplicates. Only finished workouts come in.
 */
export function fromV1(b: V1Backup, current: Data): { data: Data; report: V1Report } {
  const d = b.data;
  const notes: string[] = [];
  const v1s = d.settings[0];
  const items = d.templates.flatMap((t) => t.items);
  const logsOf = new Map<string, V1Log[]>();
  for (const l of d.setLogs) logsOf.set(l.exerciseId, [...(logsOf.get(l.exerciseId) ?? []), l]);

  const exercises: Exercise[] = d.exercises.filter((x) => !x.archived).map((x) => {
    const its = items.filter((i) => i.exerciseId === x.id);
    const fields = fieldsFor(x, logsOf.get(x.id) ?? []);
    const timed = fields.includes('t');
    const work = most(its.map((i) => i.workSec).filter((v): v is number => v !== undefined)) ?? x.defaultWorkSec ?? v1s?.defaultWorkSec ?? 0;
    return {
      id: x.id, name: x.name, fields,
      sides: its.some((i) => i.perSide),
      cues: x.cues.trim(),
      restSec: most(its.map((i) => i.restSec)) ?? x.defaultRestSec,
      setSec: timed ? 0 : work,
      autoRest: timed,
      readySec: 10,
      alternatives: x.alternativeIds.filter((id) => d.exercises.some((o) => o.id === id && !o.archived)),
      ...((x.warmup || (its.length > 0 && its.every((i) => i.warmup))) && { warmup: true }),
    };
  });
  const archived = d.exercises.length - exercises.length;
  if (archived) notes.push(`${archived} archived ${archived === 1 ? 'exercise was' : 'exercises were'} left out.`);
  const known = new Set(exercises.map((x) => x.id));

  const templates: Template[] = d.templates.filter((t) => !t.archived).map((t) => ({
    id: t.id, name: t.name,
    items: t.items.filter((i) => known.has(i.exerciseId)).map((i: V1Item) => ({
      id: i.id, exerciseId: i.exerciseId, sets: i.sets, ...(i.warmup && { warmup: true }), ...(i.supersetGroup && { group: i.supersetGroup }),
    })),
  }));

  // Finished workouts only, mainly so "last time" works from day one.
  const logsBySession = new Map<string, V1Log[]>();
  for (const l of d.setLogs) logsBySession.set(l.sessionId, [...(logsBySession.get(l.sessionId) ?? []), l]);
  const workouts: Workout[] = [];
  let sets = 0, kg = 0, setNotes = 0;
  const unfinished = d.sessions.filter((s) => s.status !== 'completed').length;
  if (unfinished) notes.push(`${unfinished} unfinished ${unfinished === 1 ? 'workout was' : 'workouts were'} left out.`);
  for (const s of d.sessions) {
    if (s.status !== 'completed') continue;
    const logs = (logsBySession.get(s.id) ?? []).filter((l) => known.has(l.exerciseId)).sort((a, b) => a.completedAt - b.completedAt);
    if (!logs.length) continue;
    const order = new Map(s.plannedItems.map((i, k) => [i.id, k]));
    const groups = new Map<string, V1Log[]>();
    for (const l of logs) {
      const key = `${l.itemId ?? ''}|${l.exerciseId}|${l.type === 'warmup' ? 'w' : ''}`;
      groups.set(key, [...(groups.get(key) ?? []), l]);
    }
    const lines: string[] = [];
    const entries: Entry[] = [...groups.values()]
      .sort((a, b) => (a[0]!.type === 'warmup' ? 0 : 1) - (b[0]!.type === 'warmup' ? 0 : 1)
        || (order.get(a[0]!.itemId ?? '') ?? 1e9) - (order.get(b[0]!.itemId ?? '') ?? 1e9) || a[0]!.completedAt - b[0]!.completedAt)
      .map((g, k) => {
        const x = exercises.find((e) => e.id === g[0]!.exerciseId)!;
        const sorted = [...g].sort((a, b) => a.setIndex - b.setIndex || a.completedAt - b.completedAt);
        const out: SetLog[] = sorted.map((l) => {
          let w = l.weight;
          if (w !== undefined && l.weightUnit === 'kg') { w = Math.round(w * KG * 2) / 2; kg++; }
          if (l.note?.trim()) { lines.push(`${x.name}, set ${l.setIndex + 1}: ${l.note.trim()}`); setNotes++; }
          return {
            at: l.completedAt,
            ...(w !== undefined && w !== 0 && x.fields.includes('w') && { w }),
            ...(l.reps !== undefined && x.fields.includes('r') && { r: l.reps }),
            ...(l.durationSec !== undefined && x.fields.includes('t') && { t: l.durationSec }),
            ...(l.distance !== undefined && x.fields.includes('d') && { d: yards(l.distance) }),
          };
        });
        sets += out.length;
        const dir = sorted.map((l) => l.nextTime).filter(Boolean).at(-1);
        const item = s.plannedItems.find((i) => i.id === g[0]!.itemId);
        return {
          id: `${s.id}:${k}`, exerciseId: x.id, name: x.name, planned: Math.max(out.length, item?.sets ?? 0), sets: out,
          ...(g[0]!.type === 'warmup' && { warmup: true }),
          ...(dir === 'up' || dir === 'down' ? { next: { dir } } : {}),
          ...(item && { itemId: item.id }),
        } satisfies Entry;
      });
    workouts.push({
      id: `v1:${s.id}`, ...(s.templateId && { templateId: s.templateId }), title: s.title ?? 'Workout',
      startedAt: s.startedAt, endedAt: s.endedAt ?? logs.at(-1)!.completedAt, status: 'done', entries, groupRest: {}, last: {},
      run: { phase: 'end', since: s.endedAt ?? s.startedAt, draft: {} },
      ...([s.notes?.trim(), ...lines].filter(Boolean).length && { notes: [s.notes?.trim(), ...lines].filter(Boolean).join('\n') }),
      ...(s.exportedAt && { exportedAt: s.exportedAt }),
      fromV1: true,
    });
  }
  if (kg) notes.push(`${kg} ${kg === 1 ? 'set' : 'sets'} in kilograms became pounds.`);
  if (setNotes) notes.push(`${setNotes} ${setNotes === 1 ? 'note on a set was' : 'notes on sets were'} moved into that workout's notes.`);

  const split = d.splits.find((x) => x.active && !x.archived);
  const rotation = split ? split.templateIds.filter((id) => templates.some((t) => t.id === id)) : [];
  const byId = <T extends { id: string }>(old: T[], add: T[]) => [...old.filter((o) => !add.some((a) => a.id === o.id)), ...add];
  const data: Data = {
    exercises: byId(current.exercises, exercises),
    templates: byId(current.templates, templates),
    workouts: byId(current.workouts.filter((w) => w.status === 'done' || !workouts.some((n) => n.id === w.id)), workouts),
    settings: {
      ...current.settings,
      ...(v1s?.vaultName && { vault: v1s.vaultName }),
      ...(v1s?.vaultFolder && { folder: v1s.vaultFolder }),
      ...(rotation.length && { rotation, rotationNext: Math.min(split!.nextIndex, rotation.length - 1) }),
    },
  };
  return { data, report: { exercises: exercises.length, templates: templates.length, rotation: rotation.length, workouts: workouts.length, sets, notes } };
}
