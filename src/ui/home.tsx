// Opening the app: today's workout, already chosen from the rotation. One tap starts it.
import { useMemo, useState } from 'preact/hooks';
import { cutToFit, itemSeconds, minutes, todaysTemplate } from '../core/plan';
import type { Template, TemplateItem, Workout } from '../core/types';
import { isFull } from '../core/workout';
import { active, deleteWorkout, discardActive, go, setSettings, startFrom, useStore } from '../store';
import { ask } from './ask';
import { Cover, sendToObsidian } from './common';
import { day, lastDone, plural, summary, time } from './format';
import { Stepper } from './num';
import { Chev } from './workout';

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
  const name = (exId: string) => d.exercises.find((x) => x.id === exId)?.name ?? 'Missing exercise';
  const recent = d.workouts.filter((x) => x.status === 'done').sort((a, b) => b.startedAt - a.startedAt).slice(0, 6);
  const others = d.templates.filter((x) => !x.archived && x.id !== t?.id);

  if (w) {
    const left = w.entries.filter((e) => !isFull(e)).length;
    return (
      <Cover
        above={`Under way since ${time(w.startedAt)}`} title={w.title} below={left ? `${plural(left, 'exercise')} to go` : 'All sets done'}
        dock={<button type="button" class="done" onClick={() => go({ name: 'workout' })}>Resume<span>{w.title}</span></button>}
      >
        <Links />
        <div class="tail">
          <button type="button" class="lk" onClick={() => ask({ title: 'Discard this workout?', text: ['Its sets will be gone for good. Nothing is saved or sent to Obsidian.'], yes: 'Discard workout', no: 'Keep it', onYes: discardActive })}>Discard workout</button>
        </div>
      </Cover>
    );
  }

  const secs = (list: TemplateItem[]) => list.reduce((a, i) => a + itemSeconds(d, i), 0);
  const listed = !!d.settings.homeOpen;
  const inItems = t ? t.items.filter((i) => !cut.includes(i.id)) : [];
  const warm = inItems.filter((i) => i.warmup);
  const lastOf = (tid: string) => d.workouts.reduce((m, x) => (x.status === 'done' && x.templateId === tid ? Math.max(m, x.startedAt) : m), 0);

  return (
    <Cover
      above={!t ? 'Workout Pacer' : pick && pick !== today?.id ? 'Picked' : d.settings.rotation.length ? 'Today, from your rotation' : 'Today'}
      title={t?.name ?? 'No workouts yet'}
      below={t && `${plural(inItems.length, 'exercise')}, about ${minutes(secs(inItems))} min`}
      dock={t && (
        <button type="button" class="done" onClick={() => startFrom(t, { fromRotation: !pick || pick === today?.id, cut })}>
          Start<span>{warm.length ? 'Warm-up first' : inItems[0] ? `${name(inItems[0].exerciseId)} first` : ''}</span>
        </button>
      )}
    >
      {!t && (
        <div class="unit"><div class="pad">
          <p>Bring in your V1 backup from Settings, or make a template.</p>
          <div class="acts"><button type="button" class="lk" onClick={() => go({ name: 'settings' })}>Settings</button><button type="button" class="lk" onClick={() => go({ name: 'templates' })}>Templates</button></div>
        </div></div>
      )}
      {t && (
        <>
          <div class="field f1">
            <span>Time limit</span>
            <Stepper
              value={limit} step={5} max={240} label="minutes" next={(k) => (!limit ? (k > 0 ? 45 : 0) : limit + k * 5 < 20 ? 0 : Math.min(240, limit + k * 5))}
              show={(n) => (n ? `${n} min` : 'None')} onChange={(n) => { setLimit(n); setKept([]); }} />
          </div>
          <h2 class="sec">
            <button type="button" aria-expanded={listed} onClick={() => void setSettings({ homeOpen: !listed })}>
              <span>In this workout</span>{cut.length > 0 && <small>{cut.length} cut to fit</small>}<Chev folded={!listed} />
            </button>
          </h2>
          {listed && warm.length > 0 && <div class="unit"><div class="r"><span>Warm-Up</span><span class="t">{minutes(secs(warm))} min</span></div></div>}
          {listed && t.items.filter((i) => !i.warmup).map((i) => {
            // A time limit suggests what to cut, right in the list; a tap keeps it, or cuts it again.
            const isCut = cut.includes(i.id);
            const mins = `${minutes(itemSeconds(d, i))} min`;
            return (
              <div key={i.id} class="unit">
                {fit?.cut.includes(i.id) ? (
                  <button type="button" class="r" onClick={() => setKept(isCut ? [...kept, i.id] : kept.filter((k) => k !== i.id))}>
                    {isCut ? <s>{name(i.exerciseId)}</s> : <span>{name(i.exerciseId)}</span>}
                    <span class={`t${isCut ? ' do' : ''}`}>{isCut ? 'Cut, tap to keep' : `Kept, ${mins}`}</span>
                  </button>
                ) : <div class="r"><span>{name(i.exerciseId)}</span><span class="t">{mins}</span></div>}
              </div>
            );
          })}
        </>
      )}
      {others.length > 0 && (
        <>
          <h2 class="sec">Do another instead</h2>
          {others.map((o) => {
            const at = lastOf(o.id);
            return (
              <div key={o.id} class="unit">
                <button type="button" class="r" onClick={() => { setPick(o.id); setKept([]); document.querySelector('.page')?.scrollTo(0, 0); }}>
                  <span>{o.name}</span><span class="t">{at ? lastDone(at, Date.now()) : 'Not done yet'}</span>
                </button>
              </div>
            );
          })}
        </>
      )}
      {recent.length > 0 && (
        <>
          <h2 class="sec">Recent</h2>
          <div class="unit">
            {recent.map((r) => <Recent key={r.id} w={r} open={open === r.id} toggle={() => setOpen(open === r.id ? '' : r.id)} />)}
          </div>
        </>
      )}
      <div class="ends"><Links /></div>
    </Cover>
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
          ? <span class="side">{w.fromV1 ? 'In Obsidian' : 'Sent'}</span>
          : <button type="button" class="lk" onClick={() => sendToObsidian(w)}>Send to Obsidian</button>}
      </div>
      {open && (
        <div class="more">
          {w.entries.filter((e) => e.sets.length).map((e) => {
            const x = s.data.exercises.find((q) => q.id === e.exerciseId);
            return <p key={e.id}>{e.name}<span>{summary(x ?? { fields: ['w', 'r'], sides: false }, e.sets)}</span></p>;
          })}
          <div class="acts">
            {!w.fromV1 && w.exportedAt && <button type="button" class="lk" onClick={() => sendToObsidian(w)}>Send again</button>}
            <button type="button" class="lk dg" onClick={remove}>Delete workout</button>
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
