import { FIELDS, type Exercise, type Field, type Values } from '../core/types';

export const LABEL: Record<Field, string> = { w: 'Weight', r: 'Reps', t: 'Seconds', d: 'Yards' };
export const UNIT: Record<Field, string> = { w: 'lb', r: 'reps', t: 'sec', d: 'yd' };
export const STEP: Record<Field, number> = { w: 5, r: 1, t: 5, d: 5 };

/** 0:45, 1:30 */
export function clk(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** A setting in time: 0:10, 1:30, or None. */
export const clkOr = (sec: number, none = 'None') => (sec ? clk(sec) : none);

const num = (n: number | undefined) => (n === undefined ? '–' : String(Math.round(n * 10) / 10));

/** Several amounts of one kind, the unit once at the end: 15, 12 reps; 45, 40 sec; 1:00, 0:45; 40, L40 / R30 yd. */
function amounts(f: Field, list: { v?: number; right?: number }[], unit: boolean): string {
  const minutes = f === 't' && list.some((a) => Math.max(a.v ?? 0, a.right ?? 0) >= 60);
  const n = (x: number | undefined) => (minutes && x !== undefined ? clk(x) : num(x));
  const text = list.map((a) => (a.right !== undefined && a.right !== a.v ? `L${n(a.v)} / R${n(a.right)}` : n(a.v))).join(', ');
  const one = list.length === 1 && list[0]!.v === 1 && list[0]!.right === undefined;
  const u = f === 't' ? (minutes ? '' : ' sec') : f === 'd' ? ' yd' : unit ? (one ? ' rep' : ' reps') : '';
  return text + u;
}
const pick = (f: Field, s: Values) => ({ v: s[f], right: f === 'w' ? undefined : s.right?.[f] });

/** A set in words: 50 × 9, 15 reps, 45 sec, 1:00, 50 × 40 yd, 40 × L10 / R8. */
export function valueText(x: Pick<Exercise, 'fields'>, v: Values): string {
  const weight = x.fields.includes('w') ? v.w ?? 0 : 0;
  const rest = x.fields.filter((f) => f !== 'w').map((f) => amounts(f, [pick(f, v)], !weight)).join(', ');
  if (!rest) return `${num(weight)} lb`;
  return weight ? `${num(weight)} × ${rest}` : rest;
}

/** One set from last time, with its unit, by what it held: 185 × 5 reps, 50 × 40 yd, 45 sec. The side is said elsewhere. */
export const lastText = (x: Pick<Exercise, 'fields'>, s: Values) => summary({ fields: x.fields, sides: false }, [s]);

/**
 * Several sets, always saying what was tracked: 185 × 5, 5, 4 reps; 6 reps; 1:00 each side; 50 × 40, 40 yd.
 * It goes by what the sets hold, not by what the exercise tracks today, so changing that never garbles old sets.
 */
export function summary(x: Pick<Exercise, 'fields' | 'sides'>, sets: Values[]): string {
  if (!sets.length) return '';
  const held = FIELDS.filter((f) => sets.some((s) => s[f] !== undefined));
  const others = held.filter((f) => f !== 'w');
  const side = x.sides && others.length && !sets.some((s) => s.right) ? ' each side' : '';
  const weight = sets[0]!.w ?? 0;
  if (others.length === 1 && sets.every((s) => (s.w ?? 0) === weight)) {
    const f = others[0]!;
    return (weight ? `${num(weight)} × ` : '') + amounts(f, sets.map((s) => pick(f, s)), true) + side;
  }
  if (!others.length) return `${sets.map((s) => num(s.w)).join(', ')} lb`;
  return sets.map((s) => {
    const rest = others.map((f) => amounts(f, [pick(f, s)], true)).join(', ');
    return s.w ? `${num(s.w)} × ${rest}` : rest;
  }).join('; ') + side;
}

export const time = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export const day = (ms: number) => new Date(ms).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
/** When a template was last done: today, yesterday, Thursday within the week, else Dec 3. */
export function lastDone(ms: number, now: number): string {
  const midnight = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  const days = Math.round((midnight(now) - midnight(ms)) / 864e5);
  if (days <= 0) return 'Last done today';
  if (days === 1) return 'Last done yesterday';
  return `Last done ${new Date(ms).toLocaleDateString('en-US', days < 7 ? { weekday: 'long' } : { month: 'short', day: 'numeric' })}`;
}
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
