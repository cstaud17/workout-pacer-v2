// Copied from Workout Pacer V1 (read-only there), to read its backup files.
// The backup file format. Parsing checks every row before anything is replaced.
// Fields this version doesn't know are kept, so nothing is lost on a round trip.
import type { Exercise, Session, SetLog, Settings, Split, Template } from './types';

export const BACKUP_FORMAT = 1;

export interface BackupData {
  exercises: Exercise[];
  splits: Split[];
  templates: Template[];
  sessions: Session[];
  setLogs: SetLog[];
  settings: Settings[];
}

export interface Backup {
  app: 'workout-pacer';
  format: number;
  exportedAt: number;
  data: BackupData;
}

export type BackupResult = { ok: true; backup: Backup } | { ok: false; error: string };

type Check = (value: unknown) => boolean;
type Row = Record<string, unknown>;

const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);
const text: Check = (value) => typeof value === 'string';
const id: Check = (value) => typeof value === 'string' && value !== '';
const flag: Check = (value) => typeof value === 'boolean';
const amount: Check = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const whole: Check = (value) => amount(value) && Number.isInteger(value);
const positive: Check = (value) => amount(value) && value !== 0;
const oneOf = (...options: string[]): Check => (value) => typeof value === 'string' && options.includes(value);
const optional = (check: Check): Check => (value) => value === undefined || check(value);
const listOf = (check: Check): Check => (value) => Array.isArray(value) && value.every(check);
const shape = (fields: Record<string, Check>): Check => (value) =>
  isRow(value) && Object.entries(fields).every(([key, check]) => check(value[key]));

const units = oneOf('lb', 'kg');

const item = shape({
  id, exerciseId: id, sets: positive, repMin: optional(amount), repMax: optional(amount),
  workSec: optional(amount), distance: optional(amount), perSide: optional(flag), restSec: amount,
  priority: oneOf('core', 'optional'), supersetGroup: optional(text), autoStart: optional(flag), warmup: optional(flag),
});

const values = shape({
  weight: optional(amount), reps: optional(amount), durationSec: optional(amount), distance: optional(amount),
  note: optional(text), nextTime: optional(oneOf('up', 'same', 'down')),
});

const trackingType = oneOf('weight_reps', 'reps', 'time', 'distance_time');

const runnerState = shape({
  version: (value) => value === 1,
  timersEnabled: flag,
  autoStart: optional(flag),
  tracking: (value) => isRow(value) && Object.values(value).every(trackingType),
  steps: listOf(shape({ key: id, itemId: id, setIndex: whole, restSec: amount })),
  current: optional(id),
  phase: shape({
    kind: oneOf('ready', 'work', 'rest', 'finish'), since: amount, endsAt: optional(amount),
    pausedAt: optional(amount), restEndedAt: optional(amount),
    side: optional((value) => value === 1 || value === 2),
  }),
  done: listOf(id),
  skipped: listOf(id),
  pending: listOf(shape({ key: id, doneAt: amount, values })),
});

const TABLES: Record<keyof BackupData, Check> = {
  exercises: shape({
    id, name: text, muscleGroups: listOf(text), equipment: optional(text),
    trackingType, cues: text,
    referenceUrl: optional(text), alternativeIds: listOf(id), defaultRestSec: amount,
    defaultWorkSec: optional(amount), warmup: optional(flag), archived: flag,
  }),
  splits: shape({ id, name: text, templateIds: listOf(id), nextIndex: whole, active: flag, archived: flag }),
  templates: shape({ id, name: text, items: listOf(item), archived: flag }),
  sessions: shape({
    id, templateId: optional(id), startedAt: amount, endedAt: optional(amount), timeBudgetMin: optional(amount),
    plannedItems: listOf(item), status: oneOf('active', 'completed', 'abandoned'),
    runnerState: optional(runnerState), notes: optional(text),
    title: optional(text), splitId: optional(id), slotIndex: optional(whole), exportedAt: optional(amount),
  }),
  setLogs: shape({
    id, sessionId: id, exerciseId: id, itemId: optional(id), setIndex: whole,
    type: oneOf('warmup', 'working', 'drop'), weight: optional(amount), weightUnit: optional(units),
    reps: optional(amount), durationSec: optional(amount), distance: optional(amount), rir: optional(amount),
    note: optional(text), nextTime: optional(oneOf('up', 'same', 'down')), completedAt: amount,
  }),
  settings: shape({
    id: oneOf('settings'), units, weightStep: positive, timersEnabled: flag, autoStart: optional(flag), sound: flag, vibrate: flag,
    defaultRestSec: amount, defaultWorkSec: optional(amount), soundMode: optional(oneOf('mix', 'loud')), lastBackupAt: optional(amount),
    vaultName: optional(text), vaultFolder: optional(text),
  }),
};

export const TABLE_NAMES = Object.keys(TABLES) as (keyof BackupData)[];

export function makeBackup(data: BackupData, exportedAt: number): Backup {
  return { app: 'workout-pacer', format: BACKUP_FORMAT, exportedAt, data };
}

export function backupFileName(exportedAt: number): string {
  const date = new Date(exportedAt);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `workout-pacer-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
}

export function parseBackup(source: string): BackupResult {
  const fail = (error: string): BackupResult => ({ ok: false, error });
  let file: unknown;
  try {
    file = JSON.parse(source.replace(/^﻿/, ''));
  } catch {
    return fail('This file is not a readable backup.');
  }
  if (!isRow(file) || file.app !== 'workout-pacer') return fail('This is not a Workout Pacer backup.');
  if (file.format !== BACKUP_FORMAT) {
    return fail('This backup was made by a different version of the app. Update the app and try again.');
  }
  if (!amount(file.exportedAt) || !isRow(file.data)) return fail('This backup is incomplete.');

  const data = file.data;
  for (const table of TABLE_NAMES) {
    const rows = data[table];
    if (!Array.isArray(rows)) return fail(`This backup is incomplete: "${table}" is missing.`);
    const bad = rows.findIndex((row) => !TABLES[table](row));
    if (bad >= 0) return fail(`This backup is damaged: entry ${bad + 1} in "${table}" is not valid.`);
    if (new Set(rows.map((row) => (row as Row).id)).size < rows.length) {
      return fail(`This backup is damaged: "${table}" has a repeated entry.`);
    }
  }
  const backup = file as unknown as Backup;
  if (backup.data.sessions.filter((session) => session.status === 'active').length > 1) {
    return fail('This backup is damaged: it has more than one open workout.');
  }
  return { ok: true, backup };
}

/** e.g. "21 exercises · 3 workouts · 1 split · 0 sessions · 0 sets" */
export function describeData(data: BackupData): string {
  const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
  return [
    count(data.exercises.length, 'exercise'),
    count(data.templates.length, 'workout'),
    count(data.splits.length, 'split'),
    count(data.sessions.length, 'session'),
    count(data.setLogs.length, 'set'),
  ].join(' · ');
}
