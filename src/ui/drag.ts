// Dragging exercises: press and hold a row for half a second and it lifts; then the finger moves it.
// The top and bottom edge of a row drop before or after it; the middle makes a superset. Near the
// list's edges the list scrolls by itself.
// Until the row lifts nothing is held back, so any normal swipe scrolls. From then on touchmove is
// cancelled, so the list can't scroll under the finger.

export type Drop = { pair: string } | { target: string; after: boolean };

export interface DragOptions {
  names: (ids: string[]) => string;
  /** What dropping here would change besides the order, such as joining the warm-up. */
  hint: (ids: string[], to: Drop) => string;
  drop: (ids: string[], to: Drop) => void;
}

export const LIFT_MS = 500;
/** A finger that moves this far before the row lifts is scrolling. */
const SLOP = 8;
/** The lifted row rides above the finger, so what's under it stays readable. */
const RIDE = 78;

interface Press { row: HTMLElement; x: number; y: number; pid: number; timer: ReturnType<typeof setTimeout> }
interface Drag { ids: string[]; src: HTMLElement; ghost: HTMLElement; hint: HTMLElement; y: number; from: number; pid: number; to: Drop | null; raf: number }

export function dragList(list: HTMLElement, o: DragOptions): () => void {
  let P: Press | null = null;
  let D: Drag | null = null;
  let droppedAt = 0;

  const clear = () => {
    list.querySelectorAll('.pair').forEach((n) => n.classList.remove('pair'));
    document.getElementById('mark')?.remove();
  };
  const release = () => {
    if (!P) return;
    clearTimeout(P.timer);
    P.row.classList.remove('hold');
    P = null;
  };

  const aim = () => {
    if (!D) return;
    const { y, src, ids } = D;
    clear();
    D.to = null;
    D.hint.textContent = '';
    const own = src.getBoundingClientRect();
    const units = [...list.querySelectorAll<HTMLElement>('[data-unit]')].filter((u) => !u.contains(src));
    if (!units.length || (y >= own.top && y <= own.bottom)) return; // over itself: no change
    const boxes = units.map((u) => ({ u, r: u.getBoundingClientRect() }));
    const hit = boxes.find(({ r }) => y >= r.top - 5 && y <= r.bottom + 5)
      ?? boxes.filter(({ r }) => r.bottom < y).at(-1) ?? boxes[0]!;
    const { u, r } = hit;
    const theirs = u.dataset.unit!.split(',');
    const edge = Math.max(16, Math.min(56, r.height * 0.28));
    if (y > r.top + edge && y < r.bottom - edge && ids.length === 1) {
      u.classList.add('pair');
      D.to = { pair: theirs[0]! };
    } else {
      const after = y > r.top + r.height / 2;
      D.to = { target: after ? theirs.at(-1)! : theirs[0]!, after };
      const m = document.createElement('div');
      m.id = 'mark';
      m.style.cssText = `left:${r.left}px;width:${r.width}px;top:${(after ? r.bottom : r.top) - 3}px`;
      document.body.append(m);
    }
    D.hint.textContent = o.hint(ids, D.to);
  };

  const scrollLoop = () => {
    if (!D) return;
    const r = list.getBoundingClientRect();
    const near = 56;
    // A row lifted right at an edge doesn't scroll the list until the finger heads that way.
    if (D.y > r.top + near && D.y < r.bottom - near) D.from = NaN;
    const still = Math.abs(D.y - D.from) < 14 || (D.y < r.top + near ? D.y > D.from : D.y < D.from);
    const v = still ? 0 : D.y < r.top + near ? (D.y - r.top - near) / 6 : D.y > r.bottom - near ? (D.y - r.bottom + near) / 6 : 0;
    if (v) {
      list.scrollTop += Math.max(-12, Math.min(12, v));
      aim();
    }
    D.raf = requestAnimationFrame(scrollLoop);
  };

  const lift = () => {
    if (!P) return;
    const { row, y, pid } = P;
    release();
    if (!row.isConnected) return;
    const ids = row.dataset.grip!.split(',');
    const unit = row.closest<HTMLElement>('.unit')!;
    const src = ids.length > 1 || unit.querySelectorAll('.ex').length < 2 ? unit : row.closest<HTMLElement>('.ex') ?? unit;
    const r = row.getBoundingClientRect();
    const ghost = document.createElement('div');
    ghost.className = 'ghost';
    const name = document.createElement('b');
    name.textContent = o.names(ids);
    const hint = document.createElement('small');
    ghost.append(name, hint);
    ghost.style.cssText = `left:${r.left + 6}px;width:${r.width - 12}px;top:${y - RIDE}px`;
    document.body.append(ghost);
    document.body.classList.add('dragging');
    src.classList.add('lift');
    D = { ids, src, ghost, hint, y, from: y, pid, to: null, raf: requestAnimationFrame(scrollLoop) };
  };

  const down = (e: PointerEvent) => {
    release();
    const t = e.target as HTMLElement;
    const row = t.closest<HTMLElement>('[data-grip]');
    // The name is part of the row; its other buttons are only buttons.
    if (!row || D || e.button > 0 || !e.isPrimary || t.closest('button:not(.nm),input,select,textarea')) return;
    row.classList.add('hold');
    P = { row, x: e.clientX, y: e.clientY, pid: e.pointerId, timer: setTimeout(lift, LIFT_MS) };
  };
  const move = (e: PointerEvent) => {
    if (P && e.pointerId === P.pid && Math.hypot(e.clientX - P.x, e.clientY - P.y) > SLOP) release();
    if (!D || e.pointerId !== D.pid) return;
    D.y = e.clientY;
    D.ghost.style.top = `${e.clientY - RIDE}px`;
    aim();
  };
  const end = (ok: boolean) => (e?: PointerEvent) => {
    release();
    if (!D || (e && e.pointerId !== D.pid)) return;
    const { ids, to, ghost, src, raf } = D;
    cancelAnimationFrame(raf);
    ghost.remove();
    clear();
    src.classList.remove('lift');
    document.body.classList.remove('dragging');
    D = null;
    droppedAt = Date.now();
    if (ok && to) o.drop(ids, to);
  };
  const up = end(true), cancel = end(false);
  const touchMove = (e: TouchEvent) => {
    if (D && e.cancelable) e.preventDefault();
  };
  // Letting go must not also count as a tap on the row.
  const click = (e: MouseEvent) => {
    if (Date.now() - droppedAt > 400) return;
    e.stopPropagation();
    e.preventDefault();
  };
  const menu = (e: Event) => (P || D) && e.preventDefault();
  const hidden = () => document.visibilityState !== 'visible' && cancel();

  list.addEventListener('pointerdown', down);
  list.addEventListener('scroll', release);
  // Not passive, and there from the start: iOS decides early whether a touch can be cancelled.
  list.addEventListener('touchmove', touchMove, { passive: false });
  list.addEventListener('click', click, true);
  list.addEventListener('contextmenu', menu);
  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', up);
  document.addEventListener('pointercancel', cancel);
  document.addEventListener('visibilitychange', hidden);
  return () => {
    cancel();
    list.removeEventListener('pointerdown', down);
    list.removeEventListener('scroll', release);
    list.removeEventListener('touchmove', touchMove);
    list.removeEventListener('click', click, true);
    list.removeEventListener('contextmenu', menu);
    document.removeEventListener('pointermove', move);
    document.removeEventListener('pointerup', up);
    document.removeEventListener('pointercancel', cancel);
    document.removeEventListener('visibilitychange', hidden);
  };
}
