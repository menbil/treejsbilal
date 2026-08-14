import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { MouseTracker } from '../MouseTracker.ts';

function moveMouse(x: number, y: number) {
  window.dispatchEvent(new MouseEvent('mousemove', { clientX: x, clientY: y }));
}

describe('MouseTracker', () => {
  let tracker: MouseTracker;

  beforeEach(() => {
    tracker = new MouseTracker();
  });

  afterEach(() => {
    tracker.dispose();
  });

  it('starts centered with zero speed', () => {
    expect(tracker.position.x).toBe(0);
    expect(tracker.position.y).toBe(0);
    expect(tracker.speed).toBe(0);
  });

  it('update() converts client coordinates to NDC in [-1, 1]', () => {
    moveMouse(window.innerWidth, 0); // far right, top
    tracker.update(1 / 60);

    expect(tracker.position.x).toBeCloseTo(1, 5);
    expect(tracker.position.y).toBeCloseTo(1, 5);
  });

  it('a large jump between frames produces nonzero speed', () => {
    moveMouse(0, window.innerHeight);
    tracker.update(1 / 60);

    moveMouse(window.innerWidth, 0);
    tracker.update(1 / 60);

    expect(tracker.speed).toBeGreaterThan(0);
  });

  it('speed is clamped to a maximum of 1', () => {
    moveMouse(0, 0);
    tracker.update(1 / 60);
    moveMouse(window.innerWidth * 10, window.innerHeight * 10);
    tracker.update(1 / 60);

    expect(tracker.speed).toBeLessThanOrEqual(1);
  });

  it('speed settles back to 0 once movement stops', () => {
    moveMouse(0, window.innerHeight);
    tracker.update(1 / 60);
    moveMouse(window.innerWidth, 0);
    tracker.update(1 / 60);

    // No further movement — same position each frame.
    tracker.update(1 / 60);
    expect(tracker.speed).toBe(0);
  });
});
