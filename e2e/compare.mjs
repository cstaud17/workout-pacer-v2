// Reads the note the end-to-end run sent to Obsidian with Personal Terminal's own parser,
// and compares every value with the workout as the app saved it.
// Run after `npm run e2e`:  node e2e/compare.mjs [path to Personal Terminal's note.ts]
import { copyFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const pt = process.argv[2] ?? 'C:/dev/personal-terminal/src/modules/workouts/core/note.ts';
// Its package isn't an ES module package, so load the same bytes under a .mts name.
const copy = join(mkdtempSync(join(tmpdir(), 'pt-note-')), 'note.mts');
copyFileSync(pt, copy);
const { parseNote } = await import(pathToFileURL(copy).href);
const note = readFileSync('e2e/out/note.md', 'utf8');
const n = parseNote(note);
const id = n.props['pacer-id'].value;
const w = JSON.parse(readFileSync('e2e/out/workouts.json', 'utf8')).find((x) => x.id === id);
let fails = 0, checked = 0;
const eq = (a, b, what) => {
  checked++;
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    fails++;
    console.log(`  FAIL ${what}: note ${JSON.stringify(a)} vs app ${JSON.stringify(b)}`);
  }
};
const pad = (x) => String(x).padStart(2, '0');
const d = new Date(w.startedAt);
eq(n.props.date.value, `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, 'date');
eq(n.props.session.value, w.title.replace(/^Session\s+/i, ''), 'session');
eq(Number(n.props.duration.value), Math.max(1, Math.round((w.endedAt - w.startedAt) / 60000)), 'duration');
eq(n.props.energy.value, w.energy === undefined ? '' : String(w.energy), 'energy');
eq(n.props.pain.value, w.pain ?? '', 'pain');
const entries = w.entries.filter((e) => e.sets.length);
eq(n.rows.length, entries.length, 'exercise rows');
entries.forEach((e, i) => {
  const row = n.rows[i];
  eq(row.exercise, e.name, `row ${i} name`);
  eq(!!row.warmup, !!e.warmup, `${e.name} warm-up`);
  eq(row.sets.filter((c) => c.raw).length, e.sets.length, `${e.name} set count`);
  e.sets.forEach((s, k) => {
    const c = row.sets[k];
    const from = { w: s.w || undefined, r: s.r, t: s.t, d: s.d };
    eq(c.weight, from.w, `${e.name} set ${k + 1} weight`);
    eq(c.reps, from.r, `${e.name} set ${k + 1} reps`);
    eq(c.sec, from.t, `${e.name} set ${k + 1} seconds`);
    eq(c.dist, from.d, `${e.name} set ${k + 1} yards`);
    if (from.d !== undefined) eq(c.distUnit, 'yd', `${e.name} set ${k + 1} unit`);
    const right = s.right && Object.keys(s.right).some((f) => s.right[f] !== s[f]) ? { reps: s.right.r, sec: s.right.t, dist: s.right.d } : undefined;
    eq(c.right && JSON.parse(JSON.stringify(c.right)), right && JSON.parse(JSON.stringify(right)), `${e.name} set ${k + 1} right side`);
  });
  eq(row.notes.next ?? null, e.next?.dir ?? null, `${e.name} next`);
  eq(row.notes.comment, e.next?.note ?? '', `${e.name} note`);
});
console.log(`${checked} values compared, ${fails} differ`);
process.exit(fails ? 1 : 0);
