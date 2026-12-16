import { useEffect, useReducer, useState, useSyncExternalStore } from 'react';
import type { Store } from '../core/Store';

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
  const w = window.innerWidth, h = window.innerHeight;
  return Math.max(0.42, Math.min(1, h / 680, w / 1180));
}

export function useUiScale(): React.CSSProperties {
  const [z, setZ] = useState(uiScale);
  useEffect(() => {
    const on = () => setZ(uiScale());
    window.addEventListener('resize', on);
    window.addEventListener('orientationchange', on);
    return () => {
      window.removeEventListener('resize', on);
      window.removeEventListener('orientationchange', on);
    };
  }, []);
  if (z >= 0.999) return {};
  return { width: `${window.innerWidth / z}px`, height: `${window.innerHeight / z}px`, transform: `scale(${z})`, transformOrigin: '0 0' };
}
