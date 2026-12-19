// The backup file: everything the app keeps, in one JSON file. Reading checks it before anything is replaced.
import { parseBackup as parseV1 } from './v1/backup';
import type { Backup as V1Backup } from './v1/backup';
import { DEFAULT_SETTINGS, type Data } from './types';

export const APP = 'workout-pacer-v2';
export const FORMAT = 1;

export interface Backup {
  app: typeof APP;
  format: number;
  exportedAt: number;
  data: Data;
}

export type ReadResult =
  | { kind: 'v2'; backup: Backup }
  | { kind: 'v1'; backup: V1Backup }
  | { kind: 'error'; error: string };

export const makeBackup = (data: Data, now: number): Backup => ({ app: APP, format: FORMAT, exportedAt: now, data });

const pad = (n: number) => String(n).padStart(2, '0');
export function backupName(now: number): string {
  const d = new Date(now);
  return `workout-pacer-v2-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown, check: (x: Record<string, unknown>) => boolean) => Array.isArray(v) && v.every((x) => isObj(x) && check(x));
const str = (v: unknown) => typeof v === 'string';
const numOk = (v: unknown) => typeof v === 'number' && Number.isFinite(v);

/** Reads a V2 backup, or recognizes a V1 one. */
export function readBackup(text: string): ReadResult {
  let file: unknown;
  try {
    file = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return { kind: 'error', error: 'This file is not a readable backup.' };
  }
  if (isObj(file) && file.app === 'workout-pacer') {
    const v1 = parseV1(text);
    return v1.ok ? { kind: 'v1', backup: v1.backup } : { kind: 'error', error: v1.error };
  }
  if (!isObj(file) || file.app !== APP) return { kind: 'error', error: 'This is not a Workout Pacer backup.' };
  if (file.format !== FORMAT) return { kind: 'error', error: 'This backup was made by a newer version of the app.' };
  const d = file.data;
  if (!isObj(d)) return { kind: 'error', error: 'This backup is incomplete.' };
  const ok =
    list(d.exercises, (x) => str(x.id) && str(x.name) && Array.isArray(x.fields) && (x.fields as unknown[]).length > 0 && numOk(x.restSec)) &&
    list(d.templates, (t) => str(t.id) && str(t.name) && list(t.items, (i) => str(i.id) && str(i.exerciseId) && numOk(i.sets))) &&
    list(d.workouts, (w) => str(w.id) && numOk(w.startedAt) && Array.isArray(w.entries) && isObj(w.run)) &&
    isObj(d.settings);
  if (!ok) return { kind: 'error', error: 'This backup is damaged. Nothing was changed.' };
  const data = d as unknown as Data;
  const backup: Backup = { app: APP, format: FORMAT, exportedAt: Number(file.exportedAt) || 0, data: { ...data, settings: { ...DEFAULT_SETTINGS, ...data.settings } } };
  return { kind: 'v2', backup };
}
