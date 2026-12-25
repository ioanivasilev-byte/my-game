import { IS_TOUCH } from '../core/Device';
import { screenH, screenW } from '../core/Screen';
import { useEffect, useReducer, useState, useSyncExternalStore } from 'react';
import type { Store } from '../core/Store';
import { settings } from '../core/Settings';
import { edgeInset, frameInset } from '../core/ScreenEdge';

export function useStore<T extends object>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

/** Re-render on every animation frame while mounted (for the live HUD). */
export function useFrame(cb?: () => void) {
  const [, force] = useReducer((x: number) => (x + 1) % 1e6, 0);
  useEffect(() => {
    let id = 0;
    const loop = () => {
      cb?.();
      force();
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

/** The interface is designed for about 1280×720 and above; smaller screens (phones) get it scaled down whole. */
function uiScale() {
  const w = screenW() - 2 * edgeInset(), h = screenH();
  return Math.max(0.42, Math.min(1, h / 680, w / 1180));
}

/** Everything that depends on the window and the side margins. */
function measure() {
  const z = uiScale(), edge = edgeInset(), frame = frameInset();
  return { z, edge, frame, w: screenW(), h: screenH() };
}

/**
 * Interface box: between the side margins, scaled. `--edge` is how far a full-screen backdrop has to reach
 * out of the box to cover the picture; `--reach` the same up to the glass itself (touch zones).
 */
export function useUiBox(): { ui: React.CSSProperties; frame: number; w: number; h: number } {
  const s = useStore(settings);
  const [m, setM] = useState(measure);
  useEffect(() => {
    const on = () => setM(measure());
    on();
    // phones report the new cut-out side a moment after turning
    let t = 0;
    const later = () => {
      on();
      window.clearTimeout(t);
      t = window.setTimeout(on, 350);
    };
    window.addEventListener('resize', later);
    window.addEventListener('orientationchange', later);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('resize', later);
      window.removeEventListener('orientationchange', later);
    };
  }, [s.edgeSize, s.edgeFrame]);
  const { z, edge, frame, w, h } = m;
  const vars = {
    '--edge': `${(edge - frame) / z}px`,
    '--reach': `${edge / z}px`,
    '--uh': `${h / z / 100}px`,
    '--hud-scale': s.hudScale,
    '--hud-opacity': s.hudOpacity,
  } as React.CSSProperties;
  // phones always get an explicit box: the window may be reported smaller than the screen
  if (z >= 0.999 && !edge && !IS_TOUCH) return { ui: vars, frame, w, h };
  return { ui: { ...vars, left: edge, width: `${(w - 2 * edge) / z}px`, height: `${h / z}px`, transform: `scale(${z})`, transformOrigin: '0 0' }, frame, w, h };
}

/** Interface pixels per screen pixel, for measurements taken from the window. */
export const uiZoom = uiScale;
