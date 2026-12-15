/** Minimal observable store usable from both the engine and React (useSyncExternalStore). */
export class Store<T extends object> {
  private state: T;
  private listeners = new Set<() => void>();
  constructor(initial: T) {
    this.state = initial;
  }
  get = () => this.state;
  set(patch: Partial<T> | ((s: T) => Partial<T>)) {
    const p = typeof patch === 'function' ? patch(this.state) : patch;
    let changed = false;
    for (const k in p) {
      if ((this.state as Record<string, unknown>)[k] !== (p as Record<string, unknown>)[k]) {
        changed = true;
        break;
      }
    }
    if (!changed) return;
    this.state = { ...this.state, ...p };
    this.listeners.forEach((l) => l());
  }
  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => {
      this.listeners.delete(l);
    };
  };
}
