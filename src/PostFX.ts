import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass }     from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass }     from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { LUTPass }        from 'three/addons/postprocessing/LUTPass.js';
import { TransitionPass, type TransitionType } from './systems/TransitionPass.ts';
import type { LUTEntry } from './systems/LUTLibrary.ts';
import GLITCH_VERT from './shaders/fullscreen.vert.glsl';
import GLITCH_FRAG from './shaders/glitch.frag.glsl';

// ── Full-screen glitch pass ───────────────────────────────────────────────────
// Applied on top of bloom: horizontal-bar displacement + RGB split + VHS noise
// (shader source lives in src/shaders/glitch.frag.glsl)

// ── PostFX ───────────────────────────────────────────────────────────────────
export class PostFX {
  private readonly _composer:    EffectComposer;
  private readonly _glitchPass:  ShaderPass;
  private readonly _bloom:       UnrealBloomPass;
  private readonly _lut:         LUTPass;
  private readonly _transition:  TransitionPass;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene:    THREE.Scene,
    camera:   THREE.Camera,
  ) {
    this._composer = new EffectComposer(renderer);
    this._composer.addPass(new RenderPass(scene, camera));

    // ─ Bloom — catches bright texel highlights for that neon glow
    this._bloom = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.55,  // strength
      0.4,   // radius
      0.18,  // threshold — lower → more pixels bloom
    );
    this._composer.addPass(this._bloom);

    // ─ Full-screen glitch ShaderPass
    this._glitchPass = new ShaderPass({
      uniforms: {
        tDiffuse:    { value: null as THREE.Texture | null },
        uGlitch:     { value: 0 },
        uTime:       { value: 0 },
        uBrightness: { value: 1.0 },
        uInvert:     { value: 0.0 },
      },
      vertexShader:   GLITCH_VERT,
      fragmentShader: GLITCH_FRAG,
    });
    this._composer.addPass(this._glitchPass);

    // ─ Real 3D LUT color grading (genuine .cube texture lookup, not a
    // parametric substitute) — see src/systems/LUTLibrary.ts.
    this._lut = new LUTPass({ intensity: 0 });
    this._composer.addPass(this._lut);

    // ─ Narrative chapter transitions (wipe / dissolve / chromatic burst) —
    // always last so it accents the fully-graded final image.
    this._transition = new TransitionPass();
    this._composer.addPass(this._transition.pass);
  }

  setGlitch(intensity: number) {
    this._glitchPass.uniforms['uGlitch'].value = intensity;
  }

  setTime(t: number, delta: number) {
    this._glitchPass.uniforms['uTime'].value = t;
    this._transition.update(t, delta);
  }

  /** Driven by scroll + audio treble. Range [0.2 .. 2.5] feels good. */
  setBloomStrength(strength: number) {
    this._bloom.strength = strength;
  }

  /** Global brightness multiplier applied in the post-pass shader. */
  setBrightness(b: number) {
    this._glitchPass.uniforms['uBrightness'].value = b;
  }

  /** 0 = normal, 1 = fully inverted (negative film effect). */
  setInvert(v: number) {
    this._glitchPass.uniforms['uInvert'].value = v;
  }

  /** Swap the active real 3D LUT preset (null = grading disabled). */
  setLUT(entry: LUTEntry | null, intensity: number) {
    this._lut.lut       = entry?.texture3D ?? undefined;
    this._lut.intensity = entry ? intensity : 0;
  }

  /** Fire a narrative chapter-boundary punctuation effect. */
  triggerTransition(type: TransitionType) {
    this._transition.trigger(type);
  }

  render() {
    this._composer.render();
  }

  resize(width: number, height: number) {
    this._composer.setSize(width, height);
  }
}

