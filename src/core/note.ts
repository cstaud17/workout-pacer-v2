// A finished workout as an Obsidian note. The format itself is in noteFormat.ts, shared with the Personal Terminal.
import { buildNote, cleanCell, formatCell, noteFileName, sessionLabel, type NoteExercise } from './noteFormat';
import type { Entry, SetLog, Workout } from './types';

export interface NoteFile {
  /** Without `.md`. */
  fileName: string;
  text: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
/** Local calendar date. */
export function ymd(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** One set as a cell: `50 x 40yd`, `40 x L10 / R8`. A weight of 0 is left out. */
export function setCell(s: SetLog): string {
  const r = s.right;
  return formatCell({
    ...(s.w ? { weight: s.w } : {}),
    reps: s.r, sec: s.t, dist: s.d, distUnit: 'yd',
    ...(r && { right: { reps: r.r, sec: r.t, dist: r.d } }),
  });
}

/** The Notes cell: `next: up; slower on the way down`. */
export function notesCell(e: Entry): string {
  return [e.next?.dir ? `next: ${e.next.dir}` : '', cleanCell(e.next?.note ?? '')].filter(Boolean).join('; ');
}

export function workoutToNote(w: Workout, sidesOf: (exerciseId: string) => boolean): NoteFile {
  const rows: NoteExercise[] = w.entries.filter((e) => e.sets.length).map((e) => ({
    name: e.name,
    warmup: e.warmup,
    target: `${e.planned} ${e.planned === 1 ? 'set' : 'sets'}${sidesOf(e.exerciseId) ? ' per side' : ''}`,
    sets: e.sets.map(setCell),
    notes: notesCell(e),
  }));
  const date = ymd(w.startedAt);
  const label = sessionLabel(w.title || 'Workout');
  const text = buildNote({
    date, session: label,
    duration: w.endedAt ? Math.max(1, Math.round((w.endedAt - w.startedAt) / 60_000)) : undefined,
    energy: w.energy, pain: w.pain, pacerId: w.id, exercises: rows,
    notes: (w.notes ?? '').split('\n'),
  });
  return { fileName: noteFileName(date, label), text };
}

/** Opens Obsidian and makes the note there. Must run from a tap. */
export function obsidianUrl(vault: string, folder: string, note: NoteFile): string {
  const file = [folder.trim().replace(/^\/+|\/+$/g, ''), note.fileName].filter(Boolean).join('/');
  const q = encodeURIComponent;
  return `obsidian://new?vault=${q(vault.trim() || 'Main')}&file=${q(file)}&content=${q(note.text)}`;
}
