// Opening the app: today's workout, already chosen from the rotation. One tap starts it.
import { useMemo, useState } from 'preact/hooks';
import { cutToFit, itemSeconds, minutes, todaysTemplate } from '../core/plan';
import type { Template } from '../core/types';
import { isFull } from '../core/workout';
import { active, go, startFrom, useStore } from '../store';
import { sendToObsidian } from './common';
import { day, plural } from './format';
import { Stepper } from './num';

export function Home() {
  const s = useStore();
  const d = s.data;
  const w = active();
  const today = todaysTemplate(d);
  const [pick, setPick] = useState<string>('');
  const [limit, setLimit] = useState(0);
  const [kept, setKept] = useState<string[]>([]);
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
        <div class="unit today"><div class="pad"><span>Under way since {new Date(w.startedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span><b>{w.title}</b><span>{left ? `${plural(left, 'exercise')} to go` : 'All sets done'}</span></div></div>
        <Links />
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
        <div class="unit today">
          <div class="pad">
            <span>{pick && pick !== today?.id ? 'Picked' : d.settings.rotation.length ? 'Today, from your rotation' : 'Today'}</span>
            <b>{t.name}</b>
            <span>{plural(t.items.length - cut.length, 'exercise')} · about {minutes(total)} min</span>
          </div>
        </div>
      )}
      {t && (
        <div class="unit">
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
                <span class="r">{isCut ? 'Cut · tap to keep' : wasCut ? 'Kept' : ''}</span>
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
            {recent.map((r) => (
              <div key={r.id} class="li">
                <span>{r.title}<small>{day(r.startedAt)}{r.fromV1 ? ' · from V1' : ''}</small></span>
                <button type="button" class={`r${r.exportedAt ? '' : ' go'}`} onClick={() => sendToObsidian(r)}>{r.exportedAt ? 'Send again' : 'Send to Obsidian'}</button>
              </div>
            ))}
          </div>
        </>
      )}
      <Links />
    </Shell>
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
