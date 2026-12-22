// After: a short summary, notes, energy and pain, then one tap to save to Obsidian.
import { useRef, useState } from 'preact/hooks';
import { allDone, templateChanges } from '../core/plan';
import type { Workout } from '../core/types';
import { setNext } from '../core/workout';
import { active, discardActive, finish, getState, go, updateWorkout, useStore } from '../store';
import { ask } from './ask';
import { backUp, copyNote, Cover, sendToObsidian } from './common';
import { plural, time } from './format';

let finishedId = '';

export function Finish() {
  const s = useStore();
  const live = active();
  const w = live ?? s.data.workouts.find((x) => x.id === finishedId);
  if (!w) {
    go({ name: 'home' });
    return null;
  }
  return live ? <Before w={live} /> : <After w={w} />;
}

function Before({ w }: { w: Workout }) {
  const s = useStore();
  const t = s.data.templates.find((x) => x.id === w.templateId);
  const name = (id: string) => s.data.exercises.find((x) => x.id === id)?.name ?? 'Missing exercise';
  const changes = t ? templateChanges(t, w, name) : [];
  const [saveT, setSaveT] = useState(false);
  const done = w.entries.filter((e) => e.sets.length);
  const sets = done.reduce((a, e) => a + e.sets.length, 0);
  // Warm-ups don't go up or down, unless one was given an arrow or a note during the workout.
  const arrows = done.filter((e) => !e.warmup || e.next);
  const mins = Math.max(1, Math.round((Date.now() - w.startedAt) / 60000));
  const edit = (patch: Partial<Workout>) => void updateWorkout({ ...w, ...patch });
  const shownAt = useRef(Date.now());
  // All in the tap: iOS may refuse to open Obsidian from anything that waited.
  const end = (obsidian: boolean) => {
    if (Date.now() - shownAt.current < 700) return; // a tap meant for the screen before
    finishedId = w.id;
    void finish(w, saveT);
    const fresh = getState().data.workouts.find((x) => x.id === w.id);
    if (obsidian && fresh) sendToObsidian(fresh);
  };

  return (
    <Cover
      above={`${w.title}${allDone(w) ? '' : ', finishing early'}`}
      title={plural(mins, 'minute')}
      below={sets ? `${plural(done.length, 'exercise')}, ${plural(sets, 'set')}` : 'No sets logged yet'}
      dock={
        <div class="two">
          <button type="button" class="done" onClick={() => end(true)}>Save<span>to Obsidian</span></button>
          <button type="button" class="alt" onClick={() => go({ name: 'workout' })}>Back</button>
        </div>
      }
    >
      <div class="field f1">
        <span>Energy</span>
        <span class="five">
          {[1, 2, 3, 4, 5].map((n) => (
            <button type="button" class="ar" key={n} aria-pressed={w.energy === n} onClick={() => edit({ energy: w.energy === n ? undefined : n })}>{n}</button>
          ))}
        </span>
      </div>
      {arrows.length > 0 && <h2>Next time, go up or down?</h2>}
      {arrows.map((e) => {
        const dir = e.next?.dir;
        const set = (d: 'up' | 'down') => {
          const c = structuredClone(w);
          setNext(c, e.id, { ...e.next, dir: dir === d ? undefined : d });
          void updateWorkout(c);
        };
        return (
          <div key={e.id} class="unit">
            <div class="r">
              <span>{e.name}{e.next?.note && <small>{e.next.note}</small>}</span>
              <span class="five" role="group" aria-label={`${e.name} next time`}>
                <button type="button" class="ar" aria-label="Go down next time" aria-pressed={dir === 'down'} onClick={() => set('down')}>↓</button>
                <button type="button" class="ar" aria-label="Go up next time" aria-pressed={dir === 'up'} onClick={() => set('up')}>↑</button>
              </span>
            </div>
          </div>
        );
      })}
      {changes.length > 0 && (
        <div class="card">
          <div class="pad">
            <p><b>Changed from {t!.name}</b></p>
            {changes.map((c) => <p key={c}>{c}</p>)}
            <div class="tg">
              <button type="button" aria-pressed={saveT} onClick={() => setSaveT(true)}>Save to template</button>
              <button type="button" aria-pressed={!saveT} onClick={() => setSaveT(false)}>Keep template</button>
            </div>
          </div>
        </div>
      )}
      <div class="unit">
        <div class="field">
          <span class="full">Notes</span>
          <textarea class="full" rows={3} value={w.notes ?? ''} placeholder="Anything worth remembering" onChange={(ev) => edit({ notes: ev.currentTarget.value })} />
        </div>
        <div class="field">
          <span class="full">Pain</span>
          <input class="full" type="text" value={w.pain ?? ''} placeholder="none" onChange={(ev) => edit({ pain: ev.currentTarget.value.trim() || undefined })} />
        </div>
      </div>
      <div class="tail">
        <button type="button" class="lk" onClick={() => end(false)}>Finish without Obsidian</button>
        <button type="button" class="lk" onClick={() => ask({
          title: 'Discard this workout?',
          text: [sets ? `${plural(sets, 'logged set')} will be gone for good. Nothing is saved or sent to Obsidian.` : 'Nothing is saved or sent to Obsidian.'],
          yes: 'Discard workout', no: 'Keep it', onYes: discardActive,
        })}>Discard workout</button>
      </div>
    </Cover>
  );
}

function After({ w }: { w: Workout }) {
  const s = useStore();
  const [copied, setCopied] = useState<boolean | null>(null);
  const [backed, setBacked] = useState('');
  const remind = s.data.settings.sinceBackup >= 3;
  return (
    <Cover
      above={w.title}
      title="Saved"
      below={w.endedAt ? `Ended ${time(w.endedAt)}` : undefined}
      dock={<button type="button" class="done" onClick={() => go({ name: 'home' })}>Done<span>Home</span></button>}
    >
      {remind && (
        <div class="card">
          <div class="pad">
            <p><b>Time for a backup.</b> {plural(s.data.settings.sinceBackup, 'workout')} since the last one. Your data lives only on this phone.</p>
            <button type="button" class="btn solid" onClick={() => void backUp().then((r) => setBacked(r))}>Back up now</button>
          </div>
        </div>
      )}
      {backed && backed !== 'cancelled' && <div class="unit ok-msg"><div class="pad"><p>Backup {backed === 'shared' ? 'shared' : 'saved to Downloads'}.</p></div></div>}
      <div class="unit">
        <div class="pad">
          <p>{w.exportedAt ? 'Sent to Obsidian. If it didn’t open, or you cancelled, send it again or copy the note.' : 'Kept in the app. Send it to Obsidian any time from the home screen.'}</p>
          <div class="acts">
            <button type="button" class="lk" onClick={() => sendToObsidian(w)}>{w.exportedAt ? 'Send again' : 'Send to Obsidian'}</button>
            <button type="button" class="lk" onClick={() => void copyNote(w).then(setCopied)}>Copy note</button>
          </div>
          {copied !== null && <p class="sm">{copied ? 'Copied. Paste it into a new note.' : 'This phone wouldn’t copy it.'}</p>}
        </div>
      </div>
    </Cover>
  );
}
