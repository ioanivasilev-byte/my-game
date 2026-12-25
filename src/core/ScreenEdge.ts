import { screenH, screenW } from './Screen';
import { IS_TOUCH } from './Device';
import { settings } from './Settings';

/**
 * Side margins that keep everything clear of the phone's camera cut-out (Dynamic Island, notch, punch hole)
 * and rounded corners. Both sides get the same margin so the crosshair stays in the middle of the screen.
 */
let probe: HTMLDivElement | null = null;

/** The cut-out size reported by the browser, in CSS pixels. */
function reportedInset(): number {
  if (!probe) {
    probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;left:0;top:0;width:0;height:0;padding-left:env(safe-area-inset-left,0px);padding-right:env(safe-area-inset-right,0px)';
    document.body.appendChild(probe);
  }
  const cs = getComputedStyle(probe);
  return Math.max(parseFloat(cs.paddingLeft) || 0, parseFloat(cs.paddingRight) || 0);
}

/** Margin for the automatic setting. */
export function autoInset(): number {
  if (!IS_TOUCH || screenW() <= screenH()) return 0;
  const r = reportedInset();
  if (r > 0) return Math.min(100, Math.round(r));
  // inside a frame the browser reports nothing: a tall iPhone whose page spans the whole long side is under the camera
  const long = Math.max(screen.width, screen.height), short = Math.min(screen.width, screen.height);
  if (/iPhone/.test(navigator.userAgent) && long / short > 2 && screenW() >= long - 2) return 62;
  return 0;
}

/** Side margin in CSS pixels on each side. */
export function edgeInset(): number {
  if (screenW() <= screenH()) return 0;
  const v = settings.get().edgeSize;
  return v < 0 ? autoInset() : v;
}

let edgeToEdge = false;
/** The film runs to the edges of the screen even where the dark frames are on; buttons still keep the margin. */
export function setEdgeToEdge(on: boolean) {
  if (edgeToEdge === on) return false;
  edgeToEdge = on;
  return true;
}
/** How much of the margin is an opaque frame that the picture stays out of (0 when the picture runs edge to edge). */
export function frameInset(): number {
  return settings.get().edgeFrame && !edgeToEdge ? edgeInset() : 0;
}

export const viewWidth = () => Math.max(1, screenW() - 2 * frameInset());
export const viewHeight = () => screenH();
