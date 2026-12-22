// Everything around a workout: starting one from a template, what I did last time, my pace,
// cutting to a time limit, the rotation, and saving mid-workout changes back to the template.
import { tidyOrder } from './order';
import type { Data, Entry, Exercise, LastTime, Settings, Template, TemplateItem, Values, Workout } from './types';
import { exerciseSeconds, isFull, lastKey, prefill, type Ctx } from './workout';

export const exerciseCtx = (data: Pick<Data, 'exercises' | 'workouts'>): Ctx => {
  const byId = new Map(data.exercises.map((x) => [x.id, x]));
  const paces = new Map<string, number | undefined>();
  return {
    ex: (id) => byId.get(id) ?? missingExercise(id),
    pace: (id) => {
      if (!paces.has(id)) paces.set(id, pace(data.workouts, id));
      return paces.get(id);
    },
  };
};

/** Stands in for an exercise that was deleted, so old workouts still show. */
export const missingExercise = (id: string): Exercise => ({
  id, name: 'Deleted exercise', fields: ['w', 'r'], sides: false, cues: '', restSec: 90, setSec: 0, autoRest: false, readySec: 10, alternatives: [],
});

export function newExercise(id: string, name: string, s: Pick<Settings, 'restSec'>, o: Partial<Exercise> = {}): Exercise {
  const fields = o.fields ?? ['w', 'r'];
  return {
    id, name: name.trim().replace(/\s+/g, ' '), fields, sides: false, cues: '', restSec: s.restSec, setSec: 0,
    autoRest: fields.includes('t'), readySec: 10, alternatives: [], ...o,
  };
}

const values = (s: Values): Values => {
  const { w, r, t, d, right } = s;
  return { ...(w !== undefined && { w }), ...(r !== undefined && { r }), ...(t !== undefined && { t }), ...(d !== undefined && { d }), ...(right && { right: { ...right } }) };
};

/** The last finished workout's sets for this exercise (warm-ups and working sets are kept apart). */
export function lastTime(workouts: Workout[], exerciseId: string, warmup?: boolean, before = Infinity): LastTime | undefined {
  let best: { w: Workout; e: Entry } | undefined;
  for (const w of workouts) {
    if (w.status !== 'done' || w.startedAt >= before) continue;
    for (const e of w.entries) {
      if (e.exerciseId !== exerciseId || !!e.warmup !== !!warmup || !e.sets.length) continue;
      if (!best || w.startedAt > best.w.startedAt) best = { w, e };
    }
  }
  if (!best) return undefined;
  return { date: best.w.startedAt, sets: best.e.sets.map(values), ...(best.e.next && { next: { ...best.e.next } }) };
}

/** Last time in this role (warm-up or not); failing that, in the other one, when `other` allows it. */
export const lastTimeFor = (workouts: Workout[], exerciseId: string, warmup: boolean | undefined, other: boolean): LastTime | undefined =>
  lastTime(workouts, exerciseId, warmup) ?? (other ? lastTime(workouts, exerciseId, !warmup) : undefined);

/** Warm-ups first and supersets together, in every template and the workout under way. */
export function tidy(d: Data): Data {
  return {
    ...d,
    templates: d.templates.map((t) => ({ ...t, items: tidyOrder(structuredClone(t.items)) })),
    workouts: d.workouts.map((w) => (w.status === 'active' ? { ...w, entries: tidyOrder(structuredClone(w.entries)) } : w)),
  };
}

/** My usual seconds for one set: the median of recent measured sets. Sets the clock logged by itself don't count. */
export function pace(workouts: Workout[], exerciseId: string): number | undefined {
  const took: { at: number; sec: number }[] = [];
  for (const w of workouts) {
    if (w.status !== 'done') continue;
    for (const e of w.entries) {
      if (e.exerciseId !== exerciseId || e.warmup) continue;
      for (const s of e.sets) if (!s.assumed && s.tookSec && s.tookSec >= 5 && s.tookSec <= 600) took.push({ at: s.at, sec: s.tookSec });
    }
  }
  if (took.length < 3) return undefined;
  const recent = took.sort((a, b) => b.at - a.at).slice(0, 12).map((t) => t.sec).sort((a, b) => a - b);
  const mid = recent.length >> 1;
  return recent.length % 2 ? recent[mid]! : (recent[mid - 1]! + recent[mid]!) / 2;
}

/** A better set time to suggest, from my pace, or nothing. Only for exercises with a set timer. */
export function paceSuggestion(x: Exercise, usual: number | undefined): number | undefined {
  if (!usual || !x.setSec || x.fields.includes('t')) return undefined;
  const s = Math.max(10, Math.round(usual / 5) * 5);
  return Math.abs(s - x.setSec) >= 5 ? s : undefined;
}

export interface StartOptions {
  now: number;
  id: string;
  newId: () => string;
  fromRotation?: boolean;
  /** Template items left out today. */
  cut?: string[];
}

/** A new workout from a template, its first exercise ready. */
export function startWorkout(data: Pick<Data, 'exercises' | 'workouts'>, t: Template, o: StartOptions): Workout {
  const items = t.items.filter((i) => !o.cut?.includes(i.id) && data.exercises.some((x) => x.id === i.exerciseId));
  const name = (id: string) => data.exercises.find((x) => x.id === id)!.name;
  const entries: Entry[] = items.map((i) => ({
    id: o.newId(), exerciseId: i.exerciseId, name: name(i.exerciseId), planned: i.sets, sets: [], itemId: i.id,
    ...(i.warmup && { warmup: true }), ...(i.group && { group: i.group }),
  }));
  // A superset cut down to one exercise is no superset.
  for (const e of entries) if (e.group && entries.filter((x) => x.group === e.group).length < 2) delete e.group;
  const last: Record<string, LastTime> = {};
  for (const e of entries) {
    // An exercise that moved in or out of the warm-up still shows its last time, but a warm-up squat never shows the heavy sets.
    const both = entries.some((x) => x.exerciseId === e.exerciseId && !!x.warmup !== !!e.warmup);
    const l = lastTimeFor(data.workouts, e.exerciseId, e.warmup, !both);
    if (l) last[lastKey(e.exerciseId, e.warmup)] = l;
  }
  const groupRest: Record<string, number> = {};
  for (const e of entries) if (e.group) groupRest[e.group] = t.groupRest?.[e.group] ?? 0;
  const w: Workout = {
    id: o.id, templateId: t.id, title: t.name, startedAt: o.now, status: 'active', entries, groupRest, last,
    run: { phase: entries.length ? 'set' : 'end', since: o.now, draft: {}, setStart: o.now },
    ...(o.fromRotation && { fromRotation: true }),
    ...(o.cut?.length && { cut: [...o.cut] }),
  };
  if (entries[0]) {
    w.run.cur = entries[0].id;
    w.run.draft = prefill(w, exerciseCtx(data), entries[0]);
  }
  return w;
}

/** The template the rotation offers today. */
export function todaysTemplate(data: Pick<Data, 'templates' | 'settings'>): Template | undefined {
  const live = data.settings.rotation.map((id) => data.templates.find((t) => t.id === id && !t.archived)).filter(Boolean) as Template[];
  if (!live.length) return data.templates.find((t) => !t.archived);
  const ids = data.settings.rotation;
  for (let k = 0; k < ids.length; k++) {
    const t = data.templates.find((x) => x.id === ids[(data.settings.rotationNext + k) % ids.length] && !x.archived);
    if (t) return t;
  }
  return live[0];
}

/** Finishing: the workout is done, the rotation moves on past it, and the backup count goes up. */
export function finishWorkout(w: Workout, s: Settings, now: number): Settings {
  w.status = 'done';
  w.endedAt = now;
  w.run = { phase: 'end', since: now, draft: {} };
  const out = { ...s, sinceBackup: s.sinceBackup + 1 };
  if (w.fromRotation && w.templateId) {
    const i = s.rotation.indexOf(w.templateId);
    if (i >= 0) out.rotationNext = (i + 1) % s.rotation.length;
  }
  return out;
}

/**
 * Deleting a finished workout: the settings that follow. When it was the last one to move the rotation on,
 * the rotation steps back to it. A workout that no backup holds no longer counts towards the reminder.
 */
export function settingsAfterDelete(data: Pick<Data, 'workouts' | 'settings'>, id: string): Settings {
  const s = data.settings;
  const w = data.workouts.find((x) => x.id === id);
  if (!w || w.status !== 'done') return s;
  const out = { ...s };
  const moved = (x: Workout) => x.status === 'done' && (x.fromRotation || x.fromV1) && !!x.templateId && s.rotation.includes(x.templateId);
  const back = (s.rotationNext - 1 + s.rotation.length) % (s.rotation.length || 1);
  if (moved(w) && s.rotation[back] === w.templateId && !data.workouts.some((x) => x.id !== id && moved(x) && x.startedAt > w.startedAt)) out.rotationNext = back;
  if (!w.fromV1 && (w.endedAt ?? 0) > (s.lastBackupAt ?? 0)) out.sinceBackup = Math.max(0, s.sinceBackup - 1);
  return out;
}

/** Whole minutes, at least 1. */
export const minutes = (sec: number) => Math.max(1, Math.round(sec / 60));

/** Seconds a template item takes, from last time's numbers and my pace. */
export function itemSeconds(data: Pick<Data, 'exercises' | 'workouts'>, i: TemplateItem): number {
  const ctx = exerciseCtx(data);
  const x = ctx.ex(i.exerciseId);
  const l = lastTimeFor(data.workouts, i.exerciseId, i.warmup, true);
  const draft: Values = { ...(l?.sets[0] ?? {}) };
  if (x.fields.includes('t') && draft.t === undefined) draft.t = 30;
  return exerciseSeconds(ctx, x, i.sets, draft);
}

/** What to leave out to fit a time limit: exercises from the end, a superset as a whole, never warm-ups. */
export function cutToFit(data: Pick<Data, 'exercises' | 'workouts'>, t: Template, limitMin: number): { total: number; cut: string[] } {
  const secs = new Map(t.items.map((i) => [i.id, itemSeconds(data, i)]));
  let total = [...secs.values()].reduce((a, b) => a + b, 0);
  const cut: string[] = [];
  const blocks: TemplateItem[][] = [];
  for (const i of t.items) {
    const prev = blocks.at(-1);
    if (i.group && prev?.[0]?.group === i.group) prev.push(i);
    else blocks.push([i]);
  }
  for (const b of blocks.reverse()) {
    if (total <= limitMin * 60) break;
    if (b.some((i) => i.warmup)) continue;
    for (const i of b) {
      cut.push(i.id);
      total -= secs.get(i.id)!;
    }
  }
  return { total, cut };
}

// ---------- saving changes back to the template ----------

/** The template as this workout left it: its order, sets, supersets and exercises. Exercises skipped today stay. */
export function templateFrom(t: Template, w: Workout, newId: () => string): Template {
  const items: TemplateItem[] = w.entries.map((e) => ({
    id: e.itemId && t.items.some((i) => i.id === e.itemId) ? e.itemId : newId(),
    exerciseId: e.exerciseId,
    sets: e.skipped ? t.items.find((i) => i.id === e.itemId)?.sets ?? e.planned : Math.max(e.planned, e.sets.length),
    ...(e.warmup && { warmup: true }),
    ...(e.group && { group: e.group }),
  }));
  // Template items left out today (cut for time) go back in after the item they followed.
  t.items.forEach((i, k) => {
    if (items.some((x) => x.id === i.id) || !w.cut?.includes(i.id)) return;
    const before = t.items.slice(0, k).reverse().find((p) => items.some((x) => x.id === p.id));
    items.splice(before ? items.findIndex((x) => x.id === before.id) + 1 : 0, 0, { ...i });
  });
  const groupRest: Record<string, number> = {};
  for (const i of items) if (i.group) groupRest[i.group] = w.groupRest[i.group] ?? t.groupRest?.[i.group] ?? 0;
  return { ...t, items: tidyOrder(items), groupRest };
}

/** Plain-words list of what changed, empty if nothing did. Items cut for time before starting don't count. */
export function templateChanges(t: Template, w: Workout, exName: (id: string) => string): string[] {
  const out: string[] = [];
  const used = w.entries.filter((e) => e.itemId);
  const kept = t.items.filter((i) => w.entries.some((e) => e.itemId === i.id));
  for (const e of w.entries) if (!e.itemId || !t.items.some((i) => i.id === e.itemId)) out.push(`Added ${e.name}`);
  for (const e of used) {
    const i = t.items.find((x) => x.id === e.itemId);
    if (!i) continue;
    if (i.exerciseId !== e.exerciseId) out.push(`${exName(i.exerciseId)} swapped for ${e.name}`);
    const sets = Math.max(e.planned, e.sets.length);
    if (!!i.warmup !== !!e.warmup) out.push(`${e.name}: ${e.warmup ? 'now' : 'no longer'} part of the warm-up`);
    if (!e.skipped && sets !== i.sets) out.push(`${e.name}: ${i.sets} to ${sets} sets`);
  }
  const before = kept.map((i) => i.id).join(), after = used.map((e) => e.itemId).filter((id) => kept.some((i) => i.id === id)).join();
  for (const i of t.items) if (!w.entries.some((e) => e.itemId === i.id) && !w.cut?.includes(i.id)) out.push(`Removed ${exName(i.exerciseId)}`);
  if (before !== after) out.push('New order');
  const pairs = (list: { group?: string; id: string }[]) => {
    const m = new Map<string, string[]>();
    for (const x of list) if (x.group) m.set(x.group, [...(m.get(x.group) ?? []), x.id]);
    return [...m.values()].map((v) => v.sort().join('+')).sort().join(' ');
  };
  if (pairs(kept.map((i) => ({ id: i.id, group: i.group }))) !== pairs(used.map((e) => ({ id: e.itemId!, group: e.group })))) out.push('Supersets changed');
  for (const g of new Set(used.map((e) => e.group).filter(Boolean) as string[])) {
    if ((w.groupRest[g] ?? 0) !== (t.groupRest?.[g] ?? 0) && t.items.some((i) => i.group === g)) out.push('Rest within a superset changed');
  }
  return [...new Set(out)];
}

/** Every exercise done or skipped. */
export const allDone = (w: Workout) => w.entries.every(isFull);
