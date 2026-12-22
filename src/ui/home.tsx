// Opening the app: today's workout, already chosen from the rotation. One tap starts it.
import { useMemo, useState } from 'preact/hooks';
import { cutToFit, itemSeconds, minutes, todaysTemplate } from '../core/plan';
import type { Template, Workout } from '../core/types';
import { isFull } from '../core/workout';
import { active, deleteWorkout, discardActive, go, startFrom, useStore } from '../store';
import { ask } from './ask';
import { sendToObsidian } from './common';
import { day, plural, summary } from './format';
import { Stepper } from './num';

export function Home() {
  const s = useStore();
  const d = s.data;
  const w = active();
  const today = todaysTemplate(d);
  const [pick, setPick] = useState<string>('');
  const [limit, setLimit] = useState(0);
  const [kept, setKept] = useState<string[]>([]);
  const [open, setOpen] = useState('');
  const t: Template | undefined = d.templates.find((x) => x.id === pick) ?? today;
  const fit = useMemo(() => (t && limit ? cutToFit(d, t, limit) : undefined), [t, limit, d.exercises, d.workouts]);
  const cut = (fit?.cut ?? []).filter((c) => !kept.includes(c));
  const total = t ? t.items.filter((i) => !cut.includes(i.id)).reduce((a, i) => a + itemSeconds(d, i), 0) : 0;
  const name = (exId: string) => d.exercises.find((x) => x.id === exId)?.name ?? 'Missing exercise';
  const recent = d.workouts.filter((x) => x.status === 'done').sort((a, b) => b.startedAt - a.startedAt).slice(0, 6);
  const others = d.templates.filter((x) => !x.archived && x.id !== t?.id);

  if (w) {
    const left = w.entries.filter((e) => !isFull(e)).length;
    return (
      <Shell dock={<button type="button" class="done" onClick={() => go({ name: 'workout' })}>Resume<span>{w.title}</span></button>}>
        <div class="unit card today"><div class="pad"><span>Under way since {new Date(w.startedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span><b>{w.title}</b><span>{left ? `${plural(left, 'exercise')} to go` : 'All sets done'}</span></div></div>
        <Links />
        <div class="tail">
          <button type="button" class="lk dg" onClick={() => ask({ title: 'Discard this workout?', text: ['Its sets will be gone for good. Nothing is saved or sent to Obsidian.'], yes: 'Discard workout', no: 'Keep it', onYes: discardActive })}>Discard workout</button>
        </div>
      </Shell>
    );
  }

  return (
    <Shell
      dock={t ? <button type="button" class="done" onClick={() => startFrom(t, { fromRotation: !pick || pick === today?.id, cut })}>Start<span>{t.name}</span></button> : undefined}
    >
      {!t && (
        <div class="unit"><div class="pad">
          <p><b>No workouts yet.</b></p>
          <p>Bring in your V1 backup from Settings, or make a template.</p>
          <div class="acts"><button type="button" onClick={() => go({ name: 'settings' })}>Settings</button><button type="button" onClick={() => go({ name: 'templates' })}>Templates</button></div>
        </div></div>
      )}
      {t && (
        <div class="unit card today">
          <div class="pad">
            <span>{pick && pick !== today?.id ? 'Picked' : d.settings.rotation.length ? 'Today, from your rotation' : 'Today'}</span>
            <b>{t.name}</b>
            <span>{plural(t.items.length - cut.length, 'exercise')}, about {minutes(total)} min</span>
          </div>
          <div class="field">
            <span>Time limit</span>
            <Stepper value={limit} step={5} max={240} label="minutes" show={(n) => (n ? `${n} min` : 'None')} onChange={(n) => { setLimit(n); setKept([]); }} />
          </div>
          {limit > 0 && t.items.map((i) => {
            const isCut = cut.includes(i.id);
            const wasCut = fit?.cut.includes(i.id);
            return (
              <button type="button" key={i.id} class="cutrow" disabled={!wasCut} onClick={() => setKept(isCut ? [...kept, i.id] : kept.filter((k) => k !== i.id))}>
                {isCut ? <s>{name(i.exerciseId)}</s> : <span>{name(i.exerciseId)}</span>}
                <span class="r">{isCut ? 'Cut, tap to keep' : wasCut ? 'Kept' : ''}</span>
              </button>
            );
          })}
        </div>
      )}
      {others.length > 0 && (
        <>
          <h2>Pick another</h2>
          <div class="unit">
            {others.map((o) => (
              <button type="button" key={o.id} class="li" onClick={() => { setPick(o.id); setKept([]); }}>
                <span>{o.name}<small>{plural(o.items.length, 'exercise')}</small></span>
                <span class="r">{d.settings.rotation.includes(o.id) ? 'In rotation' : ''}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {recent.length > 0 && (
        <>
          <h2>Recent</h2>
          <div class="unit">
            {recent.map((r) => <Recent key={r.id} w={r} open={open === r.id} toggle={() => setOpen(open === r.id ? '' : r.id)} />)}
          </div>
        </>
      )}
      <Links />
    </Shell>
  );
}

/** A finished workout: tap it for what I did, and to send or delete it. */
function Recent({ w, open, toggle }: { w: Workout; open: boolean; toggle: () => void }) {
  const s = useStore();
  // V1 already put its workouts in Obsidian; sending them from here would only make second notes.
  const inVault = !!w.fromV1 || !!w.exportedAt;
  const remove = () => ask({
    title: `Delete ${w.title}?`,
    text: [
      `${day(w.startedAt)}. It will be gone from the app for good, and “last time” goes back to the workout before it.`,
      ...(inVault ? ['Its note stays in your Obsidian vault. Delete that there if you don’t want it.'] : []),
    ],
    yes: 'Delete workout',
    onYes: () => void deleteWorkout(w.id),
  });
  return (
    <div class="rec">
      <div class="li">
        <button type="button" class="nm" aria-expanded={open} onClick={toggle}>{w.title}<small>{day(w.startedAt)}{w.fromV1 ? ', from V1' : ''}</small></button>
        {inVault
          ? <span class="r">{w.fromV1 ? 'In Obsidian' : 'Sent'}</span>
          : <button type="button" class="r go" onClick={() => sendToObsidian(w)}>Send to Obsidian</button>}
      </div>
      {open && (
        <div class="more">
          {w.entries.filter((e) => e.sets.length).map((e) => {
            const x = s.data.exercises.find((q) => q.id === e.exerciseId);
            return <p key={e.id}>{e.name}<span>{summary(x ?? { fields: ['w', 'r'], sides: false }, e.sets)}</span></p>;
          })}
          <div class="acts">
            {!w.fromV1 && w.exportedAt && <button type="button" onClick={() => sendToObsidian(w)}>Send again</button>}
            <button type="button" class="dg" onClick={remove}>Delete workout</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Links() {
  return (
    <div class="tail">
      <button type="button" class="lk" onClick={() => go({ name: 'templates' })}>Templates</button>
      <button type="button" class="lk" onClick={() => go({ name: 'exercises' })}>Exercises</button>
      <button type="button" class="lk" onClick={() => go({ name: 'settings' })}>Settings</button>
    </div>
  );
}

function Shell({ dock, children }: { dock?: preact.ComponentChildren; children: preact.ComponentChildren }) {
  return (
    <>
      <header><span>Workout Pacer</span><span>{day(Date.now())}</span></header>
      <div class="page">{children}</div>
      {dock && <div id="dock">{dock}</div>}
    </>
  );
}
