import { IS_TOUCH } from './Device';

/**
 * The size of the screen the game draws on.
 *
 * iPhone apps opened from the home screen sometimes come back (after Safari restarts the page, or after a
 * turn of the phone) with a viewport that still leaves out the camera and home-bar areas: the page then sits
 * in the top left corner with an empty strip on the right and below. The phone's own dimensions tell the
 * truth there, so they win, and the viewport is asked to measure itself again.
 */
const isIphoneApp = () => /iPhone|iPod/.test(navigator.userAgent) && ((navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches);

/** True when the viewport is smaller than the phone's screen although the app owns all of it. */
function shrunken() {
  if (!IS_TOUCH || !isIphoneApp()) return false;
  const long = Math.max(screen.width, screen.height), short = Math.min(screen.width, screen.height);
  const w = window.innerWidth, h = window.innerHeight;
  // a keyboard on screen makes the window shorter for a good reason
  if (document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement) return false;
  return w > h ? w < long - 1 || h < short - 1 : w < short - 1 || h < long - 1;
}

let fix = false;
export function screenW(): number {
  if (!fix) return window.innerWidth;
  return window.innerWidth > window.innerHeight ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
}
export function screenH(): number {
  if (!fix) return window.innerHeight;
  return window.innerWidth > window.innerHeight ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
}

/** Make the browser lay the page out again under the camera cut-out. */
function nudgeViewport() {
  const meta = document.querySelector<HTMLMetaElement>('meta[name=viewport]');
  if (!meta) return;
  const good = 'width=device-width, initial-scale=1.0, viewport-fit=cover';
  meta.content = 'width=device-width, initial-scale=1.0, viewport-fit=auto';
  requestAnimationFrame(() => (meta.content = good));
}

let last = '';
let nudges = 0;
/** Look at the real size; phones do not always announce a change. */
function check() {
  const wrong = shrunken();
  if (wrong && nudges < 4) {
    nudges++;
    nudgeViewport();
  }
  if (!wrong) nudges = 0;
  fix = wrong;
  const root = document.getElementById('root');
  if (root) {
    root.style.position = wrong ? 'absolute' : '';
    root.style.width = wrong ? `${screenW()}px` : '';
    root.style.height = wrong ? `${screenH()}px` : '';
  }
  if (IS_TOUCH && (window.scrollX || window.scrollY) && !(document.activeElement instanceof HTMLInputElement)) window.scrollTo(0, 0);
  const now = `${screenW()}x${screenH()}`;
  if (now === last) return;
  const first = !last;
  last = now;
  if (!first) window.dispatchEvent(new Event('resize'));
}

if (IS_TOUCH) {
  check();
  window.setInterval(check, 500);
  window.addEventListener('pageshow', check);
  window.addEventListener('orientationchange', () => {
    nudges = 0;
    window.setTimeout(check, 60);
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) check();
  });
}
