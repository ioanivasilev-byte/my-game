import { IS_TOUCH } from './Device';
import { settings } from './Settings';

/**
 * Phones restart a page that uses too much memory, without a word to the page itself. A match leaves a mark
 * while it is on screen; finding the mark at start-up means the last one was cut short, and the game then
 * switches to its memory saver and says so.
 */
const KEY = 'blackout.inmatch';
let live = false;
const write = (on: boolean) => {
  try {
    if (on) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    /* storage is off */
  }
};

export function matchRunning(on: boolean) {
  if (!IS_TOUCH || live === on) return;
  live = on;
  write(on && !document.hidden);
}

/** Set when the last visit ended in a restart during a match. */
export let recovered = false;

export function checkLastRun() {
  if (!IS_TOUCH) return;
  try {
    recovered = localStorage.getItem(KEY) === '1';
  } catch {
    /* storage is off */
  }
  write(false);
  if (recovered) settings.set({ memorySaver: true });
  // leaving the app or closing it is not a crash
  document.addEventListener('visibilitychange', () => live && write(!document.hidden));
  window.addEventListener('pagehide', () => write(false));
}
export const dismissRecovered = () => (recovered = false);
