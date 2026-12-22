// A button that needs a short press and hold, so a brush of the screen never moves the workout on.
// It fills while held; letting go early, or sliding off, cancels.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

export const HOLD_MS = 500;
/** How far the finger may slide past the button's edge. */
const SLOP = 14;

interface Props {
  onHold: () => void;
  class?: string;
  children: ComponentChildren;
  /** The small text at the side; after a tap that was too short, `hint` takes its place for a moment. */
  sub?: string;
  hint?: string;
}

export function HoldButton({ onHold, class: cls = '', children, sub, hint }: Props) {
  const [down, setDown] = useState(false);
  const [short, setShort] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(onHold);
  latest.current = onHold;
  const stop = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    setDown(false);
  };
  useEffect(() => () => {
    clearTimeout(timer.current);
    clearTimeout(hintTimer.current);
  }, []);
  const early = () => {
    if (!timer.current) return;
    stop();
    setShort(true);
    clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setShort(false), 1600);
  };
  const text = short && hint ? hint : sub;
  return (
    <button
      type="button"
      class={`holdb ${cls}${down ? ' down' : ''}`}
      style={{ '--hold': `${HOLD_MS}ms` }}
      onPointerDown={(e) => {
        if (e.button > 0 || timer.current) return;
        // Keeps telling this button where the finger is after it slides off.
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch { /* the finger already lifted */ }
        setShort(false);
        setDown(true);
        timer.current = setTimeout(() => {
          stop();
          latest.current();
        }, HOLD_MS);
      }}
      onPointerMove={(e) => {
        if (!timer.current) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientX < r.left - SLOP || e.clientX > r.right + SLOP || e.clientY < r.top - SLOP || e.clientY > r.bottom + SLOP) stop();
      }}
      onPointerUp={early}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      // A keyboard or VoiceOver press has no finger to hold down.
      onClick={(e) => e.detail === 0 && latest.current()}
    >
      <i class="hf" />
      <span class="hl">{children}</span>
      {text && <span class="hs">{text}</span>}
    </button>
  );
}
