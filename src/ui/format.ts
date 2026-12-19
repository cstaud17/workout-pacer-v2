import type { Exercise, Field, Values } from '../core/types';

export const LABEL: Record<Field, string> = { w: 'Weight', r: 'Reps', t: 'Seconds', d: 'Yards' };
export const UNIT: Record<Field, string> = { w: 'lb', r: 'reps', t: 'sec', d: 'yd' };
export const STEP: Record<Field, number> = { w: 5, r: 1, t: 5, d: 5 };

/** 0:45, 1:30 */
export function clk(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** 45 sec, 1:30 min, Off */
export function secText(sec: number, off = 'Off'): string {
  if (!sec) return off;
  return sec < 60 ? `${sec} sec` : clk(sec);
}

const num = (n: number | undefined) => (n === undefined ? '–' : String(Math.round(n * 10) / 10));

function one(f: Field, v: number | undefined, right: number | undefined): string {
  const u = f === 't' ? ' sec' : f === 'd' ? ' yd' : '';
  if (right !== undefined && right !== v) return `L${num(v)} / R${num(right)}${u}`;
  return num(v) + u;
}

/** A set in words: 50 × 9, 45 sec, 50 × 40 yd, 40 × L10 / R8. */
export function valueText(x: Pick<Exercise, 'fields'>, v: Values): string {
  const rest = x.fields.filter((f) => f !== 'w').map((f) => one(f, v[f], v.right?.[f as 'r']));
  const w = x.fields.includes('w') ? v.w ?? 0 : undefined;
  if (w === undefined) return rest.join(' ');
  if (!rest.length) return `${num(w)} lb`;
  return w ? `${num(w)} × ${rest.join(' ')}` : rest.join(' ');
}

/** Several sets: 185 × 5, 5, 4 when the weight stayed the same. */
export function summary(x: Pick<Exercise, 'fields'>, sets: Values[]): string {
  if (!sets.length) return '';
  const f = x.fields.filter((k) => k !== 'w');
  if (x.fields.includes('w') && f.length === 1 && sets.every((s) => (s.w ?? 0) === (sets[0]!.w ?? 0)) && (sets[0]!.w ?? 0) > 0) {
    const k = f[0]!;
    const u = k === 't' ? ' sec' : k === 'd' ? ' yd' : '';
    return `${num(sets[0]!.w)} × ${sets.map((s) => one(k, s[k], s.right?.[k as 'r']).replace(u, '')).join(', ')}${u}`;
  }
  return sets.map((s) => valueText(x, s)).join(', ');
}

export const time = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export const day = (ms: number) => new Date(ms).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
