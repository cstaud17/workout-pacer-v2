import { expect, test } from 'vitest';
import type { Field, Values } from '../core/types';
import { clkOr, lastDone, lastText, summary, valueText } from './format';

const x = (fields: string, sides = false) => ({ fields: [...fields] as Field[], sides });

test('last time always says what was tracked', () => {
  const rows: [string, boolean, Values[], string][] = [
    ['r', false, [{ r: 6 }], '6 reps'],
    ['r', false, [{ r: 1 }], '1 rep'],
    ['r', true, [{ r: 15 }, { r: 12 }], '15, 12 reps each side'],
    ['t', true, [{ t: 60 }], '1:00 each side'],
    ['t', false, [{ t: 45 }, { t: 45 }, { t: 40 }], '45, 45, 40 sec'],
    ['t', false, [{ t: 75 }, { t: 45 }], '1:15, 0:45'],
    ['wd', false, [{ w: 50, d: 40 }], '50 × 40 yd'],
    ['wd', true, [{ w: 50, d: 40 }, { w: 50, d: 40, right: { d: 30 } }], '50 × 40, L40 / R30 yd'],
    ['wr', false, [{ w: 185, r: 5 }, { w: 185, r: 5 }, { w: 185, r: 4 }], '185 × 5, 5, 4 reps'],
    ['wr', false, [{ w: 185, r: 5 }, { w: 190, r: 5 }], '185 × 5 reps; 190 × 5 reps'],
    ['wr', false, [{ w: 0, r: 12 }], '12 reps'],
    ['wr', false, [{ r: 12 }], '12 reps'],
    ['wt', false, [{ w: 25, t: 45 }], '25 × 45 sec'],
    ['w', false, [{ w: 50 }], '50 lb'],
    ['t', false, [{ r: 6 }], '6 reps'], // it tracked reps then, and tracks time now
  ];
  for (const [f, sides, sets, want] of rows) expect(summary(x(f, sides), sets)).toBe(want);
});

test('last time beside a set has its unit, by what it held', () => {
  expect(lastText(x('wr', true), { w: 167.5, r: 10 })).toBe('167.5 × 10 reps');
  expect(lastText(x('wd', true), { w: 50, d: 40, right: { d: 30 } })).toBe('50 × L40 / R30 yd');
  expect(lastText(x('t'), { r: 6 })).toBe('6 reps');
});

test('when a template was last done', () => {
  const at = (d: number, h = 9) => new Date(2026, 11, d, h).getTime();
  const now = at(22, 7); // a Tuesday
  expect([at(22, 6), at(21, 23), at(17), at(16), at(15), at(3)].map((t) => lastDone(t, now))).toEqual([
    'Last done today', 'Last done yesterday', 'Last done Thursday', 'Last done Wednesday', 'Last done Dec 15', 'Last done Dec 3',
  ]);
});

test('one set, short', () => {
  expect(valueText(x('wr'), { w: 35, r: 15 })).toBe('35 × 15');
  expect(valueText(x('r'), { r: 15 })).toBe('15 reps');
  expect(valueText(x('t'), { t: 90 })).toBe('1:30');
  expect(valueText(x('wd'), { w: 50, d: 40 })).toBe('50 × 40 yd');
  expect([clkOr(10), clkOr(0)]).toEqual(['0:10', 'None']);
});
