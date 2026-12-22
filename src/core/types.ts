// Data for the whole app. Pure TypeScript: nothing in src/core imports Preact or the database.
// Times are epoch milliseconds unless a name ends in Sec. Weights are pounds, distances yards.

/** What an exercise tracks: weight, reps, time (seconds) and distance (yards). */
export type Field = 'w' | 'r' | 't' | 'd';
export const FIELDS: Field[] = ['w', 'r', 't', 'd'];

export interface Exercise {
  id: string;
  name: string;
  /** In w, r, t, d order; never empty. */
  fields: Field[];
  /** Each side separately (one-arm row), rather than both together. */
  sides: boolean;
  cues: string;
  restSec: number;
  /** Optional countdown for one set (one side when `sides`). 0 means none. Exercises that track time count down their time instead. */
  setSec: number;
  /** When set time runs out: false waits for me (the clock counts over time), true logs the set and starts rest. */
  autoRest: boolean;
  /** Get-ready countdown before the first timed set. 0 skips it. */
  readySec: number;
  /** Exercise ids to swap to when the machine is taken. */
  alternatives: string[];
  /** New template items with this exercise start as warm-ups. */
  warmup?: boolean;
  archived?: boolean;
}

/** The right side's value when it differed from the left. Weight is always the same on both sides. */
export interface Right { r?: number; t?: number; d?: number }

export interface Values {
  w?: number;
  r?: number;
  t?: number;
  d?: number;
  right?: Right;
}

export interface SetLog extends Values {
  /** When it was logged. */
  at: number;
  /** Logged by the clock, without me confirming. */
  assumed?: boolean;
  /** Seconds the set took, when it was measured; used to learn my pace. */
  tookSec?: number;
}

export type Direction = 'up' | 'down';

export interface NextTime {
  dir?: Direction;
  note?: string;
}

export interface TemplateItem {
  id: string;
  exerciseId: string;
  sets: number;
  warmup?: boolean;
  /** Items sharing a group are a superset. */
  group?: string;
}

export interface Template {
  id: string;
  name: string;
  items: TemplateItem[];
  /** Rest between the exercises of a superset, by group; absent or 0 means none. */
  groupRest?: Record<string, number>;
  archived?: boolean;
}

/** One exercise in a workout. */
export interface Entry {
  id: string;
  exerciseId: string;
  /** Name when it was done, so renaming an exercise doesn't rewrite history. */
  name: string;
  /** Sets planned. */
  planned: number;
  sets: SetLog[];
  warmup?: boolean;
  group?: string;
  skipped?: boolean;
  /** Said after the last set, shown next time. */
  next?: NextTime;
  /** The template item it came from. */
  itemId?: string;
}

/** What I did the last time, for one exercise. */
export interface LastTime {
  date: number;
  sets: Values[];
  next?: NextTime;
}

export type Phase =
  /** Waiting for Done (or Start, for a timed set). */
  | 'set'
  /** Get-ready countdown before the first timed set. */
  | 'ready'
  /** Set clock running; past `endsAt` it counts over time. */
  | 'work'
  | 'rest'
  /** Rest ended; `endsAt` is when, to show how long ago. */
  | 'over'
  /** Every set is done. */
  | 'end';

export interface Run {
  /** Entry being done, or next while resting. Absent at the end. */
  cur?: string;
  phase: Phase;
  /** When the phase began. */
  since: number;
  /** When its clock ends (rest, ready, work), or ended (over). */
  endsAt?: number;
  /** Seconds the clock runs in all, for drawing how much is left. */
  len?: number;
  /** The numbers ready for the current set. */
  draft: Values;
  /** When the current set began, to measure how long it took. */
  setStart?: number;
  /** The current exercise is folded to one line. */
  small?: boolean;
  /** The current set is shrunk to a row of the table; kept as the workout moves on. */
  smallSet?: boolean;
  /** The set the clock logged by itself, while "Still going" can take it back. */
  assumed?: { entry: string; index: number };
  /** After "Still going" on a set that tracks time: seconds already held (per side) before this clock started. */
  credit?: number;
  /** The exercise whose last set was just done, for the next-time arrows. */
  nextFor?: string;
}

export type WorkoutStatus = 'active' | 'done';

export interface Workout {
  id: string;
  templateId?: string;
  title: string;
  /** Template items left out before starting, to fit a time limit. */
  cut?: string[];
  /** This workout came from the rotation, so finishing it moves the rotation on. */
  fromRotation?: boolean;
  startedAt: number;
  endedAt?: number;
  status: WorkoutStatus;
  entries: Entry[];
  groupRest: Record<string, number>;
  /** Last time for each exercise, looked up when it was added. Keyed by `lastKey`. */
  last: Record<string, LastTime>;
  run: Run;
  notes?: string;
  energy?: number;
  pain?: string;
  /** When it was last sent to Obsidian. */
  exportedAt?: number;
  /** Imported from V1. */
  fromV1?: boolean;
}

export interface Settings {
  vault: string;
  folder: string;
  /** Rest for new exercises. */
  restSec: number;
  sound: boolean;
  lastBackupAt?: number;
  /** Finished workouts since the last backup. */
  sinceBackup: number;
  /** Template ids in rotation order, and the next one's place. */
  rotation: string[];
  rotationNext: number;
  /** The home screen lists the workout's exercises, rather than folding them away. */
  homeOpen?: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  vault: 'Main',
  folder: 'Health/Fitness/Workout Log',
  restSec: 90,
  sound: true,
  sinceBackup: 0,
  rotation: [],
  rotationNext: 0,
};

/** Everything the app keeps. */
export interface Data {
  exercises: Exercise[];
  templates: Template[];
  workouts: Workout[];
  settings: Settings;
}
