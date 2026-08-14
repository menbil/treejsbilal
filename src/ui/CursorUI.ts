/** Screen-space custom cursor: follows the pointer, reacts to clicks and rose hover. */
export class CursorUI {
  private readonly _el: HTMLElement;
  private _x: number;
  private _y: number;

  constructor() {
    this._el = document.getElementById('cursor')!;
    this._x  = window.innerWidth / 2;
    this._y  = window.innerHeight / 2;
    window.addEventListener('mousemove', e => { this._x = e.clientX; this._y = e.clientY; });
  }

  bindClickState(target: HTMLElement) {
    target.addEventListener('mousedown', () => this._el.classList.add('clicking'));
    target.addEventListener('mouseup',   () => this._el.classList.remove('clicking'));
  }

  update(onRose: boolean) {
    this._el.style.left = this._x + 'px';
    this._el.style.top  = this._y + 'px';
    this._el.classList.toggle('on-rose', onRose);
  }
}
