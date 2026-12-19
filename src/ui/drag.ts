// Dragging blocks by their grip. The top and bottom quarter of a block move it before or after;
// the middle makes a superset. Near the list's edges, the list scrolls.
// The grip has touch-action:none and the touchstart is cancelled, so a drag never scrolls or selects text.

export type Drop = { pair: string } | { target: string; after: boolean };

interface Drag {
  ids: string[];
  src: HTMLElement;
  ghost: HTMLElement;
  y: number;
  pid: number;
  to: Drop | null;
  list: HTMLElement;
  raf: number;
}

let D: Drag | null = null;

function clear() {
  document.querySelectorAll('.pair').forEach((n) => n.classList.remove('pair'));
  document.getElementById('mark')?.remove();
}

function aim(y: number) {
  if (!D) return;
  clear();
  D.to = null;
  const units = [...D.list.querySelectorAll<HTMLElement>('[data-unit]')].filter((u) => !u.contains(D!.src) && !D!.src.contains(u));
  if (!units.length) return;
  const own = D.src.getBoundingClientRect();
  if (y >= own.top && y <= own.bottom) return; // over itself: no change
  let u = units.find((n) => {
    const r = n.getBoundingClientRect();
    return y >= r.top - 4 && y <= r.bottom + 4;
  });
  if (!u) u = y < units[0]!.getBoundingClientRect().top ? units[0]! : units.filter((n) => n.getBoundingClientRect().bottom < y).at(-1) ?? units[0]!;
  const r = u.getBoundingClientRect();
  const p = (y - r.top) / r.height;
  const ids = u.dataset.unit!.split(',');
  if (p > 0.24 && p < 0.76 && D.ids.length === 1 && u.dataset.pairable !== 'no') {
    u.classList.add('pair');
    D.to = { pair: ids[0]! };
    return;
  }
  const after = p >= 0.5;
  D.to = { target: after ? ids.at(-1)! : ids[0]!, after };
  const m = document.createElement('div');
  m.id = 'mark';
  m.style.cssText = `left:${r.left}px;width:${r.width}px;top:${(after ? r.bottom : r.top - 7) + 0.5}px`;
  document.body.append(m);
}

function scrollLoop() {
  if (!D) return;
  const r = D.list.getBoundingClientRect();
  const edge = 60;
  const v = D.y < r.top + edge ? -Math.ceil((r.top + edge - D.y) / 6) : D.y > r.bottom - edge ? Math.ceil((D.y - (r.bottom - edge)) / 6) : 0;
  if (v) {
    D.list.scrollTop += Math.max(-14, Math.min(14, v));
    aim(D.y);
  }
  D.raf = requestAnimationFrame(scrollLoop);
}

/** Wires dragging on a list. `drop` is called with what to do. Returns an unhook function. */
export function dragList(list: HTMLElement, names: (ids: string[]) => string, drop: (ids: string[], to: Drop) => void): () => void {
  const touchStart = (e: TouchEvent) => {
    if ((e.target as HTMLElement).closest?.('[data-grip]')) e.preventDefault();
  };
  const down = (e: PointerEvent) => {
    const g = (e.target as HTMLElement).closest<HTMLElement>('[data-grip]');
    if (!g || D || e.button > 0) return;
    e.preventDefault();
    const ids = g.dataset.grip!.split(',');
    const src = (ids.length > 1 ? g.closest('.unit') : g.closest('[data-unit]') && g.closest('.unit')?.querySelectorAll('.ex').length === 1 ? g.closest('.unit') : g.closest('.ex')) as HTMLElement;
    const r = src.getBoundingClientRect();
    const ghost = document.createElement('div');
    ghost.className = 'ghost';
    const nm = document.createElement('span');
    nm.className = 'nm';
    nm.textContent = names(ids);
    ghost.append(nm);
    ghost.style.cssText = `left:${r.left}px;width:${r.width}px;top:${e.clientY - 28}px`;
    document.body.append(ghost);
    document.body.classList.add('dragging');
    src.classList.add('lift');
    try {
      g.setPointerCapture(e.pointerId);
    } catch { /* not all browsers */ }
    D = { ids, src, ghost, y: e.clientY, pid: e.pointerId, to: null, list, raf: 0 };
    D.raf = requestAnimationFrame(scrollLoop);
  };
  const move = (e: PointerEvent) => {
    if (!D || e.pointerId !== D.pid) return;
    e.preventDefault();
    D.y = e.clientY;
    D.ghost.style.top = `${e.clientY - 28}px`;
    aim(e.clientY);
  };
  const end = (ok: boolean) => (e: PointerEvent) => {
    if (!D || e.pointerId !== D.pid) return;
    const { ids, to, ghost, src, raf } = D;
    cancelAnimationFrame(raf);
    ghost.remove();
    clear();
    src.classList.remove('lift');
    document.body.classList.remove('dragging');
    D = null;
    if (ok && to) drop(ids, to);
  };
  const up = end(true), cancel = end(false);
  list.addEventListener('touchstart', touchStart, { passive: false });
  list.addEventListener('pointerdown', down);
  document.addEventListener('pointermove', move, { passive: false });
  document.addEventListener('pointerup', up);
  document.addEventListener('pointercancel', cancel);
  return () => {
    list.removeEventListener('touchstart', touchStart);
    list.removeEventListener('pointerdown', down);
    document.removeEventListener('pointermove', move);
    document.removeEventListener('pointerup', up);
    document.removeEventListener('pointercancel', cancel);
  };
}
