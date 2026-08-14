import { hasStoredMotionChoice, setReducedMotion } from '../state/AppState.ts';

/**
 * Epilepsy / flashing-lights content warning, shown once before the scene
 * starts rendering. If the user (or the OS `prefers-reduced-motion` setting)
 * already has a recorded choice, this resolves immediately without showing
 * anything — we only interrupt the first visit.
 */
export class ConsentGate {
  private readonly _el:       HTMLElement;
  private readonly _fullBtn:  HTMLButtonElement;
  private readonly _reducedBtn: HTMLButtonElement;

  constructor() {
    this._el         = document.getElementById('consent-gate')!;
    this._fullBtn    = document.getElementById('consent-full') as HTMLButtonElement;
    this._reducedBtn = document.getElementById('consent-reduced') as HTMLButtonElement;
  }

  /** Resolves once the user has an effective motion preference on record. */
  async resolveChoice(): Promise<void> {
    if (hasStoredMotionChoice()) {
      this._el.classList.add('hidden');
      return;
    }

    return new Promise<void>(resolve => {
      const choose = (reduced: boolean) => {
        setReducedMotion(reduced);
        this._el.classList.add('hidden');
        this._fullBtn.removeEventListener('click', onFull);
        this._reducedBtn.removeEventListener('click', onReduced);
        resolve();
      };
      const onFull    = () => choose(false);
      const onReduced = () => choose(true);
      this._fullBtn.addEventListener('click', onFull);
      this._reducedBtn.addEventListener('click', onReduced);
    });
  }
}
