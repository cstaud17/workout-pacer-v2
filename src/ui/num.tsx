// A number to type on the iPhone keypad. While it has focus, what I typed is mine: screen updates,
// timers and saves never replace it or close the keypad. − / + still work while it is focused.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { typing } from '../store';

interface Props {
  value: number;
  onChange: (n: number) => void;
  label: string;
  decimals?: boolean;
  min?: number;
  max?: number;
  /** How it reads when not being typed in, such as 1:30 for seconds. */
  show?: (n: number) => string;
  id?: string;
}

let focusedCount = 0;
function setTyping(on: boolean) {
  focusedCount = Math.max(0, focusedCount + (on ? 1 : -1));
  typing.on = focusedCount > 0;
  document.body.classList.toggle('typing', typing.on);
}

/** Long values get smaller type, sized from the cell's width (see .step input in style.css), so 167.5 fits. A point or colon is half a digit wide. */
const fit = (text: string) => ({ '--len': Math.max(2, text.length - (text.match(/[.,:]/g)?.length ?? 0) / 2) });

/** Keeps the field above the keypad: the page is sized to what is visible, then the field scrolled into view. */
function keepInView(el: HTMLElement) {
  const go = () => {
    window.scrollTo(0, 0);
    el.scrollIntoView({ block: 'nearest' });
    // The unit under the number stays in view with it.
    const box = el.closest('#list, .page');
    if (box) {
      const r = (el.closest('.step') ?? el).getBoundingClientRect(), b = box.getBoundingClientRect();
      if (r.bottom > b.bottom - 12) box.scrollTop += r.bottom - b.bottom + 24;
      if (r.top < b.top + 8) box.scrollTop -= b.top - r.top + 24;
    }
  };
  for (const t of [50, 300, 600]) setTimeout(go, t);
}

export function Num({ value, onChange, label, decimals, min = 0, max = 99999, show, id }: Props) {
  const [text, setText] = useState<string | null>(null);
  const sent = useRef(value);
  const focused = useRef(false);

  // A − or + tap while typing replaces the text with the new value. Decided here, not in an
  // effect, so it can never compare against a value that has since moved on.
  let typed = text;
  if (text !== null && value !== sent.current) {
    sent.current = value;
    typed = String(value);
    setText(typed);
  }
  useLayoutEffect(() => () => {
    if (focused.current) setTyping(false);
  }, []);

  const shown = typed ?? (show ? show(value) : String(Math.round(value * 10) / 10));
  return (
    <input
      id={id}
      value={shown}
      style={fit(shown)}
      inputMode={decimals ? 'decimal' : 'numeric'}
      pattern={decimals ? undefined : '[0-9]*'}
      enterKeyHint="done"
      autoComplete="off"
      aria-label={label}
      onFocus={(e) => {
        sent.current = value;
        setText(String(Math.round(value * 10) / 10));
        if (!focused.current) setTyping(true);
        focused.current = true;
        const el = e.currentTarget;
        el.select();
        // Selecting also focuses, so never after I've already left the field.
        setTimeout(() => document.activeElement === el && el.select(), 0);
        keepInView(el);
      }}
      onInput={(e) => {
        const t = e.currentTarget.value;
        setText(t);
        const n = parseFloat(t.replace(',', '.'));
        if (Number.isFinite(n) && n >= min && n <= max) {
          const v = decimals ? Math.round(n * 10) / 10 : Math.round(n);
          sent.current = v;
          onChange(v);
        }
      }}
      onBlur={() => {
        if (focused.current) setTyping(false);
        focused.current = false;
        setText(null);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}

/** − number +, with its unit under the number where `under` is given. */
export function Stepper(p: Props & { step: number; under?: string; /** Where − and + go, when that isn't one step away. */ next?: (d: 1 | -1) => number }) {
  const bump = (d: 1 | -1) => {
    const v = p.next ? p.next(d) : Math.min(p.max ?? 99999, Math.max(p.min ?? 0, Math.round((p.value + d * p.step) * 10) / 10));
    p.onChange(v);
  };
  return (
    <div class="step">
      <button type="button" aria-label={`less ${p.label}`} onPointerDown={(e) => e.preventDefault()} onClick={() => bump(-1)}>−</button>
      <b><Num {...p} /></b>
      <button type="button" aria-label={`more ${p.label}`} onPointerDown={(e) => e.preventDefault()} onClick={() => bump(1)}>+</button>
      {p.under && <i>{p.under}</i>}
    </div>
  );
}
