/**
 * Minimal typed pub/sub store. No framework needed for a project this size —
 * this is just enough "state management" to share tunable settings between
 * the debug panel, the consent gate and the render loop without globals.
 */
export class Store<T> {
  private _value: T;
  private readonly _listeners = new Set<(value: T) => void>();

  constructor(initial: T) {
    this._value = initial;
  }

  get value(): T {
    return this._value;
  }

  set(value: T) {
    this._value = value;
    this._listeners.forEach(listener => listener(value));
  }

  /** Shallow-merge a partial update and notify subscribers. */
  update(patch: Partial<T>) {
    this.set({ ...this._value, ...patch });
  }

  /** Returns an unsubscribe function. */
  subscribe(listener: (value: T) => void): () => void {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }
}
