// One ruled table. Targets are pencilled in; done sets are inked over them.
const cols = () => Math.max(3, ...S.ex.map((e) => e.n));
const short = (e, s) => mainText(e, s).replace(' yd', '');
const cells = (e) => Array.from({ length: cols() }, (_, i) => {
  const s = e.sets[i], on = S.fix && S.fix.id === e.id && S.fix.i === i;
  if (s) return btn('fix', e.id + ',' + i, (s.w != null && s.w !== e.sets[0].w ? `<i>${s.w}</i>` : '') + short(e, s) + (s.assumed ? '<em>?</em>' : ''), 'ink' + (on ? ' on' : ''), `aria-label="Fix set ${i + 1}"`);
  return `<span class="pencil">${i < e.n && !e.skipped ? short(e, e.last[Math.min(i, e.last.length - 1)]) : ''}</span>`;
}).join('');
const tr = (e) => {
  const now = e.id === S.cur && S.phase !== 'end', w = e.sets[0]?.w ?? e.last[0].w, d = e.track.includes('d');
  const g = e.grp ? (mates(e)[0] === e ? ' g1' : ' g2') : '';
  return `<div class="tr${now ? ' now' : ''}${full(e) ? ' full' : ''}${e.skipped ? ' skipped' : ''}${g}">` +
    btn('go', e.id, esc(e.name) + (e.sides || d ? `<small>${[d && 'yards', e.sides && 'each side'].filter(Boolean).join(', ')}</small>` : ''), 'name') +
    `<span class="${e.sets.length ? 'ink' : 'pencil'} w">${e.track.includes('w') ? w : ''}</span>${cells(e)}</div>`;
};
const open = (e) => {
  if (S.sheet === 'edit') return `<div class="open" data-focus>${editor()}</div>`;
  return `<div class="open" data-focus>
    <div class="tr last"><span class="name">Last time</span><span class="w">${e.track.includes('w') ? e.last[0].w : ''}</span>${Array.from({ length: cols() }, (_, j) => `<span>${e.last[j] ? short(e, e.last[j]) : ''}</span>`).join('')}</div>
    ${e.note ? `<div class="note"><b>${esc(e.note)}</b>${e.tryv ? btn('try', '', 'Use it', 'txt') : ''}</div>` : ''}
    ${S.phase === 'work' ? `<div class="count" data-t="left"></div>` : `<div class="steps n${e.track.length + (tgt().R != null ? 1 : 0)}">${steppers()}</div>`}
    <div class="acts">${btn('cues', '', S.cues ? 'Hide cues' : 'Cues', 'txt')}${btn('edit', '', 'Edit', 'txt')}${btn('pair', '', e.grp ? 'Split' : 'Pair', 'txt')}${e.sides ? btn('split', '', tgt().R != null ? 'Same both sides' : 'Left ≠ right', 'txt') : ''}</div>
    ${S.cues ? cuesBox(e) : ''}</div>`;
};
const table = (expand) => `<div class="table" data-keep>
  <button class="tr full wu" data-a="wu"><span class="name">Warm-up</span><span class="sum">${S.wu ? 'Bike, hip circles, band walk, dead hang, empty bar' : '5 of 5 done'}</span></button>
  ${S.ex.map((e) => tr(e) + (expand && e.id === (S.fix ? S.fix.id : S.cur) && !S.pairing ? open(e) : '')).join('')}
  ${S.sheet === 'add' ? adder() : btn('add', '', 'Add an exercise', 'addrow')}</div>`;
const heads = () => `<div class="tr th"><span class="name"></span><span class="w">lb</span>${Array.from({ length: cols() }, (_, i) => `<span>${i + 1}</span>`).join('')}</div>`;
function view() {
  const e = cur();
  if (S.phase === 'end') return `<header><b>Session B</b><span>All sets done</span></header>${heads()}${table(false)}<footer>${btn('cancel', '', 'Finish workout', 'done')}</footer>`;
  if (S.pairing) return `<header class="ask"><b>Pair ${esc(e.name)} with</b>${btn('cancel', '', 'Cancel', 'txt')}</header>${table(false)}`;
  if (S.phase === 'rest' && !S.peek) {
    const l = lastSet(), j = S.justLogged, le = $ex(j.id);
    return `<header><b>Rest</b><span>Finish <b data-t="fin"></b></span></header>
    <section class="rest"><div class="big" data-t="left"></div>
      <div class="next"><span>${esc(e.name)}, set ${e.sets.length + 1} of ${e.n}${e.sides ? ', each side' : ''}</span><strong>${setText(e, S.inp)}</strong>${!e.sets.length && e.note ? `<span>${esc(e.note)}</span>` : ''}</div>
      <div class="logged">${S.fix ? `<div class="steps n${le.track.length}">${steppers()}</div>${btn('done', '', 'Save', 'txt')}` : `<span>${l.assumed ? 'Assumed' : 'Logged'} ${esc(le.name)} ${setText(le, l)}</span>${l.assumed ? btn('still', '', 'Still going', 'still') : btn('fix', j.id + ',' + j.i, 'Fix', 'txt')}`}</div>
      ${nextTime()}</section>
    <footer class="four">${btn('time', -15, '−15')}${btn('time', 15, '+15')}${btn('peek', '', 'Workout')}${btn('endrest', '', 'Skip')}</footer>`;
  }
  if (S.phase === 'rest') return `<header class="pk"><b data-t="left"></b><span>Tap what to do next</span>${btn('peek', '', 'Back', 'txt')}</header>${table(false)}`;
  return `<header>${S.phase === 'over' ? '<span>Rest ended <b data-t="ago"></b> ago</span>' : '<b>Session B</b>'}<span>Finish <b data-t="fin"></b></span></header>${heads()}${table(true)}
    <footer>${btn('done', '', `${doneLabel()}${S.fix ? '' : `<span>Set ${e.sets.length + 1} of ${e.n}</span>`}`, 'done')}</footer>`;
}
