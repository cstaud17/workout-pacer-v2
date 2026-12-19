// IndexedDB, under this app's own name so V1's data is never touched.
import { DEFAULT_SETTINGS, type Data, type Exercise, type Settings, type Template, type Workout } from './core/types';

const NAME = 'workout-pacer-v2';
const STORES = ['exercises', 'templates', 'workouts', 'kv'] as const;
type Store = (typeof STORES)[number];

let opening: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, s === 'kv' ? undefined : { keyPath: 'id' });
    };
    req.onsuccess = () => {
      req.result.onversionchange = () => req.result.close();
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('The database is busy in another tab. Close it and try again.'));
  });
  opening.catch(() => (opening = undefined));
  return opening;
}

const done = (t: IDBTransaction) => new Promise<void>((resolve, reject) => {
  t.oncomplete = () => resolve();
  t.onerror = () => reject(t.error);
  t.onabort = () => reject(t.error ?? new Error('Saving was cancelled.'));
});

const all = <T>(db: IDBDatabase, s: Store) => new Promise<T[]>((resolve, reject) => {
  const r = db.transaction(s).objectStore(s).getAll();
  r.onsuccess = () => resolve(r.result as T[]);
  r.onerror = () => reject(r.error);
});

export async function loadAll(): Promise<Data> {
  const db = await open();
  const [exercises, templates, workouts] = await Promise.all([all<Exercise>(db, 'exercises'), all<Template>(db, 'templates'), all<Workout>(db, 'workouts')]);
  const settings = await new Promise<Settings | undefined>((resolve, reject) => {
    const r = db.transaction('kv').objectStore('kv').get('settings');
    r.onsuccess = () => resolve(r.result as Settings | undefined);
    r.onerror = () => reject(r.error);
  });
  return { exercises, templates, workouts, settings: { ...DEFAULT_SETTINGS, ...settings } };
}

export interface Change {
  exercises?: Exercise[];
  templates?: Template[];
  workouts?: Workout[];
  settings?: Settings;
  deleteExercises?: string[];
  deleteTemplates?: string[];
  deleteWorkouts?: string[];
}

/** Writes a change in one transaction: all of it or none. */
export async function save(c: Change): Promise<void> {
  const db = await open();
  const t = db.transaction(STORES, 'readwrite');
  for (const x of c.exercises ?? []) t.objectStore('exercises').put(x);
  for (const x of c.templates ?? []) t.objectStore('templates').put(x);
  for (const x of c.workouts ?? []) t.objectStore('workouts').put(x);
  for (const id of c.deleteExercises ?? []) t.objectStore('exercises').delete(id);
  for (const id of c.deleteTemplates ?? []) t.objectStore('templates').delete(id);
  for (const id of c.deleteWorkouts ?? []) t.objectStore('workouts').delete(id);
  if (c.settings) t.objectStore('kv').put(c.settings, 'settings');
  await done(t);
}

/** Replaces everything (restoring a backup). */
export async function replaceAll(d: Data): Promise<void> {
  const db = await open();
  const t = db.transaction(STORES, 'readwrite');
  for (const s of STORES) t.objectStore(s).clear();
  for (const x of d.exercises) t.objectStore('exercises').put(x);
  for (const x of d.templates) t.objectStore('templates').put(x);
  for (const x of d.workouts) t.objectStore('workouts').put(x);
  t.objectStore('kv').put(d.settings, 'settings');
  await done(t);
}

/** Asks the browser not to clear this app's data when space runs low. */
export async function persist(): Promise<boolean | undefined> {
  try {
    if (await navigator.storage?.persisted?.()) return true;
    return await navigator.storage?.persist?.();
  } catch {
    return undefined;
  }
}
