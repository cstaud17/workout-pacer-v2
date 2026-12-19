// The workout as a strip map: each stop's length is its time. The strip never leaves the screen.
const mins = (e) => (e.n * (setSecs(e) + (e.grp ? e.rest / 2 : e.rest))) / 60;
const stop = (e) => {
  const now = e.id === S.cur && S.phase !== 'end', g = e.grp ? (mates(e)[0] === e ? ' g1' : ' g2') : '';
  return `<button class="stop${now ? ' now' : ''}${full(e) ? ' full' : ''}${g}" data-a="go" data-v="${e.id}" style="flex:${(full(e) ? 2.2 : Math.max(3.4, mins(e))).toFixed(1)} 0 48px"${now ? ' data-focus' : ''}>
    <span class="ticks">${Array.from({ length: e.n }, (_, i) => `<i class="${e.sets[i] ? (e.sets[i].assumed ? 'a' : 'd') : now && i === e.sets.length ? 'h' : ''}"></i>`).join('')}</span>
    <span class="nm">${esc(e.name)}<small>${e.skipped ? 'Skipped' : e.sets.length ? listText(e, e.sets) : e.n + ' × ' + setText(e, e.last[0])}</small></span></button>`;
};
const strip = () => `<nav data-keep><button class="stop full wu" data-a="wu" style="flex:1 0 34px"><span class="ticks"><i class="d"></i></span><span class="nm">Warm-up</span></button>${S.ex.map(stop).join('')}
  ${btn('add', '', 'Add', 'add')}<div class="fin"><span>Finish</span><b data-t="fin"></b></div></nav>`;
const ruler = (k) => {
  const o = tgt(), key = k === 'R' ? main(tgtEx()) : k, v = k === 'R' ? o.R : o[k], st = STEP[key];
  const side = o.R != null && k !== 'w' ? (k === 'R' ? 'Right ' : 'Left ') : '', u = side + { w: 'lb', r: 'reps', t: 'seconds', d: 'yards' }[key];
  return `<div class="dim"><label><input id="in-${k}" data-k="${k}" inputmode="decimal" value="${v}" aria-label="${u}" style="width:${(String(v).length * 0.58 + 0.04).toFixed(2)}em"><span>${u}</span></label>
  <div class="ruler">${[-2, -1, 0, 1, 2].map((i) => (v + i * st < 0 ? '<span></span>' : btn('val', k + ',' + (v + i * st), v + i * st, i ? '' : 'on'))).join('')}</div></div>`;
};
const rulers = () => [...tgtEx().track].map(ruler).join('') + (tgt().R != null ? ruler('R') : '');
const doneSets = (e) => `<div class="sets">${e.sets.map((s, i) => btn('fix', e.id + ',' + i, setText(e, s) + (s.assumed ? ' ?' : ''), S.fix && S.fix.id === e.id && S.fix.i === i ? 'on' : '')).join('')}</div>`;
function pane() {
  const c = cur();
  if (S.phase === 'end') return `<h1>All sets done</h1><div class="sp"></div>${btn('cancel', '', 'Finish', 'done')}`;
  if (S.pairing) return `<h1>Pair ${esc(c.name)} with</h1><p>Tap a stop on the left. Sets already done stay done.</p><div class="sp"></div>${btn('cancel', '', 'Cancel', 'done')}`;
  if (S.sheet === 'edit') return editor() + btn('pair', '', c.grp ? 'Split the superset' : 'Pair with another', 'wide');
  if (S.sheet === 'add') return adder();
  const open = S.openDone && $ex(S.openDone);
  if (open && S.phase !== 'work' && !S.fix) return `<h1>${esc(open.name)}</h1><p>Tap a set to fix it</p>${doneSets(open)}<div class="sp"></div>${btn('go', open.id, 'Back', 'done')}`;
  if (S.phase === 'rest') {
    const l = lastSet(), j = S.justLogged, le = $ex(j.id);
    return `<div class="big" data-t="left"></div><div class="adj">${btn('time', -15, '−15')}${btn('time', 15, '+15')}${btn('endrest', '', 'Skip')}</div>
    <div class="next"><span>Next, set ${c.sets.length + 1} of ${c.n}</span><h1>${esc(c.name)}</h1><strong>${setText(c, S.inp)}</strong>${c.sides ? '<span>each side</span>' : ''}${!c.sets.length && c.note ? `<span>${esc(c.note)}</span>` : ''}</div><div class="sp"></div>
    ${nextTime()}<div class="logged">${S.fix ? rulers() + btn('done', '', 'Save', 'wide') : `<span>${l.assumed ? 'Assumed' : 'Logged'} ${setText(le, l)}</span>${l.assumed ? btn('still', '', 'Still going', 'wide') : btn('fix', j.id + ',' + j.i, 'Fix', 'txt')}`}</div>`;
  }
  const e = tgtEx();
  return `${S.phase === 'over' ? `<div class="ended">Rest ended <b data-t="ago"></b> ago</div>` : ''}
    <h1>${esc(e.name)}</h1><p>Set ${(S.fix ? S.fix.i : e.sets.length) + 1} of ${e.n}${e.sides ? ', each side' : ''}</p>
    ${S.cues ? cuesBox(e) : `<dl><dt>Last</dt><dd>${listText(e, e.last)}</dd>${e.note ? `<dt>Note</dt><dd><b>${esc(e.note)}</b>${e.tryv ? btn('try', '', 'Use it', 'txt') : ''}</dd>` : ''}${e.sets.length ? `<dt>Today</dt><dd>${doneSets(e)}</dd>` : ''}</dl>`}
    <div class="sp"></div>
    ${S.phase === 'work' ? '<div class="big" data-t="left"></div>' : rulers()}
    <div class="acts">${btn('cues', '', 'Cues', 'txt')}${btn('edit', '', 'Edit', 'txt')}${btn('pair', '', e.grp ? 'Split' : 'Pair', 'txt')}${e.sides ? btn('split', '', tgt().R != null ? 'L = R' : 'L ≠ R', 'txt') : ''}</div>
    ${btn('done', '', doneLabel(), 'done')}`;
}
const view = () => `<div class="map">${strip()}<main>${pane()}</main></div>`;
