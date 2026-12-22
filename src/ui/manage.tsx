// Templates, the rotation and exercises: simple to build and reorder.
import { useEffect, useRef, useState } from 'preact/hooks';
import { blocks, dropLone, moveItems, nudgeItems, pairItems, setWarm } from '../core/order';
import { itemSeconds, minutes, newExercise } from '../core/plan';
import type { Exercise, Field, Template, TemplateItem } from '../core/types';
import { newGroupId } from '../core/workout';
import { deleteTemplate, go, id, putExercise, putTemplate, setSettings, useStore } from '../store';
import { ask } from './ask';
import { Page } from './common';
import { dragList } from './drag';
import { clk, clkOr, LABEL, plural } from './format';
import { Stepper } from './num';
import { Chev } from './workout';

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

export function Templates() {
  const s = useStore();
  const d = s.data;
  const live = d.templates.filter((t) => !t.archived);
  const rot = d.settings.rotation;
  const name = (tid: string) => d.templates.find((t) => t.id === tid)?.name ?? '?';
  const setRot = (rotation: string[], rotationNext = d.settings.rotationNext) =>
    setSettings({ rotation, rotationNext: Math.max(0, Math.min(rotationNext, rotation.length - 1)) });
  const moveRot = (i: number, dir: -1 | 1) => {
    const r = [...rot];
    const j = i + dir;
    if (j < 0 || j >= r.length) return;
    [r[i], r[j]] = [r[j]!, r[i]!];
    const next = d.settings.rotationNext === i ? j : d.settings.rotationNext === j ? i : d.settings.rotationNext;
    setRot(r, next);
  };
  const create = () => {
    const t: Template = { id: id(), name: `Session ${String.fromCharCode(65 + live.length)}`, items: [] };
    void putTemplate(t);
    go({ name: 'template', id: t.id });
  };
  return (
    <Page title="Templates" back={{ name: 'home' }}>
      <div class="unit">
        {live.sort(byName).map((t) => (
          <button type="button" key={t.id} class="li" onClick={() => go({ name: 'template', id: t.id })}>
            <span>{t.name}<small>{plural(t.items.length, 'exercise')}, about {minutes(t.items.reduce((a, i) => a + itemSeconds(d, i), 0))} min</small></span>
            <span class="side">Edit</span>
          </button>
        ))}
        <button type="button" class="li" onClick={create}><span class="new">+ New template</span></button>
      </div>
      <h2>Rotation</h2>
      <div class="unit">
        {rot.length === 0 && <div class="pad"><p class="sm">Add templates in the order you do them. Home offers the next one each time.</p></div>}
        {rot.map((tid, i) => (
          <div key={`${tid}${i}`} class="li">
            <span>{name(tid)}<small>{d.settings.rotationNext === i ? 'Next' : <button type="button" class="lk" onClick={() => setRot(rot, i)}>Make next</button>}</small></span>
            <span class="tg">
              <button type="button" aria-label="Earlier" onClick={() => moveRot(i, -1)}>↑</button>
              <button type="button" aria-label="Later" onClick={() => moveRot(i, 1)}>↓</button>
              <button type="button" aria-label="Take out of rotation" onClick={() => setRot(rot.filter((_, k) => k !== i), d.settings.rotationNext > i ? d.settings.rotationNext - 1 : d.settings.rotationNext)}>×</button>
            </span>
          </div>
        ))}
        {live.length > 0 && (
          <div class="add">
            <select aria-label="Add to rotation" value="" onChange={(e) => e.currentTarget.value && setRot([...rot, e.currentTarget.value])}>
              <option value="">+ Add to rotation</option>
              {live.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
        )}
      </div>
    </Page>
  );
}

export function TemplateEditor({ tid }: { tid: string }) {
  const s = useStore();
  const d = s.data;
  const t = d.templates.find((x) => x.id === tid);
  const [open, setOpen] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const ex = (xid: string) => d.exercises.find((x) => x.id === xid);
  const nameOf = (i: TemplateItem | undefined) => (i && ex(i.exerciseId)?.name) ?? 'Missing exercise';
  /** Changes the list on a copy, then saves it. */
  const change = (fn: (list: TemplateItem[]) => TemplateItem[], patch: Partial<Template> = {}) => {
    if (!t) return;
    const items = dropLone(fn(structuredClone(t.items)));
    const groupRest = Object.fromEntries(Object.entries({ ...t.groupRest, ...patch.groupRest }).filter(([g]) => items.some((i) => i.group === g)));
    void putTemplate({ ...t, ...patch, items, groupRest });
  };
  const latest = useRef({ t, nameOf, change });
  latest.current = { t, nameOf, change };
  useEffect(() => {
    if (!box.current) return;
    const find = (i: string) => latest.current.t?.items.find((x) => x.id === i);
    return dragList(box.current, {
      names: (ids) => ids.map((i) => latest.current.nameOf(find(i))).join(' + '),
      hint: (ids, to) => {
        const from = find(ids[0]!), at = find('pair' in to ? to.pair : to.target);
        const warm = !!from?.warmup === !!at?.warmup ? '' : at?.warmup ? 'Joins the warm-up' : 'Leaves the warm-up';
        return ['pair' in to && `Superset with ${latest.current.nameOf(at)}`, warm].filter(Boolean).join('. ');
      },
      drop: (ids, to) => latest.current.change((l) => ('pair' in to ? pairItems(l, ids[0]!, to.pair, newGroupId()) : moveItems(l, ids, to.target, to.after))),
    });
  }, [!!t]);
  if (!t) {
    go({ name: 'templates' });
    return null;
  }
  const items = t.items;
  const upd = (iid: string, patch: Partial<TemplateItem>) => change((l) => l.map((i) => (i.id === iid ? { ...i, ...patch } : i)));
  const split = (g: string) => change((l) => l.map((i) => (i.group === g ? (({ group: _g, ...rest }) => rest)(i) : i)));
  const add = (xid: string) => {
    let x = ex(xid);
    if (xid === '+') {
      const nm = window.prompt('Name of the new exercise')?.trim();
      if (!nm) return;
      x = newExercise(id(), nm, d.settings);
      putExercise(x);
    }
    if (!x) return;
    const n: TemplateItem = { id: id(), exerciseId: x.id, sets: 3 };
    const warm = !!x.warmup;
    change((l) => setWarm([...l, n], n.id, warm));
  };
  const all = d.exercises.filter((x) => !x.archived).sort(byName);

  const one = (i: TemplateItem) => {
    const x = ex(i.exerciseId);
    const on = open === i.id;
    const nextI = items[items.indexOf(i) + 1];
    return (
      <div key={i.id} class={`ex${on ? ' now' : ''}`}>
        <div class={`row${on ? ' hd' : ''}`} data-grip={i.id}>
          <button type="button" class={`nm${on && nameOf(i).length > 24 ? ' long' : ''}`} aria-expanded={on} onClick={() => setOpen(on ? '' : i.id)}>
            {on ? <><Chev /><span>{nameOf(i)}{x?.sides && <> <small>each side</small></>}</span></> : (
              <>
                <span class="n">{nameOf(i)}<small>{plural(i.sets, 'set')}{x?.sides ? ' each side' : ''}</small></span>
                <span class="t">{minutes(itemSeconds(d, i))} min</span>
              </>
            )}
          </button>
        </div>
        {on && (
            <div class="ed">
              <span>Sets</span>
              <Stepper value={i.sets} step={1} min={1} max={20} label="sets" onChange={(n) => upd(i.id, { sets: n })} />
              <span>Part of warm-up</span>
              <button type="button" aria-label="Part of warm-up" aria-pressed={!!i.warmup} onClick={() => change((l) => setWarm(l, i.id, !i.warmup))}>{i.warmup ? 'On' : 'Off'}</button>
              <span>Move</span>
              <div class="tg">
                <button type="button" onClick={() => change((l) => nudgeItems(l, i.id, -1))}>Up</button>
                <button type="button" onClick={() => change((l) => nudgeItems(l, i.id, 1))}>Down</button>
              </div>
              {!i.group && nextI && !!nextI.warmup === !!i.warmup && (
                <>
                  <span>Superset with {nameOf(nextI)}</span>
                  {/* This one joins the next: into its superset if it has one, else ahead of it. */}
                  <button type="button" onClick={() => change((l) => (nextI.group ? pairItems(l, i.id, nextI.id, newGroupId()) : pairItems(l, nextI.id, i.id, newGroupId())))}>Pair</button>
                </>
              )}
              {i.group && (
                <>
                  <span>In a superset</span>
                  <button type="button" onClick={() => split(i.group!)}>Split</button>
                </>
              )}
              {x && (
                <>
                  <span>Exercise settings</span>
                  <button type="button" onClick={() => go({ name: 'exercise', id: x.id })}>Open</button>
                </>
              )}
              <span>From this template</span>
              <button type="button" class="dg" onClick={() => change((l) => l.filter((m) => m.id !== i.id))}>Remove</button>
            </div>
        )}
      </div>
    );
  };

  const list = [];
  const anyWarm = items.some((i) => i.warmup);
  let label = '';
  for (const b of blocks(items)) {
    const l = b[0]!.warmup ? 'Warm-Up' : 'Exercises';
    if (anyWarm && l !== label) list.push(<h2 key={l}>{l}</h2>);
    label = l;
    const key = b.map((i) => i.id).join(',');
    const g = b.length > 1 ? b[0]!.group! : '';
    const gr = t.groupRest?.[g] ?? 0;
    const has = b.some((i) => i.id === open) ? ' has' : '';
    list.push(g ? (
      <div key={key} class={`unit sup${has}`} data-unit={key}>
        <div class="bar" data-grip={key}>
          <span>Superset</span>
          <button type="button" class="lk" onClick={() => void putTemplate({ ...t, groupRest: { ...t.groupRest, [g]: ({ 0: 30, 30: 60, 60: 90 } as Record<number, number>)[gr] ?? 0 } })}>{gr ? `Rest between: ${clk(gr)}` : 'No rest between'}</button>
          <button type="button" class="lk" onClick={() => split(g)}>Split</button>
        </div>
        {b.map(one)}
      </div>
    ) : <div key={key} class={`unit${has}`} data-unit={key}>{one(b[0]!)}</div>);
  }

  return (
    <Page title={t.name} back={{ name: 'templates' }} right={<span>about {minutes(items.reduce((a, i) => a + itemSeconds(d, i), 0))} min</span>} listRef={box}>
      <div class="unit">
        <div class="field">
          <span class="full">Name</span>
          <input class="full" type="text" value={t.name} onChange={(e) => e.currentTarget.value.trim() && void putTemplate({ ...t, name: e.currentTarget.value.trim() })} />
        </div>
      </div>
      {list}
      <div class="add">
        <select aria-label="Add an exercise" value="" onChange={(e) => { const v = e.currentTarget.value; e.currentTarget.value = ''; if (v) add(v); }}>
          <option value="">+ Add an exercise</option>
          <option value="+">New exercise…</option>
          {all.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </div>
      <div class="tail">
        <button type="button" class="lk dg" onClick={() => ask({
          title: `Delete ${t.name}?`, text: ['Past workouts stay.'], yes: 'Delete template',
          onYes: () => { void deleteTemplate(t.id); go({ name: 'templates' }); },
        })}>Delete template</button>
      </div>
    </Page>
  );
}

export function Exercises() {
  const s = useStore();
  const [showOld, setShowOld] = useState(false);
  const list = s.data.exercises.filter((x) => showOld || !x.archived).sort(byName);
  const create = () => {
    const nm = window.prompt('Name of the new exercise')?.trim();
    if (!nm) return;
    const x = newExercise(id(), nm, s.data.settings);
    putExercise(x);
    go({ name: 'exercise', id: x.id });
  };
  return (
    <Page title="Exercises" back={{ name: 'home' }} right={<span>{list.length}</span>}>
      <div class="unit">
        <button type="button" class="li" onClick={create}><span class="new">+ New exercise</span></button>
        {list.map((x) => (
          <button type="button" key={x.id} class="li" onClick={() => go({ name: 'exercise', id: x.id })}>
            <span>{x.name}<small>{x.fields.map((f) => LABEL[f]).join(', ')}{x.sides ? ', each side' : ''}{x.archived ? ', archived' : ''}</small></span>
            <span class="side">Rest {clk(x.restSec)}</span>
          </button>
        ))}
      </div>
      <div class="tail"><button type="button" class="lk" onClick={() => setShowOld(!showOld)}>{showOld ? 'Hide archived' : 'Show archived'}</button></div>
    </Page>
  );
}

export function ExerciseEditor({ xid }: { xid: string }) {
  const s = useStore();
  const x = s.data.exercises.find((q) => q.id === xid);
  if (!x) {
    go({ name: 'exercises' });
    return null;
  }
  const set = (patch: Partial<Exercise>) => putExercise({ ...x, ...patch });
  const toggleField = (f: Field) => {
    const has = x.fields.includes(f);
    const fields = (['w', 'r', 't', 'd'] as Field[]).filter((k) => (k === f ? !has : x.fields.includes(k)));
    if (fields.length) set({ fields });
  };
  const others = s.data.exercises.filter((q) => q.id !== x.id && !q.archived && !x.alternatives.includes(q.id)).sort(byName);
  const timed = x.fields.includes('t') || x.setSec > 0;
  return (
    <Page title={x.name} back={{ name: 'exercises' }}>
      <div class="unit">
        <div class="field"><span class="full">Name</span><input class="full" type="text" value={x.name} onChange={(e) => e.currentTarget.value.trim() && set({ name: e.currentTarget.value.trim() })} /></div>
        <div class="field">
          <span class="full">Tracks</span>
          <span class="tg full">{(['w', 'r', 't', 'd'] as Field[]).map((f) => <button type="button" key={f} aria-pressed={x.fields.includes(f)} onClick={() => toggleField(f)}>{{ w: 'Weight', r: 'Reps', t: 'Time', d: 'Distance' }[f]}</button>)}</span>
        </div>
        <div class="field"><span>Each side separately</span><span class="tg"><button type="button" aria-label="Each side separately" aria-pressed={x.sides} onClick={() => set({ sides: !x.sides })}>{x.sides ? 'On' : 'Off'}</button></span></div>
        <div class="field"><span>Rest</span><Stepper value={x.restSec} step={15} max={900} label="rest" show={(n) => clkOr(n)} onChange={(n) => set({ restSec: n })} /></div>
        {!x.fields.includes('t') && <div class="field"><span>Set time{x.sides && ', each side'}</span><Stepper value={x.setSec} step={5} max={900} label="set time" show={(n) => clkOr(n, 'Off')} onChange={(n) => set({ setSec: n })} /></div>}
        {timed && (
          <>
            <div class="field"><span>When time runs out</span><span class="tg"><button type="button" onClick={() => set({ autoRest: !x.autoRest })}>{x.autoRest ? 'Start rest' : 'Wait for me'}</button></span></div>
            <div class="field"><span>Get ready</span><Stepper value={x.readySec} step={5} max={60} label="get-ready time" show={(n) => clkOr(n)} onChange={(n) => set({ readySec: n })} /></div>
          </>
        )}
        <div class="field"><span>Warm-up when added</span><span class="tg"><button type="button" aria-label="Warm-up when added" aria-pressed={!!x.warmup} onClick={() => set({ warmup: !x.warmup || undefined })}>{x.warmup ? 'On' : 'Off'}</button></span></div>
        <div class="field"><span class="full">Cues</span><textarea class="full" rows={3} value={x.cues} placeholder="What to remember" onChange={(e) => set({ cues: e.currentTarget.value.trim() })} /></div>
      </div>
      <h2>Alternatives, when the machine is taken</h2>
      <div class="unit">
        {x.alternatives.map((a) => {
          const q = s.data.exercises.find((z) => z.id === a);
          return (
            <div key={a} class="li">
              <span>{q?.name ?? 'Missing exercise'}</span>
              <button type="button" class="lk" onClick={() => set({ alternatives: x.alternatives.filter((z) => z !== a) })}>Remove</button>
            </div>
          );
        })}
        <div class="add">
          <select aria-label="Add an alternative" value="" onChange={(e) => e.currentTarget.value && set({ alternatives: [...x.alternatives, e.currentTarget.value] })}>
            <option value="">+ Add an alternative</option>
            {others.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}
          </select>
        </div>
      </div>
      <div class="tail">
        <button type="button" class="lk" onClick={() => set({ archived: !x.archived || undefined })}>{x.archived ? 'Bring back' : 'Archive'}</button>
      </div>
    </Page>
  );
}
