/**
 * Reads `.scroll-text[data-at]` elements from the DOM and shows them when
 * scroll.brightness crosses their threshold. Add `data-invert="true"` for
 * the full-screen negative effect (skipped entirely in reduced-motion mode —
 * see main.ts).
 *
 * Each zone is also a narrative "chapter" — optional `data-lut` and
 * `data-transition` attributes let a zone swap the colour grade and trigger
 * a full-screen transition effect (wipe/dissolve/chromatic burst) the
 * moment it's entered, via the `onChapterEnter` callback.
 */
export interface ChapterItem {
  el:          HTMLElement;
  at:          number;
  invert:      boolean;
  lut?:        string;
  transition?: string;
}

export class TextRevealSystem {
  private readonly _items: ChapterItem[];
  private _prevIdx = -1;
  invertValue      = 0;
  private _invertTarget = 0;

  private readonly _onChapterEnter?: (item: ChapterItem) => void;

  constructor(onChapterEnter?: (item: ChapterItem) => void) {
    this._onChapterEnter = onChapterEnter;
    this._items = [...document.querySelectorAll<HTMLElement>('.scroll-text')].map(el => ({
      el,
      at:         parseFloat(el.dataset['at'] ?? '0'),
      invert:     el.dataset['invert'] === 'true',
      lut:        el.dataset['lut'],
      transition: el.dataset['transition'],
    }));
  }

  get thresholds(): number[] {
    return this._items.map(it => it.at);
  }

  update(brightness: number, delta: number, allowInvert: boolean) {
    // Find which text zone (if any) the current brightness falls into
    let idx = -1;
    for (let i = 0; i < this._items.length; i++) {
      if (Math.abs(brightness - this._items[i].at) < 0.065) { idx = i; break; }
    }
    if (idx !== this._prevIdx) {
      if (this._prevIdx >= 0) this._items[this._prevIdx].el.classList.remove('active');
      if (idx >= 0) {
        this._items[idx].el.classList.add('active');
        this._invertTarget = (this._items[idx].invert && allowInvert) ? 1 : 0;
        this._onChapterEnter?.(this._items[idx]);
      } else {
        this._invertTarget = 0;
      }
      this._prevIdx = idx;
    }
    this.invertValue += (this._invertTarget - this.invertValue) * (1 - Math.exp(-5 * delta));
  }
}

