const SCRAMBLE_CHARS = '!<>-_\\/[]{}—=+*^?#01';

/** Loader progress bar + a light text-scramble flourish while it settles. */
export class LoaderUI {
  private readonly _el:   HTMLElement;
  private readonly _fill: HTMLElement;
  private readonly _text: HTMLElement;
  private readonly _finalText: string;
  private _scrambleFrame = 0;
  private _scrambleHandle = 0;

  constructor() {
    this._el   = document.getElementById('loader')!;
    this._fill = document.querySelector<HTMLElement>('.loader-fill')!;
    this._text = document.querySelector<HTMLElement>('.loader-text')!;
    this._finalText = this._text.textContent ?? 'loading';
    this._startScramble();
  }

  private _startScramble() {
    this._scrambleHandle = window.setInterval(() => {
      this._scrambleFrame++;
      const revealCount = Math.min(this._finalText.length, Math.floor(this._scrambleFrame / 3));
      let out = '';
      for (let i = 0; i < this._finalText.length; i++) {
        if (i < revealCount || this._finalText[i] === ' ') out += this._finalText[i];
        else out += SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
      }
      this._text.textContent = out;
      if (revealCount >= this._finalText.length) {
        this._text.textContent = this._finalText;
        window.clearInterval(this._scrambleHandle);
      }
    }, 45);
  }

  setProgress(pct: number) {
    this._fill.style.width = `${Math.round(pct * 100)}%`;
  }

  hide() {
    window.clearInterval(this._scrambleHandle);
    this._el.classList.add('hidden');
    setTimeout(() => this._el.remove(), 700);
  }
}
