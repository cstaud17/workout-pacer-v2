import { expect, test } from 'vitest';
import { buildNote, formatCell, formatRowNotes, parseCell, parseNote, parseRowNotes } from './noteFormat';

test('old cells still read the same', () => {
  expect(parseCell('67.5 x 15')).toEqual({ raw: '67.5 x 15', weight: 67.5, reps: 15 });
  expect(parseCell('BW x 12')).toEqual({ raw: 'BW x 12', bw: true, reps: 12 });
  expect(parseCell('bwx12')).toEqual({ raw: 'bwx12', bw: true, reps: 12 });
  expect(parseCell('12')).toEqual({ raw: '12', reps: 12 });
  expect(parseCell('20s x 8')).toMatchObject({ weight: 20, reps: 8 });
  expect(parseCell('EZ bar + 20 x 12')).toMatchObject({ weight: 20, reps: 12 });
  expect(parseCell('20kg x 10')).toMatchObject({ weight: 20, kg: true, reps: 10 });
  expect(parseCell('30s')).toEqual({ raw: '30s', sec: 30 });
  expect(parseCell('1:30')).toEqual({ raw: '1:30', sec: 90 });
  expect(parseCell('40yd')).toEqual({ raw: '40yd', dist: 40, distUnit: 'yd' });
  expect(parseCell('100m 1:30')).toEqual({ raw: '100m 1:30', dist: 100, distUnit: 'm', sec: 90 });
  expect(parseCell('15 x')).toEqual({ raw: '15 x' });
  expect(parseCell('45 down & back')).toEqual({ raw: '45 down & back' });
});

test('weight with a distance or a time keeps the weight', () => {
  expect(parseCell('50 x 40yd')).toEqual({ raw: '50 x 40yd', weight: 50, dist: 40, distUnit: 'yd' });
  expect(parseCell('50 x 40yd 45s')).toMatchObject({ weight: 50, dist: 40, sec: 45 });
  expect(parseCell('25 x 45s')).toEqual({ raw: '25 x 45s', weight: 25, sec: 45 });
  expect(parseCell('25 x 1:30')).toEqual({ raw: '25 x 1:30', weight: 25, sec: 90 });
  expect(formatCell({ weight: 50, dist: 40, distUnit: 'yd' })).toBe('50 x 40yd');
  expect(formatCell({ weight: 25, sec: 45 })).toBe('25 x 45s');
  expect(formatCell({ weight: 167.5, sec: 90 })).toBe('167.5 x 1:30');
});

test('sides that differed are labelled; matching sides are written once', () => {
  expect(parseCell('40 x L10 / R8')).toEqual({ raw: '40 x L10 / R8', weight: 40, reps: 10, right: { reps: 8 } });
  expect(parseCell('L30s / R25s')).toEqual({ raw: 'L30s / R25s', sec: 30, right: { sec: 25 } });
  expect(parseCell('50 x L40yd / R30yd')).toEqual({ raw: '50 x L40yd / R30yd', weight: 50, dist: 40, distUnit: 'yd', right: { dist: 30 } });
  expect(parseCell('BW x L12 / R10')).toMatchObject({ bw: true, reps: 12, right: { reps: 10 } });
  expect(parseCell('L10 / R30s')).toEqual({ raw: 'L10 / R30s' }); // two kinds: not read as a set
  expect(formatCell({ weight: 40, reps: 10, right: { reps: 8 } })).toBe('40 x L10 / R8');
  expect(formatCell({ sec: 30, right: { sec: 25 } })).toBe('L30s / R25s');
  expect(formatCell({ weight: 50, dist: 40, distUnit: 'yd', right: { dist: 30 } })).toBe('50 x L40yd / R30yd');
  expect(formatCell({ weight: 40, reps: 10, right: { reps: 10 } })).toBe('40 x 10');
  expect(formatCell({ reps: 12, right: { reps: 10 } })).toBe('BW x L12 / R10');
});

test('every cell written reads back as itself', () => {
  for (const s of ['67.5 x 15', 'BW x 12', '30s', '1:30', '40yd', '100m 1:30', '20kg x 10', '50 x 40yd', '25 x 45s', '40 x L10 / R8', 'L30s / R25s', '50 x L40yd / R30yd', '167.5 x 5']) {
    expect(formatCell(parseCell(s))).toBe(s);
  }
});

test('the Notes column reads next: up with a note, in either order', () => {
  expect(parseRowNotes('next: up; slower on the way down')).toEqual({ comment: 'slower on the way down', setNotes: {}, next: 'up' });
  expect(parseRowNotes('slower on the way down; next: down')).toMatchObject({ comment: 'slower on the way down', next: 'down' });
  expect(parseRowNotes('S2: grip slipped; next: same')).toEqual({ comment: '', setNotes: { 2: 'grip slipped' }, next: 'same' });
  expect(formatRowNotes({ comment: 'tight', setNotes: { 1: 'x' }, next: 'down' })).toBe('tight; S1: x; next: down');
});

test('a whole note with the new cells reads back', () => {
  const text = buildNote({
    date: '2026-12-18', session: 'B', duration: 52, energy: 4, pain: 'none', pacerId: 'abc',
    exercises: [
      { name: 'Suitcase carry', target: '2 sets per side', sets: ['50 x 40yd', '50 x L40yd / R30yd'], notes: 'next: up; slower steps' },
      { name: 'Plank', target: '3 sets', sets: ['45s', '25 x 45s', '40s'], notes: '' },
    ],
  });
  const n = parseNote(text);
  expect(n.props['pacer-id']!.value).toBe('abc');
  expect(n.rows[0]!.sets[1]).toMatchObject({ weight: 50, dist: 40, right: { dist: 30 } });
  expect(n.rows[0]!.notes).toEqual({ comment: 'slower steps', setNotes: {}, next: 'up' });
  expect(n.rows[1]!.sets[1]).toMatchObject({ weight: 25, sec: 45 });
});
