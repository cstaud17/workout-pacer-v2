// The workout screen: the quiet line, the clock block, the list of exercise blocks, the dock.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { minutes, newExercise, paceSuggestion } from '../core/plan';
import type { Entry, Exercise, Field, Values, Workout } from '../core/types';
import {
  addEntry, adjust, blocksOf, current, done, entrySecondsLeft, exerciseSeconds, fixSet, go as goTo, isFull, lastKey, mates, move, nudge,
  pair, removeEntry, restNow, secondsLeft, setGroupRest, setNext, setPlanned, setSkipped, sideAt, skip, split, start, stillGoing, swap, workLen, type Ctx,
} from '../core/workout';
import { act, ctx as getCtx, go, id, lastFor, onEvents, putExercise, tick, useStore } from '../store';
import { beep, unlockSound, useWakeLock, type WakeStatus } from './device';
import { dragList } from './drag';
import { clk, LABEL, secText, STEP, summary, time, UNIT, valueText } from './format';
import { Stepper } from './num';

const CK = (
  <svg class="ck" viewBox="0 0 24 24" role="img" aria-label="Done">
    <path d="M5 12.5l4.6 4.6L19 7.4" />
  </svg>
);
const Grip = ({ ids, label }: { ids: string[]; label: string }) => (
  <button type="button" class="grip" data-grip={ids.join(',')} aria-label={`Drag ${label}`}>
    <i /><i /><i />
  </button>
);

function useNow(ms = 250) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

interface Fix { entry: string; index: number; vals: Values }

/** Ignores taps on a dock button that appeared less than this long ago, so a double tap doesn't log twice. */
const GUARD_MS = 700;

export function WorkoutScreen() {
  const s = useStore();
  const w = s.data.workouts.find((x) => x.status === 'active');
  const ctx = useMemo(() => getCtx(), [s.data.exercises, s.data.workouts]);
  const wake = useWakeLock(!!w);

  useEffect(() => {
    const t = setInterval(tick, 250);
    const vis = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('pageshow', vis);
    const off = onEvents((ev) => {
      if (document.visibilityState !== 'visible') return;
      const last = ev.at(-1);
      if (last === 'rest-over' || last === 'assumed') {
        if (getStateSound()) void beep('end');
        document.body.classList.remove('flash');
        void document.body.offsetWidth;
        document.body.classList.add('flash');
        setTimeout(() => document.body.classList.remove('flash'), 2600);
      } else if (last === 'go' && getStateSound()) void beep('go');
    });
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('pageshow', vis);
      off();
    };
  }, []);

  if (!w) return null;
  return <Running w={w} ctx={ctx} wake={wake} />;
}

let soundOn = true;
const getStateSound = () => soundOn;

function Running({ w, ctx, wake }: { w: Workout; ctx: Ctx; wake: WakeStatus }) {
  const s = useStore();
  soundOn = s.data.settings.sound;
  const r = w.run;
  const e = current(w);
  const x = e && ctx.ex(e.exerciseId);
  const [open, setOpen] = useState<'' | 'cue' | 'ed'>('');
  const [peek, setPeek] = useState('');
  const [fix, setFix] = useState<Fix | null>(null);
  const [wu, setWu] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const latest = useRef(w);
  latest.current = w;
  const dock = useRef({ key: '', at: 0 });

  const dark = r.phase === 'rest';
  useLayoutEffect(() => {
    document.body.classList.toggle('dark', dark);
    return () => document.body.classList.remove('dark');
  }, [dark]);

  // A new current exercise closes the Cues and Edit of the last one.
  const prevCur = useRef(r.cur);
  if (prevCur.current !== r.cur) {
    prevCur.current = r.cur;
    if (open) setOpen('');
    if (noteOpen) setNoteOpen(false);
  }
  if (fix && !w.entries.some((x) => x.id === fix.entry)) setFix(null);

  // Drag to reorder or pair.
  useEffect(() => {
    if (!list.current) return;
    return dragList(
      list.current,
      (ids) => ids.map((i) => latest.current.entries.find((x) => x.id === i)?.name ?? '').join(' + '),
      (ids, to) => act((w) => ('pair' in to ? pair(w, ids[0]!, to.pair) : move(w, ids, to.target, to.after))),
    );
  }, [!!list.current]);

  // Keep the current block in view when it changes; during rest, bring it near the top.
  const showKey = `${r.cur}|${r.phase === 'rest'}|${r.small}|${open}`;
  useLayoutEffect(() => {
    const l = list.current;
    const n = l?.querySelector<HTMLElement>('.has');
    if (!l || !n || document.body.classList.contains('typing')) return;
    const a = n.getBoundingClientRect(), b = l.getBoundingClientRect();
    if (r.phase === 'rest') l.scrollTop += a.top - b.top - 8;
    else if (a.bottom > b.bottom - 12 || a.top < b.top) l.scrollTop += Math.min(a.top - b.top - 8, a.bottom - b.bottom + 20);
  }, [showKey]);

  const tap = (fn: () => void) => () => {
    unlockSound();
    fn();
  };
  const guarded = (fn: () => void) => () => {
    unlockSound();
    if (Date.now() - dock.current.at < GUARD_MS) return;
    fn();
  };

  const setDraft = (f: Field, v: number, right = false) =>
    act((w) => {
      const d = w.run.draft;
      if (right) d.right = { ...d.right, [f]: v };
      else d[f] = v;
    });

  // ---------- one exercise ----------
  const summaryOf = (en: Entry) => summary(ctx.ex(en.exerciseId), en.sets);

  const setRows = (en: Entry, xx: Exercise, isCur: boolean) => {
    const fields = xx.fields;
    const last = w.last[lastKey(en.exerciseId, en.warmup)];
    const rows = [];
    for (let i = 0; i < en.planned; i++) {
      const set = en.sets[i];
      if (fix && fix.entry === en.id && fix.index === i) {
        rows.push(<EditRows key={`f${i}`} label={`Set ${i + 1}`} x={xx} v={fix.vals} cls="fx" onChange={(f, v, rt) => setFix({ ...fix, vals: withValue(fix.vals, f, v, rt) })} onSides={() => setFix({ ...fix, vals: toggleSides(xx, fix.vals) })} />);
      } else if (set) {
        rows.push(
          <button type="button" key={`d${i}`} class="set ok" aria-label={`Fix set ${i + 1}`} onClick={tap(() => setFix(fix?.entry === en.id && fix.index === i ? null : { entry: en.id, index: i, vals: structuredClone({ w: set.w, r: set.r, t: set.t, d: set.d, ...(set.right && { right: set.right }) }) }))}>
            <span class={set.assumed ? 'as' : ''}>Set {i + 1}{set.assumed && <small style="display:block;font-size:13px">by clock</small>}</span>
            {fields.map((f) => <span key={f}>{cell(f, set)}</span>)}
          </button>,
        );
      } else if (isCur && i === en.sets.length && !fix) {
        rows.push(<EditRows key="on" label={`Set ${i + 1}`} x={xx} v={r.draft} cls="" onChange={setDraft} onSides={() => act((w) => (w.run.draft = toggleSides(xx, w.run.draft)))} />);
      } else {
        const from = last?.sets.length ? last.sets[Math.min(i, last.sets.length - 1)]! : r.draft;
        rows.push(
          <div key={`t${i}`} class="set todo">
            <span>Set {i + 1}</span>
            {fields.map((f) => <span key={f}>{f === 'w' && isCur ? fmt(r.draft.w) : cell(f, from)}</span>)}
          </div>,
        );
      }
    }
    return (
      <div style={{ '--n': fields.length }}>
        <div class="set hd"><span />{fields.map((f) => <span key={f}>{LABEL[f]}</span>)}</div>
        {rows}
      </div>
    );
  };

  const body = (en: Entry, xx: Exercise) => {
    const last = w.last[lastKey(en.exerciseId, en.warmup)];
    const i = w.entries.indexOf(en);
    const after = w.entries[i + 1];
    return (
      <>
        {setRows(en, xx, true)}
        <div class="last">
          <div class="l1">
            <div>
              <span>{last?.sets.length ? 'Last time' : 'First time'}</span>
              <br />
              <b>{last?.sets.length ? summary(xx, last.sets) : 'No numbers yet'}</b>
            </div>
            {last?.next?.dir && <span class="arrow">{last.next.dir === 'up' ? '↑ Go up' : '↓ Go down'}</span>}
          </div>
          {last?.next?.note && <p>{last.next.note}</p>}
          {open === 'cue' && <p class="cu"><b style="font-size:16px">Cues</b> {xx.cues || 'None yet. Add them under Edit.'}</p>}
          <div class="acts">
            <button type="button" onClick={tap(() => setOpen(open === 'cue' ? '' : 'cue'))}>{open === 'cue' ? 'Hide cues' : 'Cues'}</button>
            <button type="button" onClick={tap(() => setOpen(open === 'ed' ? '' : 'ed'))}>{open === 'ed' ? 'Close' : 'Edit'}</button>
          </div>
          {open === 'ed' && <EditPanel w={w} en={en} x={xx} ctx={ctx} after={after} />}
        </div>
      </>
    );
  };

  const one = (en: Entry) => {
    const xx = ctx.ex(en.exerciseId);
    const now = en.id === r.cur;
    const full = isFull(en);
    const small = now && r.small;
    const sub = small
      ? <small>Set {en.sets.length + 1} of {en.planned}: {valueText(xx, r.draft)}{xx.sides ? ' each side' : ''}</small>
      : full && peek === en.id ? <small>{en.skipped ? 'Skipped' : summaryOf(en)}</small>
      : xx.sides && !full ? <small>Each side</small> : null;
    return (
      <div key={en.id} class={`ex${now ? ' now' : ''}${full ? ' fin1' : ''}`} data-ex={en.id}>
        <div class="row">
          <button type="button" class="nm" onClick={tap(() => (full ? setPeek(peek === en.id ? '' : en.id) : act((w, c, t) => goTo(w, c, en.id, t))))}>
            {now && !full && (
              <svg class={`chev${small ? ' up' : ''}`} viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7" /></svg>
            )}
            {en.name}
            {sub}
          </button>
          {!full && <span class="t">{!now && en.sets.length ? `${en.sets.length} of ${en.planned} done` : `${minutes(entrySecondsLeft(w, ctx, en))} min`}</span>}
          {full ? (en.skipped ? <span class="skp">Skipped</span> : CK) : <Grip ids={[en.id]} label={en.name} />}
        </div>
        {now && !small && !full && body(en, xx)}
        {full && peek === en.id && peeked(en, xx)}
      </div>
    );
  };

  const peeked = (en: Entry, xx: Exercise) => (
    <>
      {setRows(en, xx, false)}
      {en.skipped && (
        <div class="acts" style="padding:0 14px">
          <button type="button" onClick={tap(() => act((w, c, t) => setSkipped(w, c, en.id, false, t)))}>Bring it back</button>
        </div>
      )}
      {!en.skipped && (
        <div class="acts" style="padding:0 14px">
          <button type="button" onClick={tap(() => act((w, c, t) => setPlanned(w, c, en.id, en.planned + 1, t)))}>Add a set</button>
        </div>
      )}
    </>
  );

  // ---------- the list ----------
  const warm = w.entries.filter((x) => x.warmup);
  const warmFolded = warm.length > 0 && warm.every(isFull) && !warm.some((x) => x.id === r.cur);
  const units = [];
  let foldShown = false;
  for (const b of blocksOf(w)) {
    const key = b.map((x) => x.id).join(',');
    if (warmFolded && b.every((x) => x.warmup)) {
      if (!foldShown) {
        foldShown = true;
        units.push(
          <div key="wu" class="unit fin">
            <div class="row">
              <button type="button" class="nm" onClick={tap(() => setWu(!wu))}>
                Warm-up{wu && <small>{warm.map((x) => x.name).join(', ')}</small>}
              </button>
              {CK}
            </div>
          </div>,
        );
      }
      if (!wu) continue;
    }
    if (b.length > 1) {
      const allDone = b.every(isFull);
      const g = b[0]!.group!;
      const gr = w.groupRest[g] ?? 0;
      units.push(
        <div key={key} class={`unit sup${b.some((x) => x.id === r.cur) ? ' has' : ''}`} data-unit={allDone ? undefined : key} data-pairable="no">
          <div class="bar">
            <span>Superset</span>
            {!allDone && (
              <>
                <button type="button" onClick={tap(() => act((w) => setGroupRest(w, g, ({ 0: 30, 30: 60, 60: 90 } as Record<number, number>)[gr] ?? 0)))}>
                  {gr ? `Rest between: ${gr} sec` : 'No rest between'}
                </button>
                <button type="button" onClick={tap(() => act((w) => split(w, g)))}>Split</button>
                <Grip ids={b.map((x) => x.id)} label="superset" />
              </>
            )}
          </div>
          {b.map(one)}
        </div>,
      );
    } else {
      const en = b[0]!;
      const full = isFull(en);
      if (full && en.id !== r.cur) {
        const xx = ctx.ex(en.exerciseId);
        units.push(
          <div key={key} class="unit fin" data-ex={en.id}>
            <div class="row">
              <button type="button" class="nm" onClick={tap(() => setPeek(peek === en.id ? '' : en.id))}>
                {en.name}
                {peek === en.id && <small>{en.skipped ? 'Skipped' : summaryOf(en)}</small>}
              </button>
              {en.skipped ? <span class="skp">Skipped</span> : CK}
            </div>
            {peek === en.id && <div style="background:var(--card)">{peeked(en, xx)}</div>}
          </div>,
        );
      } else {
        units.push(<div key={key} class={`unit${en.id === r.cur ? ' has' : ''}`} data-unit={key}>{one(en)}</div>);
      }
    }
  }

  // ---------- the dock ----------
  const fixEntry = fix && w.entries.find((x) => x.id === fix.entry);
  const nextFor = r.nextFor ? w.entries.find((x) => x.id === r.nextFor) : undefined;
  const assumed = r.assumed ? w.entries.find((x) => x.id === r.assumed!.entry) : undefined;
  const len = x ? workLen(x, r.draft) : 0;
  // Mid-round: an earlier member of the superset is a set ahead, so the round isn't over yet.
  const midRound = !!e?.group && r.phase === 'set' && mates(w, e).some((m) => w.entries.indexOf(m) < w.entries.indexOf(e) && m.sets.length > e.sets.length);
  const dockKey = `${r.phase}|${r.cur}|${fix ? 'fix' : ''}|${len > 0}`;
  if (dock.current.key !== dockKey) dock.current = { key: dockKey, at: Date.now() };
  const lab = e ? `Set ${e.sets.length + 1} of ${e.planned}` : '';

  const strips = (
    <>
      {nextFor && r.phase !== 'end' && (
        <NextStrip en={nextFor} open={noteOpen} setOpen={setNoteOpen} />
      )}
      {assumed && r.phase === 'rest' && (
        <div class="nt">
          <span>Logged when time ran out</span>
          <div><button type="button" class="sg" onClick={tap(() => act((w, c, t) => stillGoing(w, c, t)))}>Still going</button></div>
        </div>
      )}
      {midRound && (
        <div class="nt">
          <span>Superset</span>
          <div><button type="button" class="sg" onClick={tap(() => act((w, c, t) => restNow(w, c, t)))}>Rest now</button></div>
        </div>
      )}
    </>
  );

  let dockBody;
  if (fix && fixEntry) {
    dockBody = (
      <div class="two">
        <button type="button" class="done" onClick={guarded(() => { act((w) => fixSet(w, fix.entry, fix.index, fix.vals)); setFix(null); })}>Save set {fix.index + 1}<span>{fixEntry.name}</span></button>
        <button type="button" class="alt" onClick={tap(() => setFix(null))}>Cancel</button>
      </div>
    );
  } else if (r.phase === 'end' || !e) {
    dockBody = <button type="button" class="done" onClick={tap(() => go({ name: 'finish' }))}>Finish<span>Save to Obsidian</span></button>;
  } else if (r.phase === 'rest' || r.phase === 'ready') {
    dockBody = (
      <div class="ctl">
        <button type="button" onClick={tap(() => act((w, _c, t) => adjust(w, -15, t)))}>−15</button>
        <button type="button" onClick={tap(() => act((w, c, t) => skip(w, c, t)))}>Skip</button>
        <button type="button" onClick={tap(() => act((w, _c, t) => adjust(w, 15, t)))}>+15</button>
      </div>
    );
  } else if (r.phase === 'work' || !len) {
    dockBody = <button type="button" class="done" onClick={guarded(() => act((w, c, t) => done(w, c, t)))}>Done<span>{lab}</span></button>;
  } else {
    dockBody = (
      <div class="two">
        <button type="button" class="done" onClick={guarded(() => act((w, c, t) => start(w, c, t)))}>Start<span>{lab}</span></button>
        {!x!.fields.includes('t') && <button type="button" class="alt" onClick={guarded(() => act((w, c, t) => done(w, c, t)))}>Done</button>}
      </div>
    );
  }

  const exercises = s.data.exercises.filter((x) => !x.archived).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <Header w={w} ctx={ctx} wake={wake} />
      <TopClock w={w} ctx={ctx} />
      <div id="list" ref={list}>
        {units}
        <div class="unit add">
          <select
            aria-label="Add an exercise"
            value=""
            onChange={(ev) => {
              const v = ev.currentTarget.value;
              ev.currentTarget.value = '';
              let xid = v;
              if (v === '+') {
                const name = window.prompt('Name of the new exercise')?.trim();
                if (!name) return;
                const nx = newExercise(id(), name, s.data.settings);
                putExercise(nx);
                xid = nx.id;
              }
              act((w, c, t) => addEntry(w, c, { id: id(), exerciseId: xid, name: c.ex(xid).name, planned: 3, sets: [] }, lastFor(xid), t));
            }}
          >
            <option value="">+ Add an exercise</option>
            <option value="+">New exercise…</option>
            {exercises.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}
          </select>
        </div>
        <div class="tail">
          <button type="button" class="lk" onClick={tap(() => go({ name: 'home' }))}>Home</button>
          {r.phase !== 'end' && <button type="button" class="lk" onClick={tap(() => go({ name: 'finish' }))}>Finish early</button>}
        </div>
      </div>
      <div id="dock">
        {!fix && strips}
        {dockBody}
      </div>
    </>
  );
}

// ---------- pieces ----------

const fmt = (n: number | undefined) => (n === undefined ? '–' : String(Math.round(n * 10) / 10));
function cell(f: Field, v: Values): string {
  const rt = f === 'w' ? undefined : v.right?.[f as 'r'];
  return rt !== undefined && rt !== v[f] ? `L${fmt(v[f])}/R${fmt(rt)}` : fmt(v[f]);
}

function withValue(v: Values, f: Field, n: number, right?: boolean): Values {
  const out = structuredClone(v);
  if (right) out.right = { ...out.right, [f]: n };
  else out[f] = n;
  return out;
}

/** Sides that differ get a second row for the right side; weight is shared. */
function toggleSides(x: Exercise, v: Values): Values {
  const out = structuredClone(v);
  if (out.right) delete out.right;
  else {
    const rt: Values['right'] = {};
    for (const f of x.fields) if (f !== 'w') rt[f as 'r'] = v[f] ?? 0;
    out.right = rt;
  }
  return out;
}

/** The row being typed in: − / + and the numbers; a Right row when the sides differ. */
function EditRows({ label, x, v, cls, onChange, onSides }: { label: string; x: Exercise; v: Values; cls: string; onChange: (f: Field, n: number, right?: boolean) => void; onSides: () => void }) {
  const differ = !!v.right;
  const other = x.fields.filter((f) => f !== 'w');
  return (
    <>
      <div class={`set on ${cls}`}>
        <span>{label}{x.sides && <small>{differ ? 'Left' : ''}</small>}</span>
        {x.fields.map((f) => (
          <Stepper key={f} value={v[f] ?? 0} step={STEP[f]} decimals={f === 'w'} label={UNIT[f]} max={f === 'w' ? 2000 : 9999} onChange={(n) => onChange(f, n)} />
        ))}
      </div>
      {differ && (
        <div class={`set on r2 ${cls}`}>
          <span>Right</span>
          {x.fields.map((f) => f === 'w' ? <span key={f} class="same">same</span> : (
            <Stepper key={f} value={v.right?.[f as 'r'] ?? v[f] ?? 0} step={STEP[f]} label={`right ${UNIT[f]}`} onChange={(n) => onChange(f, n, true)} />
          ))}
        </div>
      )}
      {x.sides && other.length > 0 && (
        <div class="acts" style="padding:0 14px;background:#fff">
          <button type="button" onClick={onSides}>{differ ? 'Sides were the same' : 'Sides differed'}</button>
        </div>
      )}
    </>
  );
}

function NextStrip({ en, open, setOpen }: { en: Entry; open: boolean; setOpen: (b: boolean) => void }) {
  const dir = en.next?.dir;
  const set = (d: 'up' | 'down') => act((w) => setNext(w, en.id, { ...en.next, dir: dir === d ? undefined : d }));
  return (
    <>
      <div class="nt">
        <span>{en.name} next time</span>
        <div>
          <button type="button" aria-label="Go down" aria-pressed={dir === 'down'} onClick={() => set('down')}>↓</button>
          <button type="button" aria-label="Go up" aria-pressed={dir === 'up'} onClick={() => set('up')}>↑</button>
          <button type="button" aria-label="Note" aria-pressed={open || !!en.next?.note} onClick={() => setOpen(!open)}>Note</button>
        </div>
      </div>
      {open && (
        <div class="nt">
          <input
            type="text"
            placeholder="A note for next time"
            value={en.next?.note ?? ''}
            enterKeyHint="done"
            onChange={(ev) => act((w) => setNext(w, en.id, { ...en.next, note: ev.currentTarget.value }))}
            onKeyDown={(ev) => ev.key === 'Enter' && ev.currentTarget.blur()}
          />
        </div>
      )}
    </>
  );
}

function Header({ w, ctx, wake }: { w: Workout; ctx: Ctx; wake: WakeStatus }) {
  const now = useNow(1000);
  const left = secondsLeft(w, ctx, now);
  const [why, setWhy] = useState(false);
  const bad = wake === 'unsupported' || wake === 'failed' || wake === 'released';
  return (
    <>
      <header>
        <span>{w.run.phase === 'end' ? 'All sets done' : `${Math.round(left / 60)} min left`}</span>
        {bad && <button type="button" class="warn" onClick={() => setWhy(!why)}>Screen may lock</button>}
        <span>Done at {time(now + left * 1000)}</span>
      </header>
      {why && (
        <div class="err" style="margin:0 8px 7px">
          This phone won't keep the screen on for the app{wake === 'failed' ? ' (Low Power Mode can cause this)' : ''}. While you train, set Settings › Display &amp; Brightness › Auto-Lock to Never, or tap the screen during long rests.
        </div>
      )}
    </>
  );
}

function TopClock({ w, ctx }: { w: Workout; ctx: Ctx }) {
  const now = useNow(200);
  const r = w.run;
  const e = current(w);
  const x = e && ctx.ex(e.exerciseId);
  const warned = useRef(0);
  const lastSide = useRef('');
  let cls = '';
  let fill = 0;
  let inner = null;
  if ((r.phase === 'rest' || r.phase === 'ready') && e && x) {
    const left = ((r.endsAt ?? now) - now) / 1000;
    fill = Math.max(0, Math.min(1, left / (r.len || 1)));
    cls = `clock${left <= 10 ? ' soon' : ''}`;
    if (r.phase === 'rest' && left <= 10 && left > 0 && warned.current !== r.endsAt) {
      warned.current = r.endsAt ?? 0;
      if (soundOn && left > 8) void beep('warn');
    }
    inner = (
      <>
        <div class="big" role="timer">{clk(left)}</div>
        <div class="nx">
          {r.phase === 'rest'
            ? <>Next: {e.name}, set {e.sets.length + 1}{x.sides ? ', each side' : ''}<b>{valueText(x, r.draft)}</b></>
            : <>Get into position<b>{e.name}</b></>}
        </div>
      </>
    );
  } else if (r.phase === 'work' && e && x) {
    const elapsed = (now - r.since) / 1000;
    const left = ((r.endsAt ?? now) - now) / 1000;
    fill = Math.max(0, Math.min(1, left / (r.len || 1)));
    cls = `wk${now - r.since < 1800 ? ' go' : ''}`;
    let label = 'Time left';
    let shown = clk(left);
    if (left < 0) {
      label = 'Over time';
      shown = `+${clk(-left)}`;
    } else if (x.sides && r.credit === undefined) {
      const sd = sideAt(x, r.draft, elapsed);
      label = sd.side === 'switch' ? 'Switch sides' : `Side ${sd.side} of 2`;
      shown = clk(sd.left);
      // A beep when it's time to switch, and when side 2 starts, so the phone can stay on the bench.
      const key = `${r.since}|${sd.side}`;
      if (lastSide.current !== key) {
        if (lastSide.current.startsWith(`${r.since}|`) && soundOn) void beep(sd.side === 'switch' ? 'warn' : 'go');
        lastSide.current = key;
      }
    }
    inner = <div class="sc"><small>{label}</small><b role="timer">{shown}</b></div>;
  } else if (r.phase === 'over') {
    cls = 'over';
    inner = <div class="sc"><small>Rest over</small><b>{clk((now - (r.endsAt ?? now)) / 1000)}</b></div>;
  } else if (r.phase === 'set' && e && x) {
    const len = workLen(x, r.draft);
    if (len) inner = <div class="sc"><small>{x.sides ? 'Each side' : 'Set time'}</small><b>{clk(x.fields.includes('t') ? r.draft.t ?? 0 : x.setSec)}</b></div>;
  }
  return (
    <div id="top" class={cls} style={inner ? undefined : 'display:none'}>
      <div id="fill" style={{ transform: `scaleX(${fill})` }} />
      <div id="clk" class="in">{inner}</div>
    </div>
  );
}

/** Edit, under the current exercise: everything about it, without leaving the workout. */
function EditPanel({ w, en, x, ctx, after }: { w: Workout; en: Entry; x: Exercise; ctx: Ctx; after?: Entry }) {
  const s = useStore();
  const set = (patch: Partial<Exercise>) => putExercise({ ...x, ...patch });
  const timed = x.fields.includes('t') || x.setSec > 0;
  const usual = paceSuggestion(x, ctx.pace?.(x.id));
  const others = w.entries.filter((o) => o.id !== en.id && !isFull(o));
  const alts = x.alternatives.map((a) => s.data.exercises.find((q) => q.id === a)).filter((q): q is Exercise => !!q && !q.archived);
  const all = s.data.exercises.filter((q) => !q.archived && q.id !== x.id && !x.alternatives.includes(q.id)).sort((a, b) => a.name.localeCompare(b.name));
  const toggleField = (f: Field) => {
    const has = x.fields.includes(f);
    const fields = (['w', 'r', 't', 'd'] as Field[]).filter((k) => (k === f ? !has : x.fields.includes(k)));
    if (!fields.length) return;
    set({ fields, ...(f === 't' && !has && { autoRest: true }) });
  };
  return (
    <div class="ed">
      <span>Sides</span>
      <button type="button" aria-pressed={x.sides} onClick={() => set({ sides: !x.sides })}>{x.sides ? 'Each side' : 'Together'}</button>
      <span>Sets</span>
      <Stepper value={en.planned} step={1} min={1} max={20} label="sets" onChange={(n) => act((w, c, t) => setPlanned(w, c, en.id, n, t))} />
      {!x.fields.includes('t') && (
        <>
          <span>Time per {x.sides ? 'side' : 'set'}</span>
          <Stepper value={x.setSec} step={5} max={900} label="set time" show={(n) => secText(n)} onChange={(n) => set({ setSec: n })} />
          {usual !== undefined && (
            <span class="hint">Your sets usually take {usual} sec. <button type="button" class="lk" onClick={() => set({ setSec: usual })}>Use {usual} sec</button></span>
          )}
        </>
      )}
      {timed && (
        <>
          <span>When time runs out</span>
          <button type="button" onClick={() => set({ autoRest: !x.autoRest })}>{x.autoRest ? 'Start rest' : 'Wait for me'}</button>
          <span>Get ready</span>
          <Stepper value={x.readySec} step={5} max={60} label="get-ready time" show={(n) => secText(n)} onChange={(n) => set({ readySec: n })} />
        </>
      )}
      <span>Rest</span>
      <Stepper value={x.restSec} step={15} max={900} label="rest" show={(n) => (n ? clk(n) : 'None')} onChange={(n) => set({ restSec: n })} />
      <span class="tot">Whole exercise</span>
      <b class="tot">about {minutes(exerciseSeconds(ctx, x, en.planned, w.run.draft))} min</b>
      {!en.group && after && !isFull(after) && (
        <>
          <span>Superset with {after.name}</span>
          <button type="button" onClick={() => act((w) => pair(w, after.id, en.id))}>Pair</button>
        </>
      )}
      {en.group ? (
        <>
          <span>In a superset</span>
          <button type="button" onClick={() => act((w) => split(w, en.group!))}>Split</button>
        </>
      ) : (
        others.length > 0 && (
          <>
            <span>Superset with another</span>
            <select aria-label="Superset with" value="" onChange={(ev) => { const v = ev.currentTarget.value; if (v) act((w) => pair(w, v, en.id)); }}>
              <option value="">Choose…</option>
              {others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </>
        )
      )}
      <span>Move</span>
      <div class="tg">
        <button type="button" aria-label="Move up" onClick={() => act((w) => nudge(w, en.id, -1))}>↑</button>
        <button type="button" aria-label="Move down" onClick={() => act((w) => nudge(w, en.id, 1))}>↓</button>
      </div>
      <span>Swap for</span>
      <select aria-label="Swap for" value="" onChange={(ev) => {
        const v = ev.currentTarget.value;
        const q = s.data.exercises.find((z) => z.id === v);
        if (q) act((w, c, t) => swap(w, c, en.id, q, lastFor(q.id, en.warmup), id(), t));
      }}>
        <option value="">Choose…</option>
        {alts.length > 0 && <optgroup label="Alternatives">{alts.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}</optgroup>}
        <optgroup label="All exercises">{all.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}</optgroup>
      </select>
      <span>Today</span>
      <div class="tg">
        <button type="button" onClick={() => act((w, c, t) => setSkipped(w, c, en.id, true, t))}>Skip</button>
        <button type="button" class="dg" onClick={() => act((w, c, t) => removeEntry(w, c, en.id, t))}>Remove</button>
      </div>
      <span class="full" style="margin-top:6px">Tracks</span>
      <div class="tg full" style="justify-content:flex-start">
        {(['w', 'r', 't', 'd'] as Field[]).map((f) => (
          <button type="button" key={f} aria-pressed={x.fields.includes(f)} onClick={() => toggleField(f)}>{{ w: 'Weight', r: 'Reps', t: 'Time', d: 'Distance' }[f]}</button>
        ))}
      </div>
      <span class="full" style="margin-top:6px">Cues</span>
      <textarea class="full" value={x.cues} placeholder="What to remember" onChange={(ev) => set({ cues: ev.currentTarget.value.trim() })} />
    </div>
  );
}

