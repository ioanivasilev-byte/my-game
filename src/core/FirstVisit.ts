const KEY = 'blackout.intro.seen';

/** False only on the first visit with this browser. */
export const seenBefore = (() => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
})();

export function markSeen() {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    /* storage off: the film plays again next time */
  }
}
