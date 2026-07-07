/**
 * Maps scroll wheel delta to a normalised brightness value [0…1].
 * Default 0.45 (mid-dark). Scroll up → brighter, scroll down → darker.
 */
export class ScrollTracker {
  /** Brightness in [0, 1] — smoothed output */
  brightness = 0.45;

  private _target = 0.45;

  constructor() {
    window.addEventListener('wheel', this._onWheel, { passive: true });
  }

  private readonly _onWheel = (e: WheelEvent) => {
    // deltaY > 0 = scroll down = darker; deltaY < 0 = scroll up = brighter
    this._target = Math.max(0, Math.min(1, this._target - e.deltaY * 0.0008));
  };

  /** Call once per frame with the frame delta (seconds). */
  update(delta: number) {
    const k = 1 - Math.exp(-10 * delta); // exponential approach
    this.brightness += (this._target - this.brightness) * k;
  }

  dispose() {
    window.removeEventListener('wheel', this._onWheel);
  }
}
