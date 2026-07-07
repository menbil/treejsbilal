/**
 * Maps scroll wheel delta to a normalised brightness value [0…1].
 * Auto-scrolls slowly when the user is idle for IDLE_DELAY seconds.
 */
export class ScrollTracker {
  /** Brightness in [0, 1] — smoothed output */
  brightness = 0.0;

  /** True while auto-scroll is driving the brightness */
  isAutoScrolling = false;

  private _target    = 0.0;
  private _idleTime  = 0;   // seconds since last notifyActivity()
  private _autoTime  = 0;   // phase accumulator for the sine oscillation

  private readonly _IDLE_DELAY = 8; // seconds before auto-scroll kicks in

  constructor() {
    window.addEventListener('wheel', this._onWheel, { passive: true });
  }

  private readonly _onWheel = (e: WheelEvent) => {
    // deltaY > 0 = scroll down = darker; deltaY < 0 = scroll up = brighter
    this._target = Math.max(0, Math.min(1, this._target - e.deltaY * 0.0003));
    this.notifyActivity();
  };

  /** Call on any user interaction to suppress auto-scroll. */
  notifyActivity() {
    this._idleTime = 0;
    this.isAutoScrolling = false;
  }

  /** Call once per frame with the frame delta (seconds). */
  update(delta: number) {
    this._idleTime += delta;

    if (!this.isAutoScrolling && this._idleTime >= this._IDLE_DELAY) {
      // Sync auto-time so the oscillation starts from the current target
      const ratio = Math.max(-1, Math.min(1, (this._target - 0.5) / 0.45));
      this._autoTime = Math.asin(ratio) / 0.21;
      this.isAutoScrolling = true;
    }

    if (this.isAutoScrolling) {
      this._autoTime += delta;
      // Slow sine wave: period ≈ 30 s, range [0.05 … 0.95]
      this._target = 0.5 + 0.45 * Math.sin(this._autoTime * 0.21);
    }

    const k = 1 - Math.exp(-6 * delta); // exponential approach
    this.brightness += (this._target - this.brightness) * k;
  }

  dispose() {
    window.removeEventListener('wheel', this._onWheel);
  }
}
