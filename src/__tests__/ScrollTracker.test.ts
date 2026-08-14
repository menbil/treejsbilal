import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// ── Fake `lenis` module ───────────────────────────────────────────────────
// The real Lenis relies on ResizeObserver / real document layout, which
// jsdom doesn't fully provide. We test ScrollTracker's *wiring* logic
// (brightness <- progress, addImpulse -> scrollTo, idle auto-scroll,
// dispose -> destroy) against a small deterministic stand-in instead.
class FakeLenis {
  options: Record<string, unknown>;
  limit    = 1000;
  scroll   = 0;
  progress = 0;
  destroyed = false;

  private _onScroll: (() => void) | null = null;

  constructor(options: Record<string, unknown> = {}) {
    this.options = options;
  }

  on(event: string, cb: () => void) {
    if (event === 'scroll') this._onScroll = cb;
  }

  off() {}
  raf() {}
  resize() {}
  start() {}
  stop() {}

  scrollTo(target: number) {
    this.scroll   = Math.max(0, Math.min(this.limit, target));
    this.progress = this.scroll / this.limit;
    this._onScroll?.();
  }

  destroy() { this.destroyed = true; }
}

let lastInstance: FakeLenis | null = null;

vi.mock('lenis', () => ({
  default: class extends FakeLenis {
    constructor(options: Record<string, unknown>) {
      super(options);
      lastInstance = this;
    }
  },
}));

const { ScrollTracker } = await import('../ScrollTracker.ts');

describe('ScrollTracker', () => {
  let tracker: InstanceType<typeof ScrollTracker>;

  beforeEach(() => {
    tracker = new ScrollTracker();
  });

  afterEach(() => {
    tracker.dispose();
  });

  it('starts at brightness 0', () => {
    expect(tracker.brightness).toBe(0);
  });

  it('brightness tracks the underlying Lenis progress', () => {
    lastInstance!.scrollTo(400); // 400 / 1000 limit
    expect(tracker.brightness).toBeCloseTo(0.4);
  });

  it('addImpulse() nudges the real scroll position forward', () => {
    tracker.addImpulse(0.2);
    expect(tracker.brightness).toBeGreaterThan(0);
  });

  it('addImpulse() clamps the target to the scrollable range', () => {
    tracker.addImpulse(10); // way beyond the limit
    expect(tracker.brightness).toBeLessThanOrEqual(1);

    tracker.addImpulse(-10); // way below 0
    expect(tracker.brightness).toBeGreaterThanOrEqual(0);
  });

  it('addImpulse() also resets idle/auto-scroll state (notifyActivity)', () => {
    tracker.isAutoScrolling = true;
    tracker.addImpulse(0.1);
    expect(tracker.isAutoScrolling).toBe(false);
  });

  it('notifyActivity() suppresses auto-scroll', () => {
    // Force idle state to trip past the auto-scroll delay in one big tick.
    tracker.update(9);
    expect(tracker.isAutoScrolling).toBe(true);

    tracker.notifyActivity();
    expect(tracker.isAutoScrolling).toBe(false);
  });

  it('update() pumps the Lenis raf loop', () => {
    const rafSpy = vi.spyOn(lastInstance!, 'raf');
    tracker.update(1 / 60);
    expect(rafSpy).toHaveBeenCalled();
  });

  it('lenisDuration and wheelMultiplier proxy to Lenis options', () => {
    tracker.lenisDuration = 1.5;
    tracker.wheelMultiplier = 2;
    expect(lastInstance!.options.duration).toBe(1.5);
    expect(lastInstance!.options.wheelMultiplier).toBe(2);
    expect(tracker.lenisDuration).toBe(1.5);
    expect(tracker.wheelMultiplier).toBe(2);
  });

  it('dispose() destroys the underlying Lenis instance', () => {
    const instance = lastInstance!;
    tracker.dispose();
    expect(instance.destroyed).toBe(true);
  });
});

