import { IS_TOUCH } from './Device';
import { settings } from './Settings';

/**
 * Vibration. Android has a real API; iPhones have none for web pages, so there we only try the tick
 * that Safari gives its own switches, which newer versions may ignore.
 */
export type Buzz = 'shot' | 'heavyShot' | 'hit' | 'head' | 'kill' | 'hurt' | 'boom' | 'tap';

const PATTERN: Record<Buzz, number | number[]> = {
  shot: 9,
  heavyShot: 26,
  hit: 16,
  head: [16, 28, 20],
  kill: [28, 36, 55],
  hurt: 42,
  boom: [90, 30, 40],
  tap: 6,
};
/** A weaker buzz must not cut off a stronger one that is still running. */
const RANK: Record<Buzz, number> = { tap: 0, shot: 1, heavyShot: 2, hit: 3, head: 4, hurt: 4, kill: 5, boom: 5 };

export const VIBRATES = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
const IOS = IS_TOUCH && !VIBRATES;

let busyUntil = 0, busyRank = 0;
let label: HTMLLabelElement | null = null;

function iosTick() {
  if (!label) {
    label = document.createElement('label');
    label.setAttribute('aria-hidden', 'true');
    label.style.cssText = 'position:fixed;left:-99px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.tabIndex = -1;
    box.setAttribute('switch', '');
    label.appendChild(box);
    document.body.appendChild(label);
  }
  label.click();
}

export function buzz(kind: Buzz) {
  if (!IS_TOUCH || !settings.get().vibration) return;
  const now = performance.now(), rank = RANK[kind];
  if (now < busyUntil && rank < busyRank) return;
  const p = PATTERN[kind];
  const len = typeof p === 'number' ? p : p.reduce((a, b) => a + b, 0);
  if (IOS) {
    // one kind of tick only: keep it for what matters, and never faster than it can be felt
    if (rank < 3 && kind !== 'tap') return;
    if (now < busyUntil) return;
    iosTick();
    busyUntil = now + 90;
    busyRank = rank;
    return;
  }
  navigator.vibrate(p);
  busyUntil = now + len;
  busyRank = rank;
}
