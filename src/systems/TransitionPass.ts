import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import VERT from '../shaders/fullscreen.vert.glsl';
import FRAG from '../shaders/transition.frag.glsl';

export type TransitionType = 'wipe' | 'dissolve' | 'burst';

const TYPE_ID: Record<TransitionType, number> = { wipe: 0, dissolve: 1, burst: 2 };

/**
 * A short punctuation effect (wipe / dissolve / chromatic burst) fired at
 * narrative chapter boundaries — see TextRevealSystem's chapter callback.
 * Not a scene cross-fade: the same continuous 3D scene keeps rendering, this
 * just accents the moment the story moves to its next act.
 */
export class TransitionPass {
  readonly pass: ShaderPass;
  private _decay = 1.8; // progress units per second

  constructor() {
    this.pass = new ShaderPass({
      uniforms: {
        tDiffuse:  { value: null },
        uProgress: { value: 0 },
        uType:     { value: 0 },
        uTime:     { value: 0 },
      },
      vertexShader:   VERT,
      fragmentShader: FRAG,
    });
  }

  trigger(type: TransitionType) {
    this.pass.uniforms['uType'].value     = TYPE_ID[type];
    this.pass.uniforms['uProgress'].value = 1;
  }

  update(time: number, delta: number) {
    this.pass.uniforms['uTime'].value = time;
    const p = this.pass.uniforms['uProgress'].value as number;
    if (p > 0) this.pass.uniforms['uProgress'].value = Math.max(0, p - this._decay * delta);
  }
}
