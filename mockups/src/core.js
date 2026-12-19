// Shared behaviour for the three mockups. Invented workout, throwaway code.
const UNIT = { w: 'lb', r: 'reps', t: 's', d: 'yd' }, STEP = { w: 5, r: 1, t: 5, d: 5 };
const WORD = { w: 'Weight', r: 'Reps', t: 'Time', d: 'Distance' };
const mk = (id, name, track, last, o = {}) => ({
  id, name, track, last, n: last.length, sets: [], target: last[0], note: '', cues: '', sides: false,
  rest: 90, mode: 'tap', dur: 45, alts: [], grp: null, skipped: false, ...o,
});
const S = {
  ex: [
    mk('sq', 'Back squat', 'wr', [{ w: 185, r: 5 }, { w: 185, r: 5 }, { w: 185, r: 4 }], { n: 3, rest: 150, sets: [{ w: 190, r: 5 }, { w: 190, r: 5 }, { w: 190, r: 4 }], cues: 'Brace before you unrack.\nKnees out, chest up.', alts: ['Leg press', 'Goblet squat'] }),
    mk('row', 'One-arm row', 'wr', [{ w: 55, r: 10 }, { w: 55, r: 10 }, { w: 55, r: 9 }], { sides: true, rest: 75, sets: [{ w: 55, r: 10 }], note: 'Up: try 60', tryv: { w: 60 }, cues: 'Pull to the hip, not the chest.\nPause at the top.\nKeep hips square to the bench.', alts: ['Cable row', 'Chest-supported row'] }),
    mk('pl', 'Plank', 't', [{ t: 45 }, { t: 45 }, { t: 40 }], { rest: 45, mode: 'auto', dur: 45, note: 'Same. Squeeze glutes', cues: 'Elbows under shoulders.\nSqueeze glutes, ribs down.', alts: ['Dead bug'] }),
    mk('sc', 'Suitcase carry', 'wd', [{ w: 50, d: 40 }, { w: 50, d: 40 }], { sides: true, rest: 60, note: 'Up: longer, 50 yd', tryv: { d: 50 }, cues: 'Stand tall. Don’t lean away from the weight.\nSlow steps.', alts: ['Farmer carry'] }),
    mk('ip', 'Incline press', 'wr', [{ w: 45, r: 10 }, { w: 45, r: 10 }, { w: 45, r: 8 }], { grp: 'a', note: 'Same', cues: 'Elbows at 45 degrees.', alts: ['Machine press'] }),
    mk('fp', 'Face pull', 'wr', [{ w: 35, r: 15 }, { w: 35, r: 15 }, { w: 35, r: 15 }], { grp: 'a', rest: 75, cues: 'Pull to the forehead.', alts: ['Band pull-apart'] }),
    mk('cr', 'Calf raise', 'wr', [{ w: 90, r: 12 }, { w: 90, r: 12 }], { rest: 45, cues: 'Full stretch at the bottom.', alts: ['Seated calf raise'] }),
    mk('hc', 'Hammer curl', 'wr', [{ w: 25, r: 12 }, { w: 25, r: 10 }], { rest: 60, cues: 'No swinging.', alts: ['Cable curl'] }),
  ],
  cur: 'row', phase: 'set', ends: 0, began: 0, len: 1, sheet: null, pairing: false, peek: false,
  cues: false, fix: null, justLogged: null, nt: null, inp: {}, split: false, flash: 0, wu: false,
};
const $ex = (id) => S.ex.find((e) => e.id === id);
const cur = () => $ex(S.cur);
const full = (e) => e.sets.length >= e.n || e.skipped;
const main = (e) => ['r', 'd', 't'].find((k) => e.track.includes(k)) || 'w';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clock = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const time = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/, '');
const unit = (k) => (k === 't' ? 's' : k === 'd' ? ' yd' : '');
/** The part after the weight: "10", "10 / 8", "45s", "40 yd" */
const mainText = (e, s) => { const m = main(e); return (s[m] ?? '–') + (s.R != null ? '/' + s.R : '') + unit(m); };
const setText = (e, s) => (e.track.includes('w') && main(e) !== 'w' ? s.w + ' × ' : '') + mainText(e, s);
const listText = (e, sets) => {
  if (!sets.length) return '';
  const same = e.track.includes('w') && sets.every((s) => s.w === sets[0].w);
  return same ? sets[0].w + ' × ' + sets.map((s) => mainText(e, s)).join(', ') : sets.map((s) => setText(e, s)).join(', ');
};
const mates = (e) => (e.grp ? S.ex.filter((x) => x.grp === e.grp) : [e]);
const setSecs = (e) => ((e.track.includes('t') ? e.dur : e.track.includes('d') ? 35 : 35) * (e.sides ? 2 : 1));
const leftSecs = (e) => (full(e) ? 0 : (e.n - e.sets.length) * (setSecs(e) + (e.grp ? e.rest / 2 : e.rest)));
const finishAt = () => Date.now() + 1000 * S.ex.reduce((t, e) => t + leftSecs(e), 0);

/** Last session's numbers; a weight changed today carries to the next set. */
function prefill() {
  const e = cur(), i = e.sets.length, base = e.last[Math.min(i, e.last.length - 1)] || {};
  const prev = e.sets[i - 1];
  S.inp = { w: 45, r: 10, t: e.dur, d: 40, ...base, ...(prev && prev.w != null ? { w: prev.w } : {}) };
  delete S.inp.R;
}
const tgt = () => (S.fix ? $ex(S.fix.id).sets[S.fix.i] : S.inp);
const tgtEx = () => (S.fix ? $ex(S.fix.id) : cur());

function pickNext(e) {
  const group = mates(e).filter((x) => !full(x));
  if (group.length) return group.reduce((a, b) => (b.sets.length < a.sets.length ? b : a));
  const at = S.ex.indexOf(e);
  return [...S.ex.slice(at + 1), ...S.ex.slice(0, at)].find((x) => !full(x)) || null;
}
function log(assumed) {
  const e = cur(), s = {};
  for (const k of e.track) s[k] = S.inp[k];
  if (S.inp.R != null) s.R = S.inp.R;
  if (assumed) s.assumed = true;
  e.sets.push(s);
  S.justLogged = { id: e.id, i: e.sets.length - 1 };
  S.nt = full(e) ? e.id : null;
  const next = pickNext(e), midRound = next && next.grp && next.grp === e.grp && next.sets.length < e.sets.length;
  S.cues = false; S.fix = null; S.sheet = null; S.peek = false; S.dial = false; S.openDone = null;
  if (!next) { S.phase = 'end'; return; }
  S.cur = next.id; prefill();
  if (midRound) return go('set');
  rest(e.rest);
}
function rest(sec) { S.phase = 'rest'; S.began = Date.now(); S.len = sec; S.ends = S.began + sec * 1000; }
function go(phase) { S.phase = phase; S.began = Date.now(); S.fix = null; S.peek = false; }
function work(sec) { S.phase = 'work'; S.began = Date.now(); S.len = sec; S.ends = S.began + sec * 1000; S.fix = null; S.peek = false; }

const A = {
  done() { if (S.fix) { S.fix = null; return; } if (cur().mode === 'auto' && S.phase !== 'work') return work(cur().dur); if (S.phase === 'work') S.inp.t = Math.round((Date.now() - S.began) / 1000); log(); },
  bump(v) { const [k, d] = v.split(','), o = tgt(); if (k === 'R') o.R = Math.max(0, o.R + d * STEP[main(tgtEx())]); else o[k] = Math.max(0, (o[k] || 0) + d * STEP[k]); delete o.assumed; },
  val(v) { const [k, n] = v.split(','); tgt()[k] = +n; },
  split() { const o = tgt(), m = main(tgtEx()); if (o.R == null) o.R = o[m]; else delete o.R; },
  dial() { S.dial = true; },
  try() { Object.assign(S.inp, cur().tryv); },
  go(id) {
    const e = $ex(id);
    if (S.pairing) return A.pairwith(id);
    if (S.fix) S.fix = null;
    if (full(e)) { S.openDone = S.openDone === id ? null : id; return; }
    S.cur = id; S.dial = false; S.cues = false; S.sheet = null; S.openDone = null; prefill();
    if (S.phase === 'rest') S.peek = false; else go('set');
  },
  fix(v) { const [id, i] = v.split(','); S.fix = S.fix && S.fix.id === id && S.fix.i === +i ? null : { id, i: +i }; S.sheet = null; },
  cues() { S.cues = !S.cues; S.sheet = null; },
  edit() { S.sheet = S.sheet === 'edit' ? null : 'edit'; S.cues = false; S.pairing = false; },
  add() { S.sheet = S.sheet === 'add' ? null : 'add'; },
  addx(name) { S.ex.push(mk('n' + Date.now(), name, 'wr', [{ w: 30, r: 10 }, { w: 30, r: 10 }], { target: { w: 30, r: 10 } })); S.sheet = null; },
  pair() { const e = cur(); if (e.grp) { const g = e.grp; S.ex.forEach((x) => { if (x.grp === g) x.grp = null; }); S.sheet = null; } else { S.pairing = !S.pairing; S.sheet = null; S.peek = S.phase === 'rest' && S.pairing; } },
  pairwith(id) {
    S.pairing = false; S.peek = false;
    const e = cur(), x = $ex(id); if (id === e.id) return;
    const g = x.grp || 'g' + Date.now(); e.grp = g; x.grp = g;
    S.ex.splice(S.ex.indexOf(x), 1); S.ex.splice(S.ex.indexOf(e) + 1, 0, x);
  },
  track(k) { const e = cur(), has = e.track.includes(k); if (has && e.track.length === 1) return; e.track = [...'wrtd'].filter((c) => (c === k ? !has : e.track.includes(c))).join(''); },
  sides(v) { cur().sides = v === '1'; },
  mode(v) { cur().mode = v; },
  num(v) { const [k, d] = v.split(','), e = cur(); e[k] = Math.max(k === 'n' ? Math.max(1, e.sets.length + (e.sets.length < e.n ? 1 : 0)) : 10, e[k] + +d); },
  swap(name) { const e = cur(); e.alts = [e.name, ...e.alts.filter((a) => a !== name)]; e.name = name; S.sheet = null; },
  skip() { cur().skipped = true; const n = pickNext(cur()); if (n) { S.cur = n.id; prefill(); } S.sheet = null; },
  move(d) { const i = S.ex.indexOf(cur()), j = i + +d; if (j < 0 || j >= S.ex.length) return; const [x] = S.ex.splice(i, 1); S.ex.splice(j, 0, x); },
  time(d) { S.ends = Math.max(Date.now(), S.ends + d * 1000); S.len += +d; },
  endrest() { if (cur().mode === 'auto') return work(cur().dur); go('set'); },
  peek() { S.peek = !S.peek; },
  still() { const j = S.justLogged, e = $ex(j.id), s = e.sets.pop(); S.cur = e.id; prefill(); S.nt = null; S.justLogged = null; const was = s.t; S.phase = 'work'; S.began = Date.now() - was * 1000; S.len = was + 15; S.ends = Date.now() + 15000; },
  nt(v) { $ex(S.nt).next = v; },
  ntm(k) { $ex(S.nt).nextm = k; },
  ntx() { S.nt = null; },
  wu() { S.wu = !S.wu; },
  cancel() { S.pairing = false; S.sheet = null; S.fix = null; S.peek = false; },
};

// ---- small pieces each mockup styles its own way ----
const btn = (a, v, label, cls = '', extra = '') => `<button class="${cls}" data-a="${a}" data-v="${esc(v)}" ${extra}>${label}</button>`;
const stepper = (k, label) => {
  const e = tgtEx(), o = tgt(), key = k === 'R' ? main(e) : k;
  return `<div class="step"><div class="lab">${label}</div>${btn('bump', k + ',-1', '−', 'pm', `aria-label="less ${label}"`)}<input id="in-${k}" data-k="${k}" inputmode="decimal" value="${o[k]}" aria-label="${label}">${btn('bump', k + ',1', '+', 'pm', `aria-label="more ${label}"`)}</div>`;
};
const steppers = () => {
  const e = tgtEx(), o = tgt(), m = main(e);
  return [...e.track].map((k) => stepper(k, k === m && o.R != null ? 'Left ' + UNIT[k] : UNIT[k] === 's' ? 'seconds' : UNIT[k] === 'yd' ? 'yards' : UNIT[k])).join('') + (o.R != null ? stepper('R', 'Right ' + UNIT[m]) : '');
};
const seg = (a, opts, on) => `<div class="seg">${opts.map(([v, l]) => btn(a, v, l, on(v) ? 'on' : '', `aria-pressed="${!!on(v)}"`)).join('')}</div>`;
const numRow = (k, d, text) => `<div class="nr">${btn('num', `${k},${-d}`, '−', 'pm', 'aria-label="less"')}<b>${text}</b>${btn('num', `${k},${d}`, '+', 'pm', 'aria-label="more"')}</div>`;
const line = (l, c) => `<div class="el"><span>${l}</span>${c}</div>`;
const editor = () => {
  const e = cur();
  return `<div class="editor"><div class="eh"><b>${esc(e.name)}</b>${btn('edit', '', 'Close', 'txt')}</div>` +
    line('Tracks', seg('track', [...'wrtd'].map((k) => [k, WORD[k]]), (k) => e.track.includes(k))) +
    line('Sides', seg('sides', [['0', 'Together'], ['1', 'Each side']], (v) => (v === '1') === e.sides)) +
    line('Timer', seg('mode', [['tap', 'Tap when done'], ['auto', 'Auto-advance']], (v) => v === e.mode)) +
    (e.mode === 'auto' ? line('Set time', numRow('dur', 5, clock(e.dur))) : '') +
    line('Rest', numRow('rest', 15, clock(e.rest))) + line('Sets', numRow('n', 1, e.n)) +
    line('Swap for', `<div class="seg wrap">${e.alts.map((a) => btn('swap', a, esc(a))).join('')}</div>`) +
    line('Order', `<div class="seg">${btn('move', -1, 'Up')}${btn('move', 1, 'Down')}${btn('skip', '', 'Skip today')}</div>`) + `</div>`;
};
const adder = () => `<div class="editor"><div class="eh"><b>Add an exercise</b>${btn('add', '', 'Close', 'txt')}</div>${['Triceps pushdown', 'Back extension', 'Pallof press'].map((n) => btn('addx', n, n, 'pick')).join('')}</div>`;
const cuesBox = (e) => `<textarea id="cues" aria-label="Cues" rows="${Math.max(2, e.cues.split('\n').length)}">${esc(e.cues)}</textarea>`;
const nextTime = () => {
  if (!S.nt) return '';
  const e = $ex(S.nt);
  return `<div class="nt"><span>${esc(e.name)} next time</span>${seg('nt', [['up', 'Up'], ['same', 'Same'], ['down', 'Down']], (v) => e.next === v)}` +
    (e.next && e.next !== 'same' ? seg('ntm', [...e.track].map((k) => [k, WORD[k]]), (k) => (e.nextm || e.track[0]) === k) : '') +
    (e.next ? `<input id="ntnote" placeholder="Note, such as try 55" value="${esc(e.nextnote || '')}">` : '') + `</div>`;
};
const doneLabel = () => {
  const e = cur();
  if (S.fix) return 'Save set ' + (S.fix.i + 1);
  if (e.mode === 'auto' && S.phase !== 'work') return 'Start ' + clock(e.dur);
  return 'Done';
};
const ago = () => clock(Math.floor((Date.now() - S.ends) / 1000));
const lastSet = () => { const j = S.justLogged; return j && $ex(j.id).sets[j.i]; };

// ---- sound ----
let ac;
const beep = (short) => { if (!ac || ac.state !== 'running') return; for (const o of short ? [0] : [0, 0.25, 0.5]) { const n = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + o; n.frequency.value = short ? 660 : 880; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18); n.connect(g).connect(ac.destination); n.start(t); n.stop(t + 0.2); } };

// ---- loop ----
let warned = 0;
function tick() {
  const now = Date.now(), left = (S.ends - now) / 1000;
  if ((S.phase === 'rest' || S.phase === 'work') && left <= 0) {
    if (S.phase === 'work') { S.inp.t = S.len; log(true); beep(); }
    else if (cur().mode === 'auto') { work(cur().dur); S.flash = now; beep(); }
    else { const e = S.ends; go('over'); S.ends = e; S.flash = now; beep(); }
    return draw();
  }
  const timing = S.phase === 'rest' || S.phase === 'work';
  const warn = timing && left <= 10;
  if (warn && warned !== S.ends) { warned = S.ends; beep(true); }
  document.body.classList.toggle('warn', warn);
  document.body.classList.toggle('flash', now - S.flash < 2600);
  document.documentElement.style.setProperty('--p', timing ? Math.max(0, Math.min(1, left / S.len)) : 0);
  for (const n of document.querySelectorAll('[data-t]')) { const t = { left: () => clock(left), ago, fin: () => time(finishAt() + (S.phase === 'rest' ? Math.max(0, left) * 1000 : 0)) }[n.dataset.t](); if (n.textContent !== t) n.textContent = t; }
}
function draw() {
  const keep = document.querySelector('[data-keep]')?.scrollTop;
  document.body.className = [S.phase, S.sheet && 'sheet', S.pairing && 'pairing', S.peek && 'peek', S.fix && 'fixing'].filter(Boolean).join(' ');
  document.getElementById('app').innerHTML = view();
  const k = document.querySelector('[data-keep]'); if (k && keep != null) k.scrollTop = keep;
  tick();
}
let guard = 0;
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-a]'); if (!b) return;
  try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); ac.resume?.(); } catch { /* no sound here; a tap must still work */ }
  // A second tap within 0.7s of logging is taken as an accident.
  if (b.dataset.a === 'done') { if (Date.now() - guard < 700) return; guard = Date.now(); }
  const was = S.cur; A[b.dataset.a](b.dataset.v); draw();
  if (S.cur !== was || ['edit', 'cues', 'add'].includes(b.dataset.a)) document.querySelector('[data-focus]')?.scrollIntoView({ block: 'nearest' });
});
document.addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.dataset.k) { const n = parseFloat(t.value); if (n >= 0) tgt()[t.dataset.k] = n; draw(); }
  if (t.id === 'cues') cur().cues = t.value;
  if (t.id === 'ntnote') $ex(S.nt).nextnote = t.value;
  if (t.id === 'demo') { DEMO[t.value](); t.value = ''; draw(); document.querySelector('[data-focus]')?.scrollIntoView({ block: 'nearest' }); }
});
document.addEventListener('focusin', (ev) => { if (ev.target.dataset.k) ev.target.select(); });

// ---- jump straight to a state ----
const FIRST = JSON.stringify(S);
const reset = () => { Object.assign(S, { openDone: null }, JSON.parse(FIRST)); prefill(); };
const DEMO = {
  set() { reset(); },
  split() { reset(); S.inp.R = 8; },
  rest() { reset(); log(); },
  ten() { reset(); log(); S.ends = Date.now() + 12000; },
  over() { reset(); log(); S.ends = Date.now() + 50; },
  plank() { reset(); $ex('row').sets = [{ w: 55, r: 10 }, { w: 60, r: 10 }, { w: 60, r: 8 }]; S.cur = 'pl'; prefill(); },
  working() { DEMO.plank(); work(45); },
  assumed() { DEMO.plank(); S.inp.t = 45; log(true); },
  jump() { DEMO.plank(); $ex('pl').sets = [{ t: 45 }]; A.go('sc'); },
  pair() { reset(); A.go('cr'); A.pair(); },
  edit() { reset(); S.sheet = 'edit'; },
  last() { reset(); $ex('row').sets = [{ w: 55, r: 10 }, { w: 60, r: 10 }]; prefill(); log(); },
};
document.getElementById('demo').innerHTML = '<option value="">Mockup: show a state</option>' + Object.entries({ set: 'Doing a set (start over)', split: 'Left and right differ', rest: 'Rest', ten: 'Rest, last 10 seconds', over: 'Rest over', plank: 'Plank, ready', working: 'Plank, counting down', assumed: 'Plank, logged by itself', jump: 'Jumped ahead, plank unfinished', pair: 'Making a superset', edit: 'Editing an exercise', last: 'Last set, next-time note' }).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
prefill(); draw(); setInterval(tick, 200);
