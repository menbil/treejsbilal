const IDLE_HINTS = ['scroll \u2195 brightness', 'click to bloom', 'move cursor'];
const IDLE_DELAY_SEC   = 6;
const HINT_CYCLE_SEC   = 5;
const HINT_FADE_MS     = 900;

/** Idle action hints, the GIF drop hint, and the "scroll to change brightness" flash. */
export class HintsUI {
  private readonly _idleEl:  HTMLElement;
  private readonly _dropEl:  HTMLElement;
  private readonly _scrollEl: HTMLElement;

  private _lastActivityAt = performance.now();
  private _hintIdx     = 0;
  private _hintTimer   = 0;
  private _hintVisible = false;

  constructor() {
    this._idleEl   = document.getElementById('idle-hint')!;
    this._dropEl   = document.getElementById('drop-hint')!;
    this._scrollEl = document.getElementById('scroll-hint')!;
  }

  notifyActivity() {
    this._lastActivityAt = performance.now();
  }

  showDropHint()  { this._dropEl.classList.add('visible'); }
  hideDropHint()  { this._dropEl.classList.remove('visible'); }

  flashScrollHint() {
    setTimeout(() => this._scrollEl.classList.add('visible'), 400);
    setTimeout(() => this._scrollEl.classList.remove('visible'), 3600);
  }

  update(delta: number) {
    const idleSecs = (performance.now() - this._lastActivityAt) / 1000;
    const isIdle   = idleSecs >= IDLE_DELAY_SEC;

    if (!isIdle && this._hintVisible) {
      this._hintVisible = false;
      this._hintIdx     = 0;
      this._hintTimer    = 0;
      this._idleEl.classList.remove('visible');
    }

    if (isIdle) {
      this._hintTimer += delta;
      if (!this._hintVisible) {
        this._idleEl.textContent = IDLE_HINTS[this._hintIdx];
        this._idleEl.classList.add('visible');
        this._hintVisible = true;
      } else if (this._hintTimer >= HINT_CYCLE_SEC) {
        this._hintTimer -= HINT_CYCLE_SEC;
        this._hintIdx = (this._hintIdx + 1) % IDLE_HINTS.length;
        this._idleEl.classList.remove('visible');
        const nextIdx = this._hintIdx;
        setTimeout(() => {
          if (this._hintVisible) {
            this._idleEl.textContent = IDLE_HINTS[nextIdx];
            this._idleEl.classList.add('visible');
          }
        }, HINT_FADE_MS);
      }
    }
  }
}
