// Things only a real iPhone can confirm: sound over music, keeping the screen on, the keypad's room.
// Each one fails quietly here and shows its state, so a tap never waits on it.
import { useEffect, useState } from 'preact/hooks';

interface AudioSession { type: string }
let context: AudioContext | undefined;

/** Beeps with Web Audio, over music ('ambient' mixes with it, and obeys the silent switch). From V1's sound.ts. */
async function audio(fromTap: boolean): Promise<AudioContext | undefined> {
  try {
    const session = (navigator as Navigator & { audioSession?: AudioSession }).audioSession;
    if (session && session.type !== 'ambient') session.type = 'ambient';
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return undefined;
    context ??= new AC();
    if (context.state !== 'running') await Promise.race([context.resume().catch(() => undefined), new Promise((r) => setTimeout(r, 500))]);
    if (context.state !== 'running' && fromTap) {
      // A lock, a call or a music change can leave iPhone sound stuck; a fresh context made in a tap works again.
      void context.close().catch(() => undefined);
      context = new AC();
      await Promise.race([context.resume().catch(() => undefined), new Promise((r) => setTimeout(r, 500))]);
    }
    return context;
  } catch {
    return undefined;
  }
}

/** Call from taps: phones keep sound locked until one. Never awaited by the tap. */
export function unlockSound() {
  void audio(true);
}

export type Beep = 'end' | 'warn' | 'go';
/** Returns false if the phone wouldn't play it. */
export async function beep(kind: Beep): Promise<boolean> {
  const a = await audio(false);
  if (!a || a.state !== 'running') return false;
  try {
    const start = a.currentTime + 0.02;
    const offsets = kind === 'end' ? [0, 0.25, 0.5] : [0];
    for (const off of offsets) {
      const o = a.createOscillator();
      const g = a.createGain();
      o.frequency.value = kind === 'warn' ? 660 : 880;
      g.gain.setValueAtTime(0.0001, start + off);
      g.gain.exponentialRampToValueAtTime(0.7, start + off + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, start + off + 0.18);
      o.connect(g).connect(a.destination);
      o.start(start + off);
      o.stop(start + off + 0.2);
    }
    return true;
  } catch {
    return false;
  }
}

export type WakeStatus = 'off' | 'on' | 'released' | 'unsupported' | 'failed';

/** Keeps the screen on while `active`; the phone drops the lock when hidden, so it is taken again. From V1's useWakeLock.ts. */
export function useWakeLock(active: boolean): WakeStatus {
  const [status, setStatus] = useState<WakeStatus>('off');
  useEffect(() => {
    if (!active) return setStatus('off');
    if (!('wakeLock' in navigator)) return setStatus('unsupported');
    let cancelled = false, requesting = false;
    let lock: WakeLockSentinel | undefined;
    const acquire = async () => {
      if (cancelled || requesting || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      requesting = true;
      try {
        const taken = await navigator.wakeLock.request('screen');
        if (cancelled) return void (await taken.release());
        lock = taken;
        setStatus('on');
        taken.addEventListener('release', () => !cancelled && setStatus('released'));
      } catch {
        if (!cancelled) setStatus('failed');
      } finally {
        requesting = false;
      }
    };
    void acquire();
    // iOS may refuse until a tap; try again on the next one.
    const again = () => void acquire();
    document.addEventListener('visibilitychange', again);
    document.addEventListener('pointerup', again);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', again);
      document.removeEventListener('pointerup', again);
      void lock?.release().catch(() => undefined);
    };
  }, [active]);
  return status;
}

/** Sizes the page to what the keypad leaves visible. */
export function trackViewport() {
  const vv = window.visualViewport;
  if (!vv) return;
  const set = () => {
    document.documentElement.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
    if (vv.offsetTop > 0) window.scrollTo(0, 0);
  };
  vv.addEventListener('resize', set);
  vv.addEventListener('scroll', set);
  set();
}

/** True when running from the home screen. */
export const installed = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
