// A question before something that can't be undone, with buttons that say what they do.
import { useEffect, useState } from 'preact/hooks';

export interface Question {
  title: string;
  text: string[];
  yes: string;
  no?: string;
  /** Runs inside the tap, so it may open another app. */
  onYes: () => void;
}

let show: ((q: Question | null) => void) | undefined;
export const ask = (q: Question) => show?.(q);

export function Ask() {
  const [q, setQ] = useState<Question | null>(null);
  useEffect(() => {
    show = setQ;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setQ(null);
    document.addEventListener('keydown', esc);
    return () => {
      show = undefined;
      document.removeEventListener('keydown', esc);
    };
  }, []);
  if (!q) return null;
  return (
    <div id="ask" role="alertdialog" aria-modal="true" aria-label={q.title}>
      <div class="box">
        <b>{q.title}</b>
        {q.text.map((t) => <p key={t}>{t}</p>)}
        <button type="button" class="btn dgs" onClick={() => { setQ(null); q.onYes(); }}>{q.yes}</button>
        <button type="button" class="btn" ref={(el) => el?.focus({ preventScroll: true })} onClick={() => setQ(null)}>{q.no ?? 'Cancel'}</button>
      </div>
    </div>
  );
}
