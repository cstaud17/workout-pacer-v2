// Running a workout. Every function here changes the workout it is given, in place, and never
// looks at a clock of its own: `now` is passed in, so a phone that was locked catches up exactly.
import { blocks, moveItems, nudgeItems, pairItems, setWarm } from './order';
import type { Entry, Exercise, LastTime, Run, Values, Workout } from './types';

/** Going from `e` to `next` stays inside one round of a superset: next comes later in the list than e. */
export function isMidRound(w: Workout, e: Entry, next: Entry): boolean {
  return !!next.group && next.group === e.group && w.entries.indexOf(next) > w.entries.indexOf(e);
}

/** Seconds between the two sides of a timed two-sided set. */
export const SWITCH_SEC = 5;
/** Extra seconds that the Still going button gives. */
export const STILL_SEC = 15;
/** Time a set takes when nothing better is known. */
export const DEFAULT_SET_SEC = 40;
/** −15 leaves at least this much, so a tap never ends a rest. */
export const MIN_LEFT_SEC = 5;

export interface Ctx {
  ex: (id: string) => Exercise;
  /** My usual seconds for one set of this exercise, from past sets. */
  pace?: (id: string) => number | undefined;
}

export const lastKey = (exerciseId: string, warmup?: boolean) => exerciseId + (warmup ? ':warmup' : '');
export const entry = (w: Workout, id: string | undefined) => w.entries.find((e) => e.id === id);
export const isFull = (e: Entry) => !!e.skipped || e.sets.length >= e.planned;
export const current = (w: Workout) => entry(w, w.run.cur);
/** The entries of its superset, in list order, or just itself. */
export const mates = (w: Workout, e: Entry) => (e.group ? w.entries.filter((x) => x.group === e.group) : [e]);

/** Seconds a set's clock runs: its time for exercises that track time, else its set time; both sides and the switch when two-sided. 0 when untimed. */
export function workLen(x: Exercise, draft: Values): number {
  const one = x.fields.includes('t') ? draft.t ?? 0 : x.setSec;
  if (!one) return 0;
  return x.sides ? one * 2 + SWITCH_SEC : one;
}

/** Which side the clock is on, `elapsed` seconds into a two-sided set. */
export function sideAt(x: Exercise, draft: Values, elapsed: number): { side: 1 | 2 | 'switch'; left: number } {
  const total = workLen(x, draft);
  if (!x.sides) return { side: 1, left: total - elapsed };
  const one = (total - SWITCH_SEC) / 2;
  if (elapsed < one) return { side: 1, left: one - elapsed };
  if (elapsed < one + SWITCH_SEC) return { side: 'switch', left: one + SWITCH_SEC - elapsed };
  return { side: 2, left: total - elapsed };
}

/** The numbers for the next set: last session's same set; a weight changed today carries on. */
export function prefill(w: Workout, ctx: Ctx, e: Entry): Values {
  const x = ctx.ex(e.exerciseId);
  const i = e.sets.length;
  const last = w.last[lastKey(e.exerciseId, e.warmup)];
  const prev = e.sets[i - 1];
  const from: Values | undefined = (last?.sets.length ? last.sets[Math.min(i, last.sets.length - 1)] : undefined) ?? prev;
  const out: Values = {};
  for (const f of x.fields) out[f] = from?.[f] ?? prev?.[f] ?? { w: 0, r: 10, t: 30, d: 20 }[f];
  if (x.fields.includes('w') && prev?.w !== undefined) out.w = prev.w;
  const right = x.sides ? from?.right : undefined;
  if (right) {
    const kept = Object.fromEntries(Object.entries(right).filter(([k]) => x.fields.includes(k as 'r')));
    if (Object.keys(kept).length) out.right = kept;
  }
  return out;
}

/** The next entry to do after `e`: in a superset, the next unfinished member in list order (alternating); then the list from where it stands. */
export function pickNext(w: Workout, e: Entry): Entry | undefined {
  const m = mates(w, e);
  const k = m.indexOf(e);
  const inGroup = [...m.slice(k + 1), ...m.slice(0, k + 1)].find((x) => !isFull(x));
  if (inGroup) return inGroup;
  const i = w.entries.indexOf(e);
  return [...w.entries.slice(i + 1), ...w.entries.slice(0, i)].find((x) => !isFull(x));
}

function clock(w: Workout, phase: 'rest' | 'ready' | 'work', at: number, sec: number) {
  w.run.phase = phase;
  w.run.since = at;
  w.run.len = sec;
  w.run.endsAt = at + sec * 1000;
}

function settle(w: Workout, phase: 'set' | 'over' | 'end', at: number) {
  w.run.phase = phase;
  w.run.since = at;
  if (phase !== 'over') delete w.run.endsAt;
  delete w.run.len;
}

/** Makes `e` current with its numbers filled in, keeping a running rest. */
function focus(w: Workout, ctx: Ctx, e: Entry) {
  w.run.cur = e.id;
  w.run.draft = prefill(w, ctx, e);
  delete w.run.credit;
}

/** What happens when the current set may begin: later timed sets start by themselves. */
function begin(w: Workout, ctx: Ctx, at: number, fromRest: boolean) {
  const e = current(w);
  if (!e) return settle(w, 'end', at);
  const x = ctx.ex(e.exerciseId);
  w.run.setStart = at;
  const len = workLen(x, w.run.draft);
  if (len && e.sets.length > 0) return clock(w, 'work', at, len);
  if (fromRest) delete w.run.nextFor;
  if (fromRest) {
    const ended = w.run.endsAt;
    settle(w, 'over', at);
    w.run.endsAt = ended ?? at;
  } else settle(w, 'set', at);
}

/** Logs the draft as the current entry's next set, then moves on. */
function log(w: Workout, ctx: Ctx, at: number, assumed: boolean) {
  const e = current(w);
  if (!e || isFull(e)) return;
  const set: Entry['sets'][number] = { ...structuredClone(w.run.draft), at, ...(assumed && { assumed: true }) };
  if (!assumed && w.run.setStart !== undefined) {
    const took = Math.round((at - w.run.setStart) / 1000);
    if (took > 0 && took < 1800) set.tookSec = took;
  }
  e.sets.push(set);
  if (assumed) w.run.assumed = { entry: e.id, index: e.sets.length - 1 };
  else delete w.run.assumed;
  if (isFull(e)) w.run.nextFor = e.id;
  else delete w.run.nextFor;
  delete w.run.credit;
  const next = pickNext(w, e);
  if (!next) {
    delete w.run.cur;
    return settle(w, 'end', at);
  }
  const midRound = isMidRound(w, e, next);
  focus(w, ctx, next);
  const restSec = midRound ? w.groupRest[e.group!] ?? 0 : ctx.ex(e.exerciseId).restSec;
  if (restSec > 0) return clock(w, 'rest', at, restSec);
  begin(w, ctx, at, false);
}

/** Seconds held per side, `ran` seconds into the set clock. */
function heldPerSide(w: Workout, x: Exercise, ran: number): number {
  if (w.run.credit !== undefined) return w.run.credit + ran;
  return x.sides ? Math.max(0, ran - SWITCH_SEC) / 2 : ran;
}

/** Done: logs the set. A timed set's time is what the clock ran, side by side. */
export function done(w: Workout, ctx: Ctx, now: number) {
  const e = current(w);
  if (!e || w.run.phase === 'end') return;
  const x = ctx.ex(e.exerciseId);
  if (w.run.phase === 'work' && x.fields.includes('t')) {
    w.run.draft.t = Math.max(1, Math.round(heldPerSide(w, x, (now - w.run.since) / 1000)));
    if (w.run.draft.right) {
      delete w.run.draft.right.t;
      if (!Object.keys(w.run.draft.right).length) delete w.run.draft.right;
    }
  }
  log(w, ctx, now, false);
}

/** What Undo needs to take back a logged set: which one, and how things stood before it. */
export interface Undo { entry: string; at: number; run: Run }

/** Undo: takes back the last logged set and returns to just before it. A set clock that was running carries on. */
export function undoLog(w: Workout, ctx: Ctx, u: Undo, now: number) {
  const e = entry(w, u.entry);
  if (!e || e.sets.at(-1)?.at !== u.at) return;
  e.sets.pop();
  const { smallSet } = w.run;
  w.run = { ...structuredClone(u.run), smallSet };
  // Its time ran out meanwhile: wait for me, rather than let the clock log it again at once.
  if (w.run.phase === 'work' && (w.run.endsAt ?? 0) <= now && ctx.ex(e.exerciseId).autoRest) settle(w, 'set', now);
}

/** Start: the get-ready countdown, or the set clock when that is off. */
export function start(w: Workout, ctx: Ctx, now: number) {
  const e = current(w);
  if (!e) return;
  const x = ctx.ex(e.exerciseId);
  const len = workLen(x, w.run.draft);
  if (!len) return;
  w.run.setStart = now;
  if (x.readySec > 0) clock(w, 'ready', now, x.readySec);
  else clock(w, 'work', now, len);
}

/**
 * Catches up with the clock: rest that ended, get-ready that ended, and set clocks that ran out,
 * one after another as they happened, so a locked phone comes back in the right state.
 * Returns what happened, for sounds and flashes.
 */
export function advance(w: Workout, ctx: Ctx, now: number, o: { holdLogs?: boolean } = {}): string[] {
  const events: string[] = [];
  for (let guard = 0; guard < 500; guard++) {
    const r = w.run;
    if (!['rest', 'ready', 'work'].includes(r.phase) || r.endsAt === undefined || r.endsAt > now) break;
    // While I'm typing a number, a set the clock would log waits, so the keypad isn't pulled away.
    if (r.phase === 'work' && o.holdLogs) break;
    const at = r.endsAt;
    if (r.phase === 'rest') {
      begin(w, ctx, at, true);
      events.push(w.run.phase === 'work' ? 'go' : 'rest-over');
    } else if (r.phase === 'ready') {
      const e = current(w)!;
      clock(w, 'work', at, workLen(ctx.ex(e.exerciseId), r.draft));
      events.push('go');
    } else {
      const e = current(w)!;
      const x = ctx.ex(e.exerciseId);
      if (!x.autoRest) break; // waits for me; the clock counts over time
      if (x.fields.includes('t') && r.credit !== undefined) r.draft.t = Math.round(heldPerSide(w, x, r.len ?? 0));
      log(w, ctx, at, true);
      events.push('assumed');
    }
  }
  return events;
}

/** Still going: takes back the set the clock logged and gives more time. */
export function stillGoing(w: Workout, ctx: Ctx, now: number) {
  const a = w.run.assumed;
  const e = a && entry(w, a.entry);
  if (!a || !e || a.index !== e.sets.length - 1) return;
  const set = e.sets.pop()!;
  const x = ctx.ex(e.exerciseId);
  const { at, assumed: _a, tookSec: _t, ...values } = set;
  w.run.cur = e.id;
  w.run.draft = values;
  delete w.run.assumed;
  if (w.run.nextFor === e.id) delete w.run.nextFor;
  clock(w, 'work', now, STILL_SEC);
  // A held exercise keeps counting: what the clock logged plus the seconds since.
  if (x.fields.includes('t')) w.run.credit = (values.t ?? 0) + Math.max(0, (now - at) / 1000);
  else delete w.run.credit;
}

/** Taps another exercise: it becomes current (a running rest keeps running). Tapping the current one folds it. */
export function go(w: Workout, ctx: Ctx, id: string, now: number) {
  const e = entry(w, id);
  if (!e) return;
  if (id === w.run.cur) {
    w.run.small = !w.run.small;
    return;
  }
  if (isFull(e)) return;
  w.run.small = false;
  focus(w, ctx, e);
  if (w.run.phase === 'rest') return;
  delete w.run.nextFor;
  w.run.setStart = now;
  settle(w, 'set', now);
}

/** Shrinks the current set to a table row, or opens it. Separate from folding the exercise, and it stays that way. */
export function foldSet(w: Workout) {
  w.run.smallSet = !w.run.smallSet;
}

/** −15 / +15 on a rest or get-ready clock. It never ends the clock: only Skip does. */
export function adjust(w: Workout, deltaSec: number, now: number) {
  const r = w.run;
  if ((r.phase !== 'rest' && r.phase !== 'ready') || r.endsAt === undefined) return;
  r.endsAt = Math.max(Math.min(r.endsAt, now + MIN_LEFT_SEC * 1000), r.endsAt + deltaSec * 1000);
  r.len = Math.max((r.endsAt - r.since) / 1000, 1);
}

/** Skip: ends a rest or get-ready now. */
export function skip(w: Workout, ctx: Ctx, now: number) {
  const r = w.run;
  if (r.phase !== 'rest' && r.phase !== 'ready') return;
  r.endsAt = now;
  advance(w, ctx, now);
  if (w.run.phase === 'over') settle(w, 'set', now);
}

/** A rest started on the spot, such as between the exercises of a superset. */
export function restNow(w: Workout, ctx: Ctx, now: number) {
  const e = current(w);
  if (!e || w.run.phase === 'rest' || w.run.phase === 'end') return;
  const latest = mates(w, e).filter((x) => x.sets.length > 0).sort((a, b) => b.sets.at(-1)!.at - a.sets.at(-1)!.at)[0] ?? e;
  clock(w, 'rest', now, ctx.ex(latest.exerciseId).restSec || 60);
}

export function fixSet(w: Workout, entryId: string, index: number, values: Values) {
  const set = entry(w, entryId)?.sets[index];
  if (!set) return;
  for (const k of ['w', 'r', 't', 'd', 'right'] as const) delete set[k];
  Object.assign(set, structuredClone(values));
  delete set.assumed;
  if (w.run.assumed?.entry === entryId && w.run.assumed.index === index) delete w.run.assumed;
}

export function setNext(w: Workout, entryId: string, next: Entry['next']) {
  const e = entry(w, entryId);
  if (!e) return;
  const note = next?.note?.trim();
  if (next?.dir || note) e.next = { ...(next?.dir && { dir: next.dir }), ...(note && { note }) };
  else delete e.next;
}

/** After the list changed: the current entry must still need sets. */
function repair(w: Workout, ctx: Ctx, now: number) {
  const e = current(w);
  if (e && !isFull(e)) return;
  const next = e ? pickNext(w, e) : w.entries.find((x) => !isFull(x));
  if (!next) {
    delete w.run.cur;
    if (w.run.phase !== 'rest') settle(w, 'end', now);
    return;
  }
  focus(w, ctx, next);
  if (w.run.phase === 'end') settle(w, 'set', now);
}

export function setPlanned(w: Workout, ctx: Ctx, entryId: string, n: number, now: number) {
  const e = entry(w, entryId);
  if (!e) return;
  e.planned = Math.max(1, e.sets.length, Math.min(20, Math.round(n)));
  if (w.run.phase === 'end' && !isFull(e)) {
    focus(w, ctx, e);
    settle(w, 'set', now);
  }
  repair(w, ctx, now);
}

export function setSkipped(w: Workout, ctx: Ctx, entryId: string, skipped: boolean, now: number) {
  const e = entry(w, entryId);
  if (!e) return;
  if (skipped) e.skipped = true;
  else delete e.skipped;
  if (!skipped && (w.run.phase === 'end' || !w.run.cur)) {
    focus(w, ctx, e);
    settle(w, 'set', now);
  }
  repair(w, ctx, now);
}

/** Takes an exercise out of the workout; one with sets done is skipped instead, so they are kept. */
export function removeEntry(w: Workout, ctx: Ctx, entryId: string, now: number) {
  const e = entry(w, entryId);
  if (!e) return;
  if (e.sets.length) return setSkipped(w, ctx, entryId, true, now);
  const wasCur = w.run.cur === entryId;
  const at = w.entries.indexOf(e);
  w.entries = w.entries.filter((x) => x !== e);
  dissolveLoneGroups(w);
  if (wasCur) {
    const next = [...w.entries.slice(at), ...w.entries.slice(0, at)].find((x) => !isFull(x));
    if (next) {
      focus(w, ctx, next);
      if (w.run.phase !== 'rest') settle(w, 'set', now);
    } else delete w.run.cur;
  }
  repair(w, ctx, now);
}

export function addEntry(w: Workout, ctx: Ctx, e: Entry, last: LastTime | undefined, now: number) {
  w.entries.push(e);
  if (last) w.last[lastKey(e.exerciseId, e.warmup)] = last;
  if (w.run.phase === 'end' || !w.run.cur) {
    focus(w, ctx, e);
    settle(w, 'set', now);
  }
}

/** The list as blocks: a superset is one block. */
export const blocksOf = (w: Workout): Entry[][] => blocks(w.entries);

/** Changes the order. An exercise that moved in or out of the warm-up keeps its last time, unless it has one of its own there. */
function reorder(w: Workout, fn: (list: Entry[]) => Entry[]) {
  const was = new Map(w.entries.map((e) => [e.id, !!e.warmup]));
  w.entries = fn(w.entries);
  for (const e of w.entries) {
    if (was.get(e.id) === !!e.warmup) continue;
    const old = w.last[lastKey(e.exerciseId, !e.warmup)];
    if (old) w.last[lastKey(e.exerciseId, e.warmup)] ??= old;
  }
  for (const g of Object.keys(w.groupRest)) if (!w.entries.some((e) => e.group === g)) delete w.groupRest[g];
}

/** Puts the entries `ids` (one entry, or a whole superset) before or after the block holding `target`. */
export const move = (w: Workout, ids: string[], target: string, after: boolean) => reorder(w, (l) => moveItems(l, ids, target, after));

/** Moves one block up or down past the next block that still has sets to do, or across the edge of the warm-up. */
export const nudge = (w: Workout, id: string, dir: -1 | 1) => reorder(w, (l) => nudgeItems(l, id, dir, isFull));

/** Part of warm-up, or not; a superset as a whole. */
export const setWarmup = (w: Workout, id: string, warm: boolean) => reorder(w, (l) => setWarm(l, id, warm));

let groupSeq = 0;
export const newGroupId = () => `g${Date.now().toString(36)}${(groupSeq++).toString(36)}`;

/** Makes `a` a superset with `b` (joining b's superset if it has one); `a` goes after b's block. */
export function pair(w: Workout, a: string, b: string) {
  reorder(w, (l) => pairItems(l, a, b, newGroupId()));
  const g = entry(w, b)?.group;
  if (g) w.groupRest[g] ??= 0;
}

export function split(w: Workout, group: string) {
  for (const e of w.entries) if (e.group === group) delete e.group;
  delete w.groupRest[group];
}

export function setGroupRest(w: Workout, group: string, sec: number) {
  w.groupRest[group] = Math.max(0, Math.min(600, Math.round(sec)));
}

function dissolveLoneGroups(w: Workout) {
  for (const e of w.entries) {
    if (e.group && w.entries.filter((x) => x.group === e.group).length < 2) {
      delete w.groupRest[e.group];
      delete e.group;
    }
  }
}

/** Swaps an entry for another exercise. Sets already done stay with the old one; the rest go to the new one. */
export function swap(w: Workout, ctx: Ctx, entryId: string, x: Exercise, last: LastTime | undefined, newId: string, now: number) {
  const e = entry(w, entryId);
  if (!e) return;
  if (last) w.last[lastKey(x.id, e.warmup)] = last;
  if (!e.sets.length) {
    e.exerciseId = x.id;
    e.name = x.name;
    delete e.itemId;
    if (w.run.cur === e.id) focus(w, ctx, e);
    return;
  }
  const left = e.planned - e.sets.length;
  e.planned = e.sets.length;
  const n: Entry = { id: newId, exerciseId: x.id, name: x.name, planned: Math.max(1, left), sets: [], ...(e.warmup && { warmup: true }), ...(e.group && { group: e.group }) };
  w.entries.splice(w.entries.indexOf(e) + 1, 0, n);
  if (w.run.cur === e.id) {
    focus(w, ctx, n);
    if (w.run.phase !== 'rest') settle(w, 'set', now);
  }
}

/** After an exercise's settings changed: the draft keeps only what it tracks now. */
export function exerciseChanged(w: Workout, ctx: Ctx) {
  const e = current(w);
  if (!e) return;
  const x = ctx.ex(e.exerciseId);
  const fresh = prefill(w, ctx, e);
  const d = w.run.draft;
  const next: Values = {};
  for (const f of x.fields) next[f] = d[f] ?? fresh[f];
  if (x.sides && d.right) {
    const right = Object.fromEntries(Object.entries(d.right).filter(([k]) => x.fields.includes(k as 'r')));
    if (Object.keys(right).length) next.right = right;
  }
  w.run.draft = next;
}

// ---------- time ----------

/** Seconds one set of this exercise usually takes. */
export function setSeconds(ctx: Ctx, x: Exercise, draft: Values): number {
  return workLen(x, draft) || ctx.pace?.(x.id) || DEFAULT_SET_SEC;
}

/** Seconds left for an entry: its sets and the rests after them (a superset rests once a round, so half a rest each). */
export function entrySecondsLeft(w: Workout, ctx: Ctx, e: Entry): number {
  if (isFull(e)) return 0;
  const x = ctx.ex(e.exerciseId);
  const draft = e.id === w.run.cur ? w.run.draft : prefill(w, ctx, e);
  const rest = e.group ? (x.restSec + (w.groupRest[e.group] ?? 0)) / 2 : x.restSec;
  return (e.planned - e.sets.length) * (setSeconds(ctx, x, draft) + rest);
}

/** Seconds for a whole exercise of `sets` sets, rests included. */
export function exerciseSeconds(ctx: Ctx, x: Exercise, sets: number, draft: Values): number {
  return sets * (setSeconds(ctx, x, draft) + x.restSec);
}

/** Seconds left in the whole workout, counting what is left of a running clock. */
export function secondsLeft(w: Workout, ctx: Ctx, now: number): number {
  const sets = w.entries.reduce((t, e) => t + entrySecondsLeft(w, ctx, e), 0);
  const r = w.run;
  const clockLeft = r.phase === 'rest' || r.phase === 'ready' ? Math.max(0, ((r.endsAt ?? now) - now) / 1000) : 0;
  return sets + clockLeft;
}
