import { describe, it, expect, vi } from 'vitest';
import { Store } from '../state/Store.ts';

describe('Store', () => {
  it('exposes the initial value', () => {
    const store = new Store({ count: 1 });
    expect(store.value).toEqual({ count: 1 });
  });

  it('set() replaces the value and notifies subscribers', () => {
    const store = new Store({ count: 1 });
    const listener = vi.fn();
    store.subscribe(listener);

    store.set({ count: 2 });

    expect(store.value).toEqual({ count: 2 });
    expect(listener).toHaveBeenCalledWith({ count: 2 });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('update() shallow-merges a partial patch', () => {
    const store = new Store({ a: 1, b: 2 });

    store.update({ b: 5 });

    expect(store.value).toEqual({ a: 1, b: 5 });
  });

  it('subscribe() returns a working unsubscribe function', () => {
    const store = new Store({ count: 0 });
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    unsubscribe();
    store.set({ count: 1 });

    expect(listener).not.toHaveBeenCalled();
  });

  it('supports multiple independent subscribers', () => {
    const store = new Store({ count: 0 });
    const a = vi.fn();
    const b = vi.fn();
    store.subscribe(a);
    store.subscribe(b);

    store.set({ count: 1 });

    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });
});
