// Templates, the rotation and exercises: simple to build and reorder.
import { useState } from 'preact/hooks';
import { itemSeconds, minutes, newExercise } from '../core/plan';
import type { Exercise, Field, Template, TemplateItem } from '../core/types';
import { newGroupId } from '../core/workout';
import { deleteTemplate, go, id, putExercise, putTemplate, setSettings, useStore } from '../store';
import { Page } from './common';
import { clk, LABEL, plural, secText } from './format';
import { Stepper } from './num';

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
            <span class="r">Edit</span>
          </button>
        ))}
        <button type="button" class="li" onClick={create}><span style="color:var(--sign)">+ New template</span></button>
      </div>
      <h2>Rotation</h2>
      <div class="unit">
        {rot.length === 0 && <div class="pad"><p class="note">Add templates in the order you do them. Home offers the next one each time.</p></div>}
        {rot.map((tid, i) => (
          <div key={`${tid}${i}`} class="li">
            <span>{name(tid)}<small>{d.settings.rotationNext === i ? 'Next' : <button type="button" class="lk" style="min-height:30px;font-size:15px" onClick={() => setRot(rot, i)}>Make next</button>}</small></span>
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
  if (!t) {
    go({ name: 'templates' });
    return null;
  }
  const ex = (xid: string) => d.exercises.find((x) => x.id === xid);
  const save = (patch: Partial<Template>) => void putTemplate({ ...t, ...patch });
  const items = t.items;
  const setItems = (next: TemplateItem[]) => {
    // A superset needs two members; a lone member stops being one.
    const counts = new Map<string, number>();
    for (const i of next) if (i.group) counts.set(i.group, (counts.get(i.group) ?? 0) + 1);
    save({ items: next.map((i) => (i.group && (counts.get(i.group) ?? 0) < 2 ? (({ group: _g, ...rest }) => rest)(i) : i)) });
  };
  const upd = (iid: string, patch: Partial<TemplateItem>) => setItems(items.map((i) => (i.id === iid ? { ...i, ...patch } : i)));
  const moveItem = (k: number, dir: -1 | 1) => {
    const j = k + dir;
    if (j < 0 || j >= items.length) return;
    const n = [...items];
    [n[k], n[j]] = [n[j]!, n[k]!];
    // Moving out past a superset's edge takes it out of the superset.
    const m = n[j]!;
    if (m.group && n[j - 1]?.group !== m.group && n[j + 1]?.group !== m.group) n[j] = (({ group: _g, ...rest }) => rest)(m);
    setItems(n);
  };
  const add = (xid: string) => {
    let x = ex(xid);
    if (xid === '+') {
      const nm = window.prompt('Name of the new exercise')?.trim();
      if (!nm) return;
      x = newExercise(id(), nm, d.settings);
      putExercise(x);
    }
    if (!x) return;
    setItems([...items, { id: id(), exerciseId: x.id, sets: 3, ...(x.warmup && { warmup: true }) }]);
  };
  const all = d.exercises.filter((x) => !x.archived).sort(byName);
  return (
    <Page title={t.name} back={{ name: 'templates' }} right={<span>about {minutes(items.reduce((a, i) => a + itemSeconds(d, i), 0))} min</span>}>
      <div class="unit">
        <div class="field">
          <span class="full">Name</span>
          <input class="full" type="text" value={t.name} onChange={(e) => e.currentTarget.value.trim() && save({ name: e.currentTarget.value.trim() })} />
        </div>
      </div>
      {items.map((i, k) => {
        const x = ex(i.exerciseId);
        const nextI = items[k + 1];
        const startsGroup = i.group && items[k - 1]?.group !== i.group;
        return (
          <div key={i.id} class="unit" style={i.group && items[k - 1]?.group === i.group ? 'margin-top:-7px;border-radius:0 0 13px 13px;border-top:2px dashed #8ca264' : i.group ? 'border-radius:13px 13px 0 0' : undefined}>
            {startsGroup && (
              <div class="bar">
                <span>Superset</span>
                <button type="button" onClick={() => save({ groupRest: { ...t.groupRest, [i.group!]: ({ 0: 30, 30: 60, 60: 90 } as Record<number, number>)[t.groupRest?.[i.group!] ?? 0] ?? 0 } })}>
                  {t.groupRest?.[i.group!] ? `Rest between: ${t.groupRest[i.group!]} sec` : 'No rest between'}
                </button>
                <button type="button" style="padding-right:14px" onClick={() => setItems(items.map((m) => (m.group === i.group ? (({ group: _g, ...rest }) => rest)(m) : m)))}>Split</button>
              </div>
            )}
            <div class="row" style="grid-template-columns:minmax(0,1fr) auto">
              <button type="button" class="nm" onClick={() => setOpen(open === i.id ? '' : i.id)}>
                {x?.name ?? 'Missing exercise'}
                <small>{plural(i.sets, 'set')}{x?.sides ? ', each side' : ''}{i.warmup ? ', warm-up' : ''}</small>
              </button>
              <span class="tg" style="padding-right:10px">
                <button type="button" aria-label={`Move ${x?.name} up`} onClick={() => moveItem(k, -1)}>↑</button>
                <button type="button" aria-label={`Move ${x?.name} down`} onClick={() => moveItem(k, 1)}>↓</button>
              </span>
            </div>
            {open === i.id && (
              <div class="ed" style="padding:4px 14px 8px">
                <span>Sets</span>
                <Stepper value={i.sets} step={1} min={1} max={20} label="sets" onChange={(n) => upd(i.id, { sets: n })} />
                <span>Warm-up</span>
                <button type="button" aria-pressed={!!i.warmup} onClick={() => upd(i.id, { warmup: !i.warmup || undefined })}>{i.warmup ? 'Yes' : 'No'}</button>
                {!i.group && nextI && (
                  <>
                    <span>Superset with {ex(nextI.exerciseId)?.name}</span>
                    <button type="button" onClick={() => { const g = nextI.group ?? newGroupId(); setItems(items.map((m) => (m.id === i.id || m.id === nextI.id ? { ...m, group: g } : m))); }}>Pair</button>
                  </>
                )}
                {x && (
                  <>
                    <span>Exercise settings</span>
                    <button type="button" onClick={() => go({ name: 'exercise', id: x.id })}>Open</button>
                  </>
                )}
                <span />
                <button type="button" class="dg" onClick={() => setItems(items.filter((m) => m.id !== i.id))}>Remove</button>
              </div>
            )}
          </div>
        );
      })}
      <div class="unit add" style="padding-top:8px">
        <select aria-label="Add an exercise" value="" onChange={(e) => { const v = e.currentTarget.value; e.currentTarget.value = ''; if (v) add(v); }}>
          <option value="">+ Add an exercise</option>
          <option value="+">New exercise…</option>
          {all.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </div>
      <div class="tail">
        <button type="button" class="lk dg" onClick={() => {
          if (window.confirm(`Delete ${t.name}? Past workouts stay.`)) {
            void deleteTemplate(t.id);
            go({ name: 'templates' });
          }
        }}>Delete template</button>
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
        <button type="button" class="li" onClick={create}><span style="color:var(--sign)">+ New exercise</span></button>
        {list.map((x) => (
          <button type="button" key={x.id} class="li" onClick={() => go({ name: 'exercise', id: x.id })}>
            <span>{x.name}<small>{x.fields.map((f) => LABEL[f]).join(', ')}{x.sides ? ', each side' : ''}{x.archived ? ', archived' : ''}</small></span>
            <span class="r">Rest {clk(x.restSec)}</span>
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
          <span class="tg full" style="justify-content:flex-start">{(['w', 'r', 't', 'd'] as Field[]).map((f) => <button type="button" key={f} aria-pressed={x.fields.includes(f)} onClick={() => toggleField(f)}>{{ w: 'Weight', r: 'Reps', t: 'Time', d: 'Distance' }[f]}</button>)}</span>
        </div>
        <div class="field"><span>Sides</span><span class="tg"><button type="button" aria-pressed={x.sides} onClick={() => set({ sides: !x.sides })}>{x.sides ? 'Each side' : 'Together'}</button></span></div>
        <div class="field"><span>Rest</span><Stepper value={x.restSec} step={15} max={900} label="rest" show={(n) => (n ? clk(n) : 'None')} onChange={(n) => set({ restSec: n })} /></div>
        {!x.fields.includes('t') && <div class="field"><span>Time per {x.sides ? 'side' : 'set'}</span><Stepper value={x.setSec} step={5} max={900} label="set time" show={(n) => secText(n)} onChange={(n) => set({ setSec: n })} /></div>}
        {timed && (
          <>
            <div class="field"><span>When time runs out</span><span class="tg"><button type="button" onClick={() => set({ autoRest: !x.autoRest })}>{x.autoRest ? 'Start rest' : 'Wait for me'}</button></span></div>
            <div class="field"><span>Get ready</span><Stepper value={x.readySec} step={5} max={60} label="get-ready time" show={(n) => secText(n)} onChange={(n) => set({ readySec: n })} /></div>
          </>
        )}
        <div class="field"><span>Warm-up when added</span><span class="tg"><button type="button" aria-pressed={!!x.warmup} onClick={() => set({ warmup: !x.warmup || undefined })}>{x.warmup ? 'Yes' : 'No'}</button></span></div>
        <div class="field"><span class="full">Cues</span><textarea class="full" rows={3} value={x.cues} placeholder="What to remember" onChange={(e) => set({ cues: e.currentTarget.value.trim() })} /></div>
      </div>
      <h2>Alternatives, when the machine is taken</h2>
      <div class="unit">
        {x.alternatives.map((a) => {
          const q = s.data.exercises.find((z) => z.id === a);
          return (
            <div key={a} class="li">
              <span>{q?.name ?? 'Missing exercise'}</span>
              <button type="button" class="r go" onClick={() => set({ alternatives: x.alternatives.filter((z) => z !== a) })}>Remove</button>
            </div>
          );
        })}
        <div class="add" style="padding-top:8px">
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
