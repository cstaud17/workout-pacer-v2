// The workout screen: the quiet line, the timer band, the list of exercises with the current one as a sheet, the dock.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { minutes, newExercise, paceSuggestion } from '../core/plan';
import type { Entry, Exercise, Field, Values, Workout } from '../core/types';
import {
  addEntry, adjust, blocksOf, current, done, entrySecondsLeft, exerciseSeconds, fixSet, foldSet, go as goTo, isFull, lastKey, mates, move, nudge,
  pair, removeEntry, restNow, secondsLeft, setGroupRest, setNext, setPlanned, setSkipped, setWarmup, sideAt, skip, split, start, stillGoing, swap,
  SWITCH_SEC, undoLog, workLen, type Ctx, type Undo,
} from '../core/workout';
import { act, active, ctx as getCtx, discardActive, go, id, lastFor, onEvents, putExercise, tick, useStore } from '../store';
import { ask } from './ask';
import { beep, unlockSound, useWakeLock, type WakeStatus } from './device';
import { dragList } from './drag';
import { clk, clkOr, lastText, plural, STEP, summary, time, UNIT, valueText } from './format';
import { HoldButton } from './hold';
import { Stepper } from './num';

/** Open (pointing down) or folded (pointing right). */
export const Chev = ({ folded }: { folded?: boolean }) => (
  <svg class={`cv${folded ? ' up' : ''}`} viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8l8 8 8-8" /></svg>
);
const CK = (
  <svg class="ck" viewBox="0 0 24 24" role="img" aria-label="Done">
    <path d="M5 12.5l4.6 4.6L19 7.4" />
  </svg>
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
/** How long a logged set shows on the button and its row before the screen moves on. */
const LOGGED_MS = 900;
/** How long Undo stays after a set is logged. */
const UNDO_MS = 6000;

/** A set just logged: the workout as it looked with that set in place, shown until the screen moves on. */
interface Logged { w: Workout; entry: string; index: number }

export function WorkoutScreen() {
  const s = useStore();
  const w = s.data.workouts.find((x) => x.status === 'active');
  const ctx = useMemo(() => getCtx(), [s.data.exercises, s.data.workouts]);
  const wake = useWakeLock(!!w);

  useEffect(() => {
    // The timer bar catches the end of a clock on the second; this is only the safety net.
    const t = setInterval(tick, 1000);
    // Sound needs a finished tap, which a press and hold is not until the finger lifts.
    document.addEventListener('pointerup', unlockSound);
    const vis = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('pageshow', vis);
    const off = onEvents((ev) => {
      if (document.visibilityState !== 'visible') return;
      const last = ev.at(-1);
      if (last) {
        if (getStateSound()) void beep(last === 'go' ? 'go' : 'end');
        document.body.classList.remove('flash');
        void document.body.offsetWidth;
        document.body.classList.add('flash');
        setTimeout(() => document.body.classList.remove('flash'), 2600);
      }
    });
    return () => {
      clearInterval(t);
      document.removeEventListener('pointerup', unlockSound);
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

  const [logged, setLogged] = useState<Logged | null>(null);
  const [undo, setUndo] = useState<(Undo & { text: string }) | null>(null);
  const [armed, setArmed] = useState('');
  useEffect(() => {
    if (!logged) return;
    const t = setTimeout(() => setLogged(null), LOGGED_MS);
    return () => clearTimeout(t);
  }, [logged]);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [undo]);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(''), 3000);
    return () => clearTimeout(t);
  }, [armed]);

  // The list shows `v`: the workout, except just after a set was logged, when it holds still to show it.
  const v = logged?.w ?? w;
  const vr = v.run;

  // A new current exercise closes the Cues and Edit of the last one.
  const prevCur = useRef(r.cur);
  if (prevCur.current !== r.cur) {
    prevCur.current = r.cur;
    if (open) setOpen('');
    if (noteOpen) setNoteOpen(false);
  }
  if (fix && !w.entries.some((x) => x.id === fix.entry)) setFix(null);

  // Press and hold a row to reorder, pair, or move it in or out of the warm-up.
  useEffect(() => {
    if (!list.current) return;
    const find = (i: string) => latest.current.entries.find((x) => x.id === i);
    return dragList(list.current, {
      names: (ids) => ids.map((i) => find(i)?.name ?? '').join(' + '),
      hint: (ids, to) => dropHint(find(ids[0]!), find('pair' in to ? to.pair : to.target), 'pair' in to),
      drop: (ids, to) => act((w) => ('pair' in to ? pair(w, ids[0]!, to.pair) : move(w, ids, to.target, to.after))),
    });
  }, []);

  // Keep the current exercise in view when it changes.
  const showKey = `${vr.cur}|${vr.phase}|${vr.small}|${vr.smallSet}|${open}|${!!logged}`;
  useLayoutEffect(() => {
    const l = list.current;
    const n = l?.querySelector<HTMLElement>('.now');
    if (!l || !n || document.body.classList.contains('typing')) return;
    const a = n.getBoundingClientRect(), b = l.getBoundingClientRect();
    if (a.top >= b.top && a.bottom <= b.bottom) return;
    // The bracket's own line stays in view above the first exercise of a superset.
    const bar = n.closest('.sup') ? 52 : 0;
    l.scrollTop += Math.min(a.top - b.top - bar, Math.max(a.bottom - b.bottom + 8, a.top - b.top - 60));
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

  /** Done: logs the set, shows it on the button and its row, and offers Undo for a few seconds. */
  const logSet = () => {
    const before = active();
    const cur = before && current(before);
    if (!before || !cur) return;
    act((w, c, t) => done(w, c, t));
    const set = active()?.entries.find((x) => x.id === cur.id)?.sets[cur.sets.length];
    if (!set) return;
    const shown = structuredClone(before);
    const en = shown.entries.find((x) => x.id === cur.id)!;
    en.sets.push(set);
    setLogged({ w: shown, entry: cur.id, index: cur.sets.length });
    setUndo({ entry: cur.id, at: set.at, run: structuredClone(before.run), text: `${cur.name}, ${valueText(ctx.ex(cur.exerciseId), set)}` });
  };
  const undoSet = () => {
    if (undo) act((w, c, t) => undoLog(w, c, undo, t));
    setUndo(null);
    setLogged(null);
  };
  /** Another exercise becomes current. While a set clock runs that would stop it, so it takes a second tap. */
  const switchTo = (to: string) => {
    if (to !== r.cur && (r.phase === 'work' || r.phase === 'ready') && armed !== to) return setArmed(to);
    setArmed('');
    act((w, c, t) => goTo(w, c, to, t));
  };

  const setDraft = (f: Field, v: number, right = false) =>
    act((w) => {
      const d = w.run.draft;
      if (right) d.right = { ...d.right, [f]: v };
      else d[f] = v;
    });

  // ---------- one exercise ----------
  const lastOf = (en: Entry) => v.last[lastKey(en.exerciseId, en.warmup)];
  const lastSet = (en: Entry, i: number) => {
    const sets = lastOf(en)?.sets;
    return sets?.length ? lastText(ctx.ex(en.exerciseId), sets[Math.min(i, sets.length - 1)]!) : '';
  };

  /** The sets as a table, last time beside today. The current one, or the one being fixed, opens for typing. */
  const setRows = (en: Entry, xx: Exercise, isCur: boolean) => {
    const rows = [];
    for (let i = 0; i < (isCur ? en.planned : en.sets.length); i++) {
      const set = en.sets[i];
      const last = lastSet(en, i);
      const was = <span class="was">{last || '–'}</span>;
      if (fix && fix.entry === en.id && fix.index === i) {
        rows.push(<OpenSet key={`f${i}`} n={i + 1} last={last} x={xx} v={fix.vals} onChange={(f, n, rt) => setFix({ ...fix, vals: withValue(fix.vals, f, n, rt) })} onSides={() => setFix({ ...fix, vals: toggleSides(xx, fix.vals) })} />);
      } else if (set) {
        rows.push(
          <button type="button" key={`d${i}`} class={`set ok${logged?.entry === en.id && logged.index === i ? ' just' : ''}`} aria-label={`Fix set ${i + 1}`} onClick={tap(() => setFix({ entry: en.id, index: i, vals: structuredClone({ w: set.w, r: set.r, t: set.t, d: set.d, ...(set.right && { right: set.right }) }) }))}>
            <span>{i + 1}</span>{was}<b>{valueText(xx, set)}{set.assumed && <small>by clock</small>}</b>{CK}
          </button>,
        );
      } else if (i === en.sets.length && !fix && !logged) {
        rows.push(vr.smallSet ? (
          <button type="button" key="on" class="set cs" aria-expanded={false} aria-label={`Open set ${i + 1}`} onClick={tap(() => act(foldSet))}>
            <span>{i + 1}</span>{was}<b>{valueText(xx, vr.draft)}</b><Chev folded />
          </button>
        ) : (
          <OpenSet key="on" n={i + 1} last={last} x={xx} v={vr.draft} onFold={tap(() => act(foldSet))} onChange={setDraft} onSides={() => act((w) => (w.run.draft = toggleSides(xx, w.run.draft)))} />
        ));
      } else {
        rows.push(<div key={`t${i}`} class="set todo"><span>{i + 1}</span>{was}</div>);
      }
    }
    return rows;
  };

  /** The current exercise: a sheet across the page. Next time's arrow and note sit right under its name. */
  const sheet = (en: Entry, xx: Exercise) => {
    const next = lastOf(en)?.next;
    const after = v.entries[v.entries.indexOf(en) + 1];
    return (
      <>
        <div class="row hd" data-grip={en.id}>
          <button type="button" class={`nm${en.name.length > 24 ? ' long' : ''}`} aria-expanded={true} onClick={tap(() => switchTo(en.id))}><Chev /><span>{en.name}{xx.sides && <> <small>each side</small></>}</span></button>
          <button type="button" class="lk" aria-expanded={open === 'cue'} onClick={tap(() => setOpen(open === 'cue' ? '' : 'cue'))}>Cues</button>
          <button type="button" class="lk" aria-expanded={open === 'ed'} onClick={tap(() => setOpen(open === 'ed' ? '' : 'ed'))}>Edit</button>
        </div>
        {(next?.dir || next?.note) && <p class="tip">{[next.dir && (next.dir === 'up' ? '↑ Go up' : '↓ Go down'), next.note].filter(Boolean).join('. ')}</p>}
        {open === 'cue' && <p class="cue">{xx.cues || 'No cues yet. Add them under Edit.'}</p>}
        {open === 'ed' && <EditPanel w={w} en={en} x={xx} ctx={ctx} after={after && !!after.warmup === !!en.warmup ? after : undefined} />}
        <div class="set head"><span>Set</span><span>{lastOf(en)?.sets.length ? 'Last time' : 'First time'}</span><span>Today</span></div>
        {setRows(en, xx, true)}
      </>
    );
  };

  /** Done or skipped: only its name, until tapped. In the opened warm-up its sets are summed up beside it. */
  const finished = (en: Entry, inWarmup = false) => {
    const xx = ctx.ex(en.exerciseId);
    const on = peek === en.id;
    return (
      <div key={en.id} class={`ex fin${inWarmup ? ' in' : ''}`} data-ex={en.id}>
        <div class="row">
          <button type="button" class="nm" aria-expanded={on} onClick={tap(() => { setPeek(on ? '' : en.id); setFix(null); })}>
            <span class="n">{en.name}</span>
            {en.skipped ? <span class="t">Skipped</span> : inWarmup ? <span class="t">{summary(xx, en.sets)}</span> : CK}
          </button>
        </div>
        {on && (
          <div class="peek">
            {setRows(en, xx, false)}
            <div class="acts">
              {en.skipped
                ? <button type="button" class="lk" onClick={tap(() => act((w, c, t) => setSkipped(w, c, en.id, false, t)))}>Bring it back</button>
                : <button type="button" class="lk" onClick={tap(() => act((w, c, t) => setPlanned(w, c, en.id, en.planned + 1, t)))}>Add a set</button>}
            </div>
          </div>
        )}
      </div>
    );
  };

  const one = (en: Entry) => {
    const xx = ctx.ex(en.exerciseId);
    const now = en.id === vr.cur;
    const just = logged?.entry === en.id;
    if (isFull(en) && !just) return finished(en);
    const mins = `${minutes(entrySecondsLeft(v, ctx, en))} min`;
    if (now && !vr.small) return <div key={en.id} class="ex now" data-ex={en.id}>{sheet(en, xx)}</div>;
    if (now) {
      const dir = lastOf(en)?.next?.dir;
      return (
        <div key={en.id} class="ex now mini" data-ex={en.id}>
          <div class="row" data-grip={en.id}>
            <button type="button" class="nm" aria-expanded={false} onClick={tap(() => switchTo(en.id))}>
              <Chev folded />
              <span class="n">
                {en.name}
                <small>{just ? `Set ${en.sets.length} logged` : `Set ${en.sets.length + 1} of ${en.planned}, ${valueText(xx, vr.draft)}${xx.sides ? ' each side' : ''}${dir ? (dir === 'up' ? ' ↑' : ' ↓') : ''}`}</small>
              </span>
              <span class="t">{mins}</span>
            </button>
          </div>
        </div>
      );
    }
    return (
      <div key={en.id} class="ex" data-ex={en.id}>
        <div class="row" data-grip={en.id}>
          <button type="button" class="nm" onClick={tap(() => switchTo(en.id))}>
            <span class="n">{en.name}{armed === en.id && <small class="arm">A timer is running. Tap again to switch.</small>}</span>
            <span class="t">{en.sets.length ? `${en.sets.length} of ${en.planned} done, ` : ''}{mins}</span>
          </button>
        </div>
      </div>
    );
  };

  // ---------- the list ----------
  const warm = v.entries.filter((x) => x.warmup);
  const warmFolded = warm.length > 0 && warm.every(isFull) && !warm.some((x) => x.id === vr.cur);
  const units = [];
  if (warmFolded) {
    units.push(
      <div key="wu" class="unit">
        <div class="ex fin">
          <div class="row">
            <button type="button" class="nm" aria-expanded={wu} onClick={tap(() => setWu(!wu))}>
              <span class="n">Warm-Up</span>
              {warm.every((x) => x.skipped) ? <span class="t">Skipped</span> : CK}
            </button>
          </div>
        </div>
        {wu && warm.map((x) => finished(x, true))}
      </div>,
    );
  }
  let label = '';
  for (const b of blocksOf(v)) {
    if (warmFolded && b[0]!.warmup) continue;
    // The two groups are named while the warm-up is still open, so it's clear where a drag lands.
    if (warm.length > 0 && !warmFolded) {
      const l = b[0]!.warmup ? 'Warm-Up' : 'Exercises';
      if (l !== label) units.push(<h2 key={l}>{l}</h2>);
      label = l;
    }
    const key = b.map((x) => x.id).join(',');
    if (b.length > 1 && !b.every((x) => isFull(x) && x.id !== logged?.entry)) {
      const g = b[0]!.group!;
      const gr = v.groupRest[g] ?? 0;
      units.push(
        <div key={key} class="unit sup" data-unit={key}>
          <div class="bar" data-grip={key}>
            <span>Superset</span>
            <button type="button" class="lk" onClick={tap(() => act((w) => setGroupRest(w, g, ({ 0: 30, 30: 60, 60: 90 } as Record<number, number>)[gr] ?? 0)))}>
              {gr ? `Rest between: ${clk(gr)}` : 'No rest between'}
            </button>
            <button type="button" class="lk" onClick={tap(() => act((w) => split(w, g)))}>Split</button>
          </div>
          {b.map(one)}
        </div>,
      );
    } else {
      // A finished superset needs no bracket: its exercises are only checkmarks.
      for (const en of b) units.push(<div key={en.id} class={`unit${en.id === vr.cur ? ' has' : ''}`} data-unit={isFull(en) ? undefined : en.id}>{one(en)}</div>);
    }
  }

  // ---------- the dock ----------
  const fixEntry = fix && w.entries.find((x) => x.id === fix.entry);
  const nextFor = r.nextFor ? w.entries.find((x) => x.id === r.nextFor) : undefined;
  const assumed = r.assumed ? w.entries.find((x) => x.id === r.assumed!.entry) : undefined;
  const len = x ? workLen(x, r.draft) : 0;
  // Mid-round: an earlier member of the superset is a set ahead, so the round isn't over yet.
  const midRound = !!e?.group && r.phase === 'set' && mates(w, e).some((m) => w.entries.indexOf(m) < w.entries.indexOf(e) && m.sets.length > e.sets.length);
  const dockKey = `${r.phase}|${r.cur}|${fix ? 'fix' : ''}|${len > 0}|${!!logged}`;
  if (dock.current.key !== dockKey) dock.current = { key: dockKey, at: Date.now() };
  const lab = e ? `Set ${e.sets.length + 1} of ${e.planned}` : '';

  const strips = (
    <>
      {undo && (
        <div class="nt">
          <span>Logged {undo.text}</span>
          <button type="button" class="btn" onClick={undoSet}>Undo</button>
        </div>
      )}
      {!logged && nextFor && r.phase !== 'end' && (
        <NextStrip en={nextFor} open={noteOpen} setOpen={setNoteOpen} />
      )}
      {assumed && r.phase === 'rest' && (
        <div class="nt">
          <span>Time ran out. Logged {assumed.name}, {valueText(ctx.ex(assumed.exerciseId), assumed.sets[r.assumed!.index] ?? {}).replace(/ /g, '\u00a0')}</span>
          <button type="button" class="btn" onClick={tap(() => act((w, c, t) => stillGoing(w, c, t)))}>Still going</button>
        </div>
      )}
      {!logged && midRound && (
        <div class="nt">
          <span>Superset</span>
          <button type="button" class="btn" onClick={tap(() => act((w, c, t) => restNow(w, c, t)))}>Rest now</button>
        </div>
      )}
    </>
  );

  // Keyed by what it would do, so a press held while the screen changes never carries over to a new button.
  const act1 = `${dockKey}|${e?.sets.length ?? 0}`;
  let dockBody;
  if (logged) {
    dockBody = <div class="done logged" role="status">{CK}Set {logged.index + 1} logged</div>;
  } else if (fix && fixEntry) {
    dockBody = (
      <div class="two">
        <button type="button" class="done stack" onClick={guarded(() => { act((w) => fixSet(w, fix.entry, fix.index, fix.vals)); setFix(null); })}>Save set {fix.index + 1}<span>{fixEntry.name}</span></button>
        <button type="button" class="alt" onClick={tap(() => setFix(null))}>Cancel</button>
      </div>
    );
  } else if (r.phase === 'end' || !e) {
    dockBody = <HoldButton key={act1} class="done" sub="All sets done" hint="Hold to finish" onHold={() => go({ name: 'finish' })}>Finish</HoldButton>;
  } else if (r.phase === 'rest' || r.phase === 'ready') {
    dockBody = (
      <div class="tri">
        <button type="button" onClick={guarded(() => act((w, _c, t) => adjust(w, -15, t)))}>−15</button>
        <HoldButton key={act1} hint="Hold" onHold={() => act((w, c, t) => skip(w, c, t))}>Skip</HoldButton>
        <button type="button" onClick={guarded(() => act((w, _c, t) => adjust(w, 15, t)))}>+15</button>
      </div>
    );
  } else if (r.phase === 'work' || !len) {
    dockBody = <HoldButton key={act1} class="done" sub={lab} hint="Hold to log" onHold={logSet}>Done</HoldButton>;
  } else {
    dockBody = <HoldButton key={act1} class="done" sub={lab} hint="Hold to start" onHold={() => act((w, c, t) => start(w, c, t))}>Start</HoldButton>;
  }

  const discard = () => {
    const n = w.entries.reduce((t, x) => t + x.sets.length, 0);
    ask({
      title: 'Discard this workout?',
      text: [n ? `${plural(n, 'logged set')} will be gone for good. Nothing is saved or sent to Obsidian.` : 'Nothing is saved or sent to Obsidian.'],
      yes: 'Discard workout',
      no: 'Keep going',
      onYes: discardActive,
    });
  };

  const exercises = s.data.exercises.filter((x) => !x.archived).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <Header w={w} ctx={ctx} wake={wake} />
      <TopClock w={w} ctx={ctx} />
      <div id="list" ref={list} class={`${logged ? 'still' : ''}${v.run.small ? ' tight' : ''}`}>
        {units}
        <div class="add">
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
          <button type="button" class="lk" onClick={discard}>Discard workout</button>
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

/** What a drop changes besides the order. */
function dropHint(from: Entry | undefined, to: Entry | undefined, pairs: boolean): string {
  if (!from || !to) return '';
  const warm = !!from.warmup === !!to.warmup ? '' : to.warmup ? 'Joins the warm-up' : 'Leaves the warm-up';
  return [pairs && `Superset with ${to.name}`, warm].filter(Boolean).join('. ');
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

/** The set being done or fixed: its last time, then − / + and the numbers. Sides that differ get a value each; weight is shared. */
function OpenSet({ n, last, x, v, onFold, onChange, onSides }: { n: number; last: string; x: Exercise; v: Values; onFold?: () => void; onChange: (f: Field, n: number, right?: boolean) => void; onSides: () => void }) {
  const differ = !!v.right;
  const others = x.fields.filter((f) => f !== 'w');
  const cell = (f: Field, right = false) => (
    <Stepper
      key={`${f}${right}`} value={(right ? v.right?.[f as 'r'] : undefined) ?? v[f] ?? 0} step={STEP[f]} decimals={f === 'w'} max={f === 'w' ? 2000 : 9999}
      label={right ? `right ${UNIT[f]}` : UNIT[f]} under={differ && f !== 'w' ? `${UNIT[f]}, ${right ? 'right' : 'left'}` : UNIT[f]} onChange={(k) => onChange(f, k, right || undefined)}
    />
  );
  const cells = [...x.fields.map((f) => cell(f)), ...(differ ? [x.fields.length === 2 && others.length === 1 && <span key="gap" />, ...others.map((f) => cell(f, true))] : [])].filter(Boolean);
  const head = <><b>Set {n}</b>{onFold && <Chev />}<span>{last ? `Last time ${last}` : 'First time'}</span></>;
  return (
    <div class="on">
      {onFold ? <button type="button" class="sh" aria-expanded={true} onClick={onFold}>{head}</button> : <div class="sh">{head}</div>}
      <div class={`st${cells.length > 1 ? ' two2' : ''}`}>{cells}</div>
      {x.sides && others.length > 0 && <button type="button" class="lk sd" onClick={onSides}>{differ ? 'Sides were the same' : 'Sides differed'}</button>}
    </div>
  );
}

function NextStrip({ en, open, setOpen }: { en: Entry; open: boolean; setOpen: (b: boolean) => void }) {
  const dir = en.next?.dir;
  const set = (d: 'up' | 'down') => act((w) => setNext(w, en.id, { ...en.next, dir: dir === d ? undefined : d }));
  return (
    <>
      <div class="nt">
        <span>{en.name} next time</span>
        <button type="button" class="ar" aria-label="Go down" aria-pressed={dir === 'down'} onClick={() => set('down')}>↓</button>
        <button type="button" class="ar" aria-label="Go up" aria-pressed={dir === 'up'} onClick={() => set('up')}>↑</button>
        <button type="button" class="ar nb" aria-label="Note" aria-pressed={open || !!en.next?.note} onClick={() => setOpen(!open)}>Note</button>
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
        <div class="err" >
          This phone won't keep the screen on for the app{wake === 'failed' ? ' (Low Power Mode can cause this)' : ''}. While you train, set Settings › Display &amp; Brightness › Auto-Lock to Never, or tap the screen during long rests.
        </div>
      )}
    </>
  );
}

/**
 * Drains the bar from what is left now to empty at `endsAt`, as one animation the phone's compositor runs:
 * smooth, with no script per frame. It is set again from the real time whenever it could have drifted
 * (the screen was locked, the app was away), because `endsAt` is the truth, not the animation.
 */
function useDrain(endsAt: number | undefined, lenSec: number) {
  const el = useRef<HTMLDivElement>(null);
  const anim = useRef<Animation | undefined>(undefined);
  const from = useRef(0);
  const sync = () => {
    anim.current?.cancel();
    anim.current = undefined;
    const left = endsAt === undefined ? 0 : endsAt - Date.now();
    if (!el.current || left <= 0 || lenSec <= 0) return;
    from.current = Math.min(1, left / (lenSec * 1000));
    anim.current = el.current.animate([{ transform: `scaleX(${from.current})` }, { transform: 'scaleX(0)' }], { duration: left, easing: 'linear' });
  };
  useLayoutEffect(() => {
    sync();
    return () => anim.current?.cancel();
  }, [endsAt, lenSec]);
  // Once a second, with the numbers: off by more than a quarter second means it paused somewhere.
  useLayoutEffect(() => {
    if (endsAt === undefined || !anim.current) return;
    const p = anim.current.effect?.getComputedTiming().progress ?? 1;
    const shown = from.current * (1 - p) * lenSec;
    if (Math.abs(shown - Math.max(0, (endsAt - Date.now()) / 1000)) > 0.25) sync();
  });
  return el;
}

/** Re-renders just as the shown second changes, and when the app comes back. Nothing runs in between. */
function useSeconds(mark: number | undefined) {
  const [, bump] = useState(0);
  useEffect(() => {
    if (mark === undefined) return;
    let t: ReturnType<typeof setTimeout>;
    const next = () => {
      const part = (((mark - Date.now()) % 1000) + 1000) % 1000;
      t = setTimeout(() => {
        tick();
        bump((n) => n + 1);
        next();
      }, (part || 1000) + 3);
    };
    const back = () => {
      if (document.visibilityState !== 'visible') return;
      clearTimeout(t);
      tick();
      bump((n) => n + 1);
      next();
    };
    next();
    document.addEventListener('visibilitychange', back);
    window.addEventListener('pageshow', back);
    return () => {
      clearTimeout(t);
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('pageshow', back);
    };
  }, [mark]);
}

/** The timer band: one layout for set time, get ready and rest. */
function TopClock({ w, ctx }: { w: Workout; ctx: Ctx }) {
  const r = w.run;
  const e = current(w);
  const x = e && ctx.ex(e.exerciseId);
  const running = r.phase === 'rest' || r.phase === 'ready' || r.phase === 'work' || r.phase === 'over';
  useSeconds(running ? r.endsAt : undefined);
  const now = Date.now();
  const left = ((r.endsAt ?? now) - now) / 1000;
  // The numbers stay on one line, however the name wraps.
  const what = e && x ? `Then ${e.name}, ${valueText(x, r.draft).replace(/ /g, '\u00a0')}` : '';

  let cls = 'work', label = '', detail = e?.name ?? '', shown = '';
  // The stretch the bar drains over: the whole clock, or the side being done.
  let end = running && r.phase !== 'over' ? r.endsAt : undefined, len = r.len ?? 0;
  let side = '';
  if (e && x && (r.phase === 'rest' || r.phase === 'ready')) {
    const soon = r.phase === 'rest' && left <= 10;
    cls = r.phase === 'ready' ? 'work' : soon ? 'rest soon' : 'rest';
    label = r.phase === 'rest' ? 'Rest' : 'Get ready';
    if (r.phase === 'rest') detail = what;
    shown = clk(left);
  } else if (e && x && r.phase === 'work') {
    label = 'Time left';
    shown = clk(left);
    if (left <= 0) {
      label = 'Over time';
      shown = `+${clk(Math.floor(-left))}`;
      end = undefined;
    } else if (x.sides && r.credit === undefined) {
      const elapsed = (now - r.since) / 1000;
      const sd = sideAt(x, r.draft, elapsed);
      const one = (len - SWITCH_SEC) / 2;
      const upTo = sd.side === 1 ? one : sd.side === 'switch' ? one + SWITCH_SEC : len;
      side = `${r.since}|${sd.side}`;
      label = sd.side === 'switch' ? 'Switch sides' : sd.side === 1 ? 'First side' : 'Second side';
      shown = clk(sd.left);
      end = r.since + upTo * 1000;
      len = sd.side === 'switch' ? SWITCH_SEC : one;
    }
  } else if (r.phase === 'over') {
    cls = 'rest';
    label = 'Rest over';
    shown = clk(Math.floor(Math.max(0, -left)));
  } else if (r.phase === 'set' && e && x && workLen(x, r.draft)) {
    label = 'Set time';
    shown = clk(x.fields.includes('t') ? r.draft.t ?? 0 : x.setSec);
  }
  const fill = useDrain(end, len);

  // A quiet warning at 10 seconds.
  const warned = useRef(0);
  useEffect(() => {
    if (r.phase !== 'rest' || left > 10 || warned.current === r.endsAt) return;
    warned.current = r.endsAt ?? 0;
    if (soundOn && left > 8) void beep('warn');
  });
  // A beep when it's time to switch, and when side 2 starts, so the phone can stay on the bench.
  const lastSide = useRef('');
  useEffect(() => {
    if (side && lastSide.current.startsWith(`${r.since}|`) && soundOn) void beep(side.endsWith('switch') ? 'warn' : 'go');
    lastSide.current = side;
  }, [side]);

  return (
    <div id="top" class={`${cls}${end === undefined ? ' full' : ''}`} style={shown ? undefined : 'display:none'}>
      <div id="fill" ref={fill} />
      <div class="clk"><span><b>{label}</b><small>{detail}</small></span><strong role="timer">{shown}</strong></div>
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
      <span>Each side separately</span>
      <button type="button" aria-label="Each side separately" aria-pressed={x.sides} onClick={() => set({ sides: !x.sides })}>{x.sides ? 'On' : 'Off'}</button>
      <span>Sets</span>
      <Stepper value={en.planned} step={1} min={1} max={20} label="sets" onChange={(n) => act((w, c, t) => setPlanned(w, c, en.id, n, t))} />
      {!x.fields.includes('t') && (
        <>
          <span>Set time{x.sides && ', each side'}</span>
          <Stepper value={x.setSec} step={5} max={900} label="set time" show={(n) => clkOr(n, 'Off')} onChange={(n) => set({ setSec: n })} />
          {usual !== undefined && (
            <span class="hint">Your sets usually take {clk(usual)}. <button type="button" class="lk" onClick={() => set({ setSec: usual })}>Use {clk(usual)}</button></span>
          )}
        </>
      )}
      {timed && (
        <>
          <span>When time runs out</span>
          <button type="button" onClick={() => set({ autoRest: !x.autoRest })}>{x.autoRest ? 'Start rest' : 'Wait for me'}</button>
          <span>Get ready</span>
          <Stepper value={x.readySec} step={5} max={60} label="get-ready time" show={(n) => clkOr(n)} onChange={(n) => set({ readySec: n })} />
        </>
      )}
      <span>Rest</span>
      <Stepper value={x.restSec} step={15} max={900} label="rest" show={(n) => clkOr(n)} onChange={(n) => set({ restSec: n })} />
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
      <span>Part of warm-up</span>
      <button type="button" aria-label="Part of warm-up" aria-pressed={!!en.warmup} onClick={() => act((w) => setWarmup(w, en.id, !en.warmup))}>{en.warmup ? 'On' : 'Off'}</button>
      <span>Move</span>
      <div class="tg">
        <button type="button" onClick={() => act((w) => nudge(w, en.id, -1))}>Up</button>
        <button type="button" onClick={() => act((w) => nudge(w, en.id, 1))}>Down</button>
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
        <HoldButton hint="Hold" onHold={() => act((w, c, t) => setSkipped(w, c, en.id, true, t))}>Skip</HoldButton>
        <HoldButton class="dg" hint="Hold" onHold={() => act((w, c, t) => removeEntry(w, c, en.id, t))}>Remove</HoldButton>
      </div>
      <span class="full">Tracks</span>
      <div class="tg full">
        {(['w', 'r', 't', 'd'] as Field[]).map((f) => (
          <button type="button" key={f} aria-pressed={x.fields.includes(f)} onClick={() => toggleField(f)}>{{ w: 'Weight', r: 'Reps', t: 'Time', d: 'Distance' }[f]}</button>
        ))}
      </div>
      <span class="full">Cues</span>
      <textarea class="full" value={x.cues} placeholder="What to remember" onChange={(ev) => set({ cues: ev.currentTarget.value.trim() })} />
    </div>
  );
}

