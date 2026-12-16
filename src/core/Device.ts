/**
 * Touch devices (phones, tablets) get on-screen controls, a scaled interface and lighter graphics.
 * `?touch=1` / `?touch=0` in the address forces the choice (handy for testing on a computer).
 */
function detectTouch(): boolean {
  const forced = new URLSearchParams(location.search).get('touch');
  if (forced === '1') return true;
  if (forced === '0') return false;
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return coarse && (navigator.maxTouchPoints ?? 0) > 0;
}

export const IS_TOUCH = detectTouch();
if (IS_TOUCH) document.documentElement.classList.add('touch');

/** Fullscreen and landscape where the browser allows it (must run inside a tap). */
export function goImmersive() {
  if (!IS_TOUCH) return;
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  try {
    if (!document.fullscreenElement) {
      if (el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
      else el.webkitRequestFullscreen?.();
    }
  } catch {
    /* not allowed here */
  }
  const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
  o?.lock?.('landscape').catch(() => {});
}
