import * as THREE from 'three';

export class MouseTracker {
  /** Normalised device coordinates: x/y in [-1, 1] */
  readonly position = new THREE.Vector2(0, 0);
  /** Speed scalar in [0, 1] — drives glitch intensity */
  speed = 0;

  private readonly _raw = new THREE.Vector2(0, 0);
  private readonly _prev = new THREE.Vector2(0, 0);
  private readonly _delta = new THREE.Vector2(0, 0);

  constructor() {
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('touchmove', this._onTouchMove, { passive: true });
  }

  private readonly _onMouseMove = (e: MouseEvent) => {
    this._raw.set(
      (e.clientX / window.innerWidth) * 2 - 1,
      -(e.clientY / window.innerHeight) * 2 + 1,
    );
  };

  private readonly _onTouchMove = (e: TouchEvent) => {
    const t = e.touches[0];
    this._raw.set(
      (t.clientX / window.innerWidth) * 2 - 1,
      -(t.clientY / window.innerHeight) * 2 + 1,
    );
  };

  update(_delta: number) {
    this.position.copy(this._raw);
    this._delta.subVectors(this.position, this._prev);
    // Scale velocity: multiplier tuned so typical fast swipes reach ~1.0
    this.speed = Math.min(this._delta.length() * 28, 1);
    this._prev.copy(this.position);
  }

  dispose() {
    window.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('touchmove', this._onTouchMove);
  }
}
