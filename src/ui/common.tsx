import type { ComponentChildren, Ref } from 'preact';
import { backupName, makeBackup } from '../core/backup';
import { obsidianUrl, workoutToNote } from '../core/note';
import type { Workout } from '../core/types';
import { getState, go, setSettings, updateWorkout, type Screen } from '../store';

/** The green block that starts the home and finish screens. It scrolls with the page, under the phone's own clock. */
export function Cover({ above, title, below, children, dock }: { above: string; title: string; below?: string; children: ComponentChildren; dock?: ComponentChildren }) {
  return (
    <>
      <div class="strip" />
      <div class="page">
        <div class="hero"><p>{above}</p><h1>{title}</h1>{below && <p>{below}</p>}</div>
        {children}
      </div>
      {dock && <div id="dock">{dock}</div>}
    </>
  );
}

/** A screen other than the workout: a quiet line with Back, a title, blocks that scroll, and an optional dock. */
export function Page({ title, back, right, dock, children, listRef }: { listRef?: Ref<HTMLDivElement>; title: string; back?: Screen; right?: ComponentChildren; dock?: ComponentChildren; children: ComponentChildren }) {
  return (
    <>
      <header>
        {back ? <button type="button" class="lk" onClick={() => go(back)}>‹ Back</button> : <span />}
        {right ?? <span />}
      </header>
      <div class="page" ref={listRef}>
        <h1>{title}</h1>
        {children}
      </div>
      {dock && <div id="dock">{dock}</div>}
    </>
  );
}

const sidesOf = (exerciseId: string) => getState().data.exercises.find((x) => x.id === exerciseId)?.sides ?? false;

export const noteFor = (w: Workout) => workoutToNote(w, sidesOf);

/** Opens Obsidian with the note, and marks the workout as sent. Must run from a tap. */
export function sendToObsidian(w: Workout) {
  const s = getState().data.settings;
  const url = obsidianUrl(s.vault, s.folder, noteFor(w));
  void updateWorkout({ ...w, exportedAt: Date.now() });
  openUrl(url);
}

/** Leaves for another app. The end-to-end checks catch the link here instead. */
export function openUrl(url: string) {
  const hook = (window as unknown as { __wpOpen?: (u: string) => void }).__wpOpen;
  if (hook) hook(url);
  else window.location.href = url;
}

export async function copyNote(w: Workout): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(noteFor(w).text);
    return true;
  } catch {
    return false;
  }
}

/** Shares the backup file (to Files, AirDrop, Mail), or downloads it where sharing files isn't offered. */
export async function backUp(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const now = Date.now();
  const text = JSON.stringify(makeBackup(getState().data, now));
  const name = backupName(now);
  const file = new File([text], name, { type: 'application/json' });
  const done = () => setSettings({ lastBackupAt: now, sinceBackup: 0 });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
      await done();
      return 'shared';
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  await done();
  return 'downloaded';
}
