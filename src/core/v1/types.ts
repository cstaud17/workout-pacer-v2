// Copied from Workout Pacer V1 (read-only there), to read its backup files.
// Data types for the whole app (SPEC.md section 5, with the changes approved
// in Phase 0). Pure TypeScript: nothing in src/core may import React or Dexie.
// All timestamps are epoch milliseconds.

export type TrackingType = 'weight_reps' | 'reps' | 'time' | 'distance_time';
export type Units = 'lb' | 'kg';
export type Priority = 'core' | 'optional';
export type SetType = 'warmup' | 'working' | 'drop';
export type SessionStatus = 'active' | 'completed' | 'abandoned';

export interface Exercise {
  id: string;
  name: string;
  muscleGroups: string[];
  equipment?: string;
  trackingType: TrackingType;
  /** Markdown, permanent notes. */
  cues: string;
  referenceUrl?: string;
  alternativeIds: string[];
  defaultRestSec: number;
  /** Countdown for one set. 0 means none; absent means the app's default. */
  defaultWorkSec?: number;
  /** Added to workouts as a warm-up. */
  warmup?: boolean;
  archived: boolean;
}

/** Owns its templates and their order; templates don't point back. */
export interface Split {
  id: string;
  name: string;
  templateIds: string[];
  nextIndex: number;
  active: boolean;
  archived: boolean;
}

export interface TemplateItem {
  /** Identifies this slot, since an exercise can appear twice in a template. */
  id: string;
  exerciseId: string;
  sets: number;
  repMin?: number;
  repMax?: number;
  /** Optional work timer (timed sets). */
  workSec?: number;
  /** Target distance, always meters. */
  distance?: number;
  /** Targets are for each side, so a set takes twice as long. */
  perSide?: boolean;
  restSec: number;
  priority: Priority;
  /** Items sharing a group alternate. */
  supersetGroup?: string;
  /** The set timer starts by itself when rest ends; absent means the workout's default. */
  autoStart?: boolean;
  /** Listed first; its sets are logged as warm-ups. */
  warmup?: boolean;
}

export interface Template {
  id: string;
  name: string;
  items: TemplateItem[];
  archived: boolean;
}

/** What was achieved in a set. Weight is in the unit of the settings at the time. */
export interface LogValues {
  weight?: number;
  reps?: number;
  durationSec?: number;
  /** Always meters. */
  distance?: number;
  note?: string;
  /** A reminder for next time, usually on an exercise's last set. */
  nextTime?: NextTime;
}

export type NextTime = 'up' | 'same' | 'down';

export interface RunnerStep {
  /** `itemId:setIndex` */
  key: string;
  itemId: string;
  setIndex: number;
  /** Rest after this set. */
  restSec: number;
}

/**
 * `since` is when the phase began; `endsAt` is set only while a timer runs.
 * While `pausedAt` is set the clock stands still there; resuming shifts the other times.
 */
export type RunnerPhase =
  /** Waiting for Start, so there is time to read the notes. */
  | { kind: 'ready'; since: number; restEndedAt?: number }
  | { kind: 'work'; since: number; endsAt?: number; pausedAt?: number; side: 1 | 2 }
  | { kind: 'rest'; since: number; endsAt?: number; pausedAt?: number }
  | { kind: 'finish'; since: number };

/** A set that is done but not saved yet. */
export interface PendingLog {
  key: string;
  doneAt: number;
  values: LogValues;
}

export interface RunnerState {
  version: 1;
  timersEnabled: boolean;
  /** Default for items without their own autoStart. */
  autoStart?: boolean;
  /** By exercise id, so editing the library mid-workout changes nothing. */
  tracking: Record<string, TrackingType>;
  steps: RunnerStep[];
  /** The set being done or, while resting, the next one. Absent when finished. */
  current?: string;
  phase: RunnerPhase;
  /** Step keys, in the order they were done. */
  done: string[];
  /** Item ids. */
  skipped: string[];
  pending: PendingLog[];
}

export interface Session {
  id: string;
  templateId?: string;
  /** Name snapshot, so renaming a template doesn't rewrite history. */
  title?: string;
  /** The place in the rotation this came from; finishing advances it. */
  splitId?: string;
  slotIndex?: number;
  startedAt: number;
  endedAt?: number;
  timeBudgetMin?: number;
  /** Snapshot, so later template edits don't rewrite history. */
  plannedItems: TemplateItem[];
  status: SessionStatus;
  /** For crash-safe resume. */
  runnerState?: RunnerState;
  notes?: string;
  /** When it was last sent to Obsidian (or imported from there). */
  exportedAt?: number;
}

export interface SetLog {
  id: string;
  sessionId: string;
  /** What was actually performed; differs from the planned item after a swap. */
  exerciseId: string;
  /** The planned TemplateItem.id this set fulfils; absent if unplanned. */
  itemId?: string;
  setIndex: number;
  type: SetType;
  weight?: number;
  /** Unit of `weight` when it was logged. Set whenever `weight` is. */
  weightUnit?: Units;
  reps?: number;
  durationSec?: number;
  /** Always meters. */
  distance?: number;
  rir?: number;
  note?: string;
  nextTime?: NextTime;
  completedAt: number;
}

/** Stored as a single row. */
export interface Settings {
  id: 'settings';
  units: Units;
  weightStep: number;
  timersEnabled: boolean;
  /** Set timers start by themselves when rest ends. */
  autoStart?: boolean;
  sound: boolean;
  /** 'mix' plays over music but the silent switch mutes it; 'loud' is the reverse. */
  soundMode?: 'mix' | 'loud';
  vibrate: boolean;
  defaultRestSec: number;
  /** Countdown for one set; 0 means none. */
  defaultWorkSec: number;
  lastBackupAt?: number;
  /** Obsidian vault that workout notes go to; absent means "Main". */
  vaultName?: string;
  /** Folder in that vault; absent means "Health/Fitness/Workout Log". */
  vaultFolder?: string;
}
