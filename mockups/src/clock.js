// List on top, one fixed deck under the thumb. Done first, correct during rest. Rest is a pace clock.
const li = (e) => {
  const now = e.id === S.cur && S.phase !== 'end', g = e.grp ? (mates(e)[0] === e ? ' g1' : ' g2') : '';
  const sets = e.sets.map((s, i) => btn('fix', e.id + ',' + i, (i && s.w === e.sets[0].w ? '' : s.w != null ? s.w + ' × ' : '') + mainText(e, s) + (s.assumed ? '?' : ''), S.fix && S.fix.id === e.id && S.fix.i === i ? 'on' : '')).join('');
  return `<div class="li${now ? ' now' : ''}${full(e) ? ' full' : ''}${g}"${now ? ' data-focus' : ''}>${btn('go', e.id, esc(e.name), 'nm')}
    <span class="res">${sets || `<span>${e.skipped ? 'skipped' : `${e.n} × ${setText(e, e.last[0])}`}</span>`}${e.sets.length && !full(e) ? `<span>${e.n - e.sets.length} left</span>` : ''}</span></div>`;
};
const list = () => `<div class="list" data-keep><div class="li full"><span class="nm">Warm-up</span><span class="res"><span>5 done</span></span></div>${S.ex.map(li).join('')}${btn('add', '', 'Add an exercise', 'add')}</div>`;
const face = () => `<div class="face"><svg viewBox="-100 -100 200 200" aria-hidden="true">${Array.from({ length: 60 }, (_, i) => `<line y1="-98" y2="${i % 5 ? -92 : -84}" stroke-width="${i % 5 ? 1.2 : 3.4}" transform="rotate(${i * 6})"/>`).join('')}</svg><div class="wedge"></div><div class="big" data-t="left"></div></div>`;
const nums = (e, v) => `<div class="nums${v.R != null ? ' lr' : ''}">${[...e.track].map((k) => `<div><b>${v[k]}${k === main(e) && v.R != null ? '/' + v.R : ''}</b><span>${{ w: 'lb', r: 'reps', t: 'sec', d: 'yards' }[k]}</span></div>`).join('')}</div>`;
function view() {
  const e = cur(), bar = `<header><span>${S.phase === 'over' ? 'Rest ended <b data-t="ago"></b> ago' : 'Session B'}</span><span>Finish <b data-t="fin"></b></span></header>`;
  if (S.phase === 'end') return bar + list() + btn('cancel', '', 'Finish workout', 'done');
  if (S.pairing) return `<header class="ask"><b>Pair ${esc(e.name)} with</b>${btn('cancel', '', 'Cancel', 'txt')}</header>${list()}`;
  if (S.sheet) return bar + `<div class="list">${S.sheet === 'add' ? adder() : editor() + btn('pair', '', e.grp ? 'Split the superset' : 'Pair with another exercise', 'pick')}</div>`;
  if (S.phase === 'rest' && !S.peek) {
    const l = lastSet(), j = S.justLogged, le = $ex(j.id);
    // The set just logged is open for correction for the whole rest.
    if (!S.fix) S.fix = { id: j.id, i: j.i };
    return `<section>${face()}</section><div class="adj">${btn('time', -15, '−15')}${btn('time', 15, '+15')}${btn('endrest', '', 'Skip')}</div>
      <div class="logged"><span>${l.assumed ? 'Assumed' : 'Logged'} ${esc(le.name)}${le.sides ? btn('split', '', l.R != null ? 'Same both sides' : 'Left ≠ right', 'txt') : ''}</span>${l.assumed ? btn('still', '', 'Still going', 'still') : ''}<div class="steps n${le.track.length + (l.R != null ? 1 : 0)}">${steppers()}</div></div>${nextTime()}
      <button class="next" data-a="peek"><span>Next: ${esc(e.name)}, set ${e.sets.length + 1} of ${e.n}</span><strong>${setText(e, S.inp)}${e.sides ? ' <small>each side</small>' : ''}</strong></button>`;
  }
  if (S.phase === 'rest') return `<header><b class="mini" data-t="left"></b>${btn('peek', '', 'Back', 'txt')}</header>${list()}`;
  const f = S.fix, fe = tgtEx();
  return bar + list() + `<div class="deck">
    <div class="hd"><h1>${esc(fe.name)}</h1><span>Set ${(f ? f.i : e.sets.length) + 1} of ${fe.n}${fe.sides ? ', each side' : ''}</span></div>
    ${S.phase === 'work' ? `<div class="count" data-t="left"></div>` : f || S.dial ? `<div class="steps n${fe.track.length + (tgt().R != null ? 1 : 0)}">${steppers()}</div>` : `<button class="plain" data-a="dial">${nums(e, S.inp)}</button>`}
    <div class="was"><span>Last ${listText(fe, fe.last)}</span>${fe.note ? `<b>${esc(fe.note)}${fe.tryv && !f ? btn('try', '', 'Use it', 'txt') : ''}</b>` : ''}</div>
    ${S.cues ? cuesBox(e) : ''}<div class="acts">${btn('cues', '', 'Cues', 'txt')}${btn('edit', '', 'Edit', 'txt')}${btn('pair', '', e.grp ? 'Split' : 'Pair', 'txt')}</div></div>${btn('done', '', doneLabel(), 'done')}`;
}
