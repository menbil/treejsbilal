import Lenis from 'lenis';

/**
 * Maps real (Lenis-smoothed) document scroll to a normalised brightness
 * value [0…1]. Uses the genuine `lenis` library — real inertia/easing on
 * wheel input, and native touch-drag scrolling on mobile (Lenis reads the
 * resulting scroll position, no custom touch hack needed). Auto-scrolls
 * slowly when the user is idle, and rose explosions can still nudge the
 * scroll position via `addImpulse()`.
 */
export class ScrollTracker {
  /** Brightness in [0, 1] — smoothed output, driven by Lenis's own easing */
  brightness = 0.0;

  /** True while auto-scroll is driving the brightness */
  isAutoScrolling = false;

  private readonly _lenis: Lenis;

  private _idleTime  = 0;   // seconds since last notifyActivity()
  private _autoTime  = 0;   // phase accumulator for the sine oscillation
  private _autoRetargetTimer = 0;

  private readonly _IDLE_DELAY = 8; // seconds before auto-scroll kicks in

  constructor() {
    this._lenis = new Lenis({
      duration:        1.1,
      wheelMultiplier: 1,
      touchMultiplier: 1,
      // Lenis reads real document scrollHeight — see the #scroll-spacer in
      // index.html, which exists purely to give it a track to run on. The
      // 3D scene itself is on fixed-position canvases and never visually
      // scrolls; only the normalised progress value is used.
    });
    this._lenis.on('scroll', () => { this.brightness = this._lenis.progress; });
  }

  /** Lenis's scroll-animation duration (seconds) — live-tweakable from the debug panel. */
  get lenisDuration(): number { return this._lenis.options.duration ?? 1.1; }
  set lenisDuration(v: number) { this._lenis.options.duration = v; }

  get wheelMultiplier(): number { return this._lenis.options.wheelMultiplier ?? 1; }
  set wheelMultiplier(v: number) { this._lenis.options.wheelMultiplier = v; }

  /** Call on any user interaction to suppress auto-scroll. */
  notifyActivity() {
    this._idleTime = 0;
    this.isAutoScrolling = false;
  }

  /** Nudges the real (Lenis-animated) scroll position — e.g. rose explosions. */
  addImpulse(amount: number) {
    const target = Math.max(0, Math.min(this._lenis.limit, this._lenis.scroll + amount * this._lenis.limit));
    this._lenis.scrollTo(target, { duration: 0.9, easing: t => 1 - Math.pow(1 - t, 3), force: true });
    this.notifyActivity();
  }

  /** Call once per frame with the frame delta (seconds). */
  update(delta: number) {
    this._lenis.raf(performance.now());

    this._idleTime += delta;

    if (!this.isAutoScrolling && this._idleTime >= this._IDLE_DELAY) {
      // Sync auto-time so the oscillation starts from the current position
      const ratio = Math.max(-1, Math.min(1, (this.brightness - 0.5) / 0.45));
      this._autoTime = Math.asin(ratio) / 0.21;
      this.isAutoScrolling = true;
    }

    if (this.isAutoScrolling) {
      this._autoTime += delta;
      this._autoRetargetTimer += delta;
      // Slow sine wave: period ≈ 30 s, range [0.05 … 0.95] — retargeted at
      // ~8 fps, which Lenis's own easing then smooths into a fluid drift.
      if (this._autoRetargetTimer >= 0.12) {
        this._autoRetargetTimer = 0;
        const targetProgress = 0.5 + 0.45 * Math.sin(this._autoTime * 0.21);
        const targetPx = targetProgress * this._lenis.limit;
        this._lenis.scrollTo(targetPx, { duration: 0.5, easing: t => t, force: true });
      }
    }
  }

  dispose() {
    this._lenis.destroy();
  }
}


