// The app's state: everything in memory, saved to IndexedDB after every change.
import { useEffect, useState } from 'preact/hooks';
import { exerciseCtx, finishWorkout, lastTimeFor, settingsAfterDelete, startWorkout, templateFrom, tidy } from './core/plan';
import { DEFAULT_SETTINGS, type Data, type Exercise, type Settings, type Template, type Workout } from './core/types';
import { advance, exerciseChanged, type Ctx } from './core/workout';
import { loadAll, replaceAll, save, type Change } from './db';

export type Screen =
  | { name: 'home' }
  | { name: 'workout' }
  | { name: 'finish' }
  | { name: 'templates' }
  | { name: 'template'; id: string }
  | { name: 'exercises' }
  | { name: 'exercise'; id: string }
  | { name: 'settings' };

export interface State {
  ready: boolean;
  data: Data;
  screen: Screen;
  /** Shown until dismissed, for saving that failed. */
  problem?: string;
}

let state: State = {
  ready: false,
  data: { exercises: [], templates: [], workouts: [], settings: { ...DEFAULT_SETTINGS } },
  screen: { name: 'home' },
};
const listeners = new Set<() => void>();
const eventListeners = new Set<(events: string[]) => void>();

export const getState = () => state;
function emit() {
  for (const l of listeners) l();
}
export function setState(patch: Partial<State>) {
  state = { ...state, ...patch };
  emit();
}

/** Re-renders when the state changes. */
export function useStore(): State {
  const [, bump] = useState(0);
  useEffect(() => {
    const l = () => bump((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return state;
}

/** Clock events (rest over, go, a set logged by itself), for sounds and flashes. */
export function onEvents(l: (events: string[]) => void) {
  eventListeners.add(l);
  return () => void eventListeners.delete(l);
}

let chain: Promise<void> = Promise.resolve();
function persist(c: Change) {
  chain = chain.then(() => save(c)).catch((e: unknown) => {
    setState({ problem: `Couldn't save on this phone: ${e instanceof Error ? e.message : String(e)}. Make a backup from Settings.` });
  });
  return chain;
}

export const id = () => crypto.randomUUID();
export const ctx = (): Ctx => exerciseCtx(state.data);
export const active = (): Workout | undefined => state.data.workouts.find((w) => w.status === 'active');
export const go = (screen: Screen) => setState({ screen });

export async function load() {
  const data = tidy(await loadAll());
  const w = data.workouts.find((x) => x.status === 'active');
  state = { ...state, data, ready: true, screen: w ? { name: 'workout' } : { name: 'home' } };
  emit();
  if (w) tick();
}

// ---------- changing data ----------

function putWorkout(w: Workout, extra: Partial<Data> = {}, change: Change = {}) {
  const workouts = state.data.workouts.some((x) => x.id === w.id) ? state.data.workouts.map((x) => (x.id === w.id ? w : x)) : [...state.data.workouts, w];
  state = { ...state, data: { ...state.data, ...extra, workouts } };
  emit();
  return persist({ ...change, workouts: [w] });
}

/** While a number is being typed, sets the clock would log wait. */
export const typing = { on: false };

/** Changes the active workout: on a copy, then caught up with the clock, then saved. */
export function act(fn: (w: Workout, c: Ctx, now: number) => void) {
  const w0 = active();
  if (!w0) return;
  const w = structuredClone(w0);
  const now = Date.now();
  const c = ctx();
  fn(w, c, now);
  const events = advance(w, c, now, { holdLogs: typing.on });
  putWorkout(w);
  if (events.length) for (const l of eventListeners) l(events);
}

/** Catches the workout up with the clock; does nothing until something is due. */
export function tick() {
  const w = active();
  const r = w?.run;
  if (!w || !r || !['rest', 'ready', 'work'].includes(r.phase) || r.endsAt === undefined || r.endsAt > Date.now()) return;
  if (r.phase === 'work' && (typing.on || !ctx().ex(w.entries.find((e) => e.id === r.cur)?.exerciseId ?? '').autoRest)) return;
  act(() => {});
}

export function setSettings(patch: Partial<Settings>) {
  const settings = { ...state.data.settings, ...patch };
  state = { ...state, data: { ...state.data, settings } };
  emit();
  return persist({ settings });
}

export function putExercise(x: Exercise) {
  const exercises = state.data.exercises.some((e) => e.id === x.id) ? state.data.exercises.map((e) => (e.id === x.id ? x : e)) : [...state.data.exercises, x];
  state = { ...state, data: { ...state.data, exercises } };
  emit();
  persist({ exercises: [x] });
  // The workout under way follows the exercise's new settings.
  if (active()) act((w, c) => exerciseChanged(w, c));
}

export function putTemplate(t: Template) {
  const templates = state.data.templates.some((e) => e.id === t.id) ? state.data.templates.map((e) => (e.id === t.id ? t : e)) : [...state.data.templates, t];
  state = { ...state, data: { ...state.data, templates } };
  emit();
  return persist({ templates: [t] });
}

export function deleteTemplate(tid: string) {
  const templates = state.data.templates.filter((t) => t.id !== tid);
  const rotation = state.data.settings.rotation.filter((x) => x !== tid);
  const settings = { ...state.data.settings, rotation, rotationNext: Math.min(state.data.settings.rotationNext, Math.max(0, rotation.length - 1)) };
  state = { ...state, data: { ...state.data, templates, settings } };
  emit();
  return persist({ deleteTemplates: [tid], settings });
}

export function updateWorkout(w: Workout) {
  // A late edit must not bring back a workout that was discarded or deleted.
  if (state.data.workouts.some((x) => x.id === w.id)) void putWorkout(w);
}

/** Removes a workout for good: one under way (Discard), or a finished one (the rotation steps back if it was the latest). */
export function deleteWorkout(wid: string) {
  const settings = settingsAfterDelete(state.data, wid);
  state = { ...state, data: { ...state.data, settings, workouts: state.data.workouts.filter((w) => w.id !== wid) } };
  emit();
  return persist({ deleteWorkouts: [wid], settings });
}

/** Discard: as if the workout never started. */
export function discardActive() {
  const w = active();
  if (!w) return;
  state = { ...state, screen: { name: 'home' } };
  void deleteWorkout(w.id);
}

export function startFrom(t: Template, o: { fromRotation?: boolean; cut?: string[] } = {}) {
  if (active()) return go({ name: 'workout' });
  const w = startWorkout(state.data, t, { now: Date.now(), id: id(), newId: id, ...o });
  state = { ...state, screen: { name: 'workout' } };
  putWorkout(w);
}

/** Last time for an exercise being added mid-workout. */
export const lastFor = (exerciseId: string, warmup?: boolean) => lastTimeFor(state.data.workouts, exerciseId, warmup, true);

/** Finishing: optionally saves the template changes. */
export function finish(w: Workout, saveTemplate: boolean) {
  const done = structuredClone(w);
  const settings = finishWorkout(done, state.data.settings, Date.now());
  let extra: Partial<Data> = { settings };
  const change: Change = { settings };
  const t = state.data.templates.find((x) => x.id === done.templateId);
  if (saveTemplate && t) {
    const nt = templateFrom(t, done, id);
    extra = { ...extra, templates: state.data.templates.map((x) => (x.id === t.id ? nt : x)) };
    change.templates = [nt];
  }
  return putWorkout(done, extra, change);
}

export async function restore(backup: Data) {
  const d = tidy(backup);
  await replaceAll(d);
  state = { ...state, data: d, screen: d.workouts.some((w) => w.status === 'active') ? { name: 'workout' } : { name: 'home' } };
  emit();
}

export async function merge(brought: Data) {
  const d = tidy(brought);
  await chain;
  await save({ exercises: d.exercises, templates: d.templates, workouts: d.workouts, settings: d.settings });
  state = { ...state, data: d };
  emit();
}
