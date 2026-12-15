import { useEffect, useReducer, useSyncExternalStore } from 'react';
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
