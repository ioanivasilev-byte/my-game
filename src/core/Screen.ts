import { IS_TOUCH } from './Device';

/**
 * The size of the screen the game draws on.
 *
 * An iPhone app opened from the home screen owns the whole display, yet the viewport it reports is often too
 * small (without the camera, status-bar or home-bar strip) and changes a few times while the app starts.
 * Following it makes the picture jump and cuts off an edge. The phone's own dimensions never change, so the
 * layout uses those from the first frame, and the page itself is made that large (see `html.app` in the
 * styles) so that nothing is clipped at the reported edge.
 */
const APP = IS_TOUCH && /iPhone|iPod/.test(navigator.userAgent) && ((navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches);

const wide = () => window.innerWidth > window.innerHeight;
const long = () => Math.max(screen.width, screen.height);
const short = () => Math.min(screen.width, screen.height);

export function screenW(): number {
  if (!APP) return window.innerWidth;
  return wide() ? long() : short();
}
export function screenH(): number {
  if (!APP) return window.innerHeight;
  return wide() ? short() : long();
}

const typing = () => document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement;

/** Nothing on the page scrolls as a whole; phones still push it when a keyboard closes or the viewport is short. */
function pin() {
  if ((window.scrollX || window.scrollY) && !typing()) window.scrollTo(0, 0);
}

let last = '';
/** Look at the real size; phones do not always announce a change. */
function check() {
  pin();
  const w = screenW(), h = screenH(), now = `${w}x${h}`;
  if (now === last) return;
  const first = !last;
  last = now;
  if (APP) {
    const root = document.documentElement;
    root.classList.add('app');
    root.style.setProperty('--app-w', `${w}px`);
    root.style.setProperty('--app-h', `${h}px`);
  }
  if (!first) window.dispatchEvent(new Event('resize'));
}

if (IS_TOUCH) {
  check();
  window.setInterval(check, 500);
  window.addEventListener('pageshow', check);
  window.addEventListener('scroll', pin);
  window.addEventListener('orientationchange', () => window.setTimeout(check, 60));
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) check();
  });
}
