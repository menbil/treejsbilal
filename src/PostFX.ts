import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass }     from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass }     from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

// ── Full-screen glitch pass ───────────────────────────────────────────────────
// Applied on top of bloom: horizontal-bar displacement + RGB split + VHS noise
const GLITCH_VERT = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GLITCH_FRAG = /* glsl */`
  uniform sampler2D tDiffuse;
  uniform float     uGlitch;
  uniform float     uTime;
  uniform float     uBrightness;
  uniform float     uInvert;
  varying vec2      vUv;

  float rand(vec2 co) {
    return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
  }

  void main() {
    // Fast path: no glitch, possibly only invert
    if (uGlitch < 0.005) {
      vec3 fc = texture2D(tDiffuse, vUv).rgb;
      fc = mix(fc, vec3(1.0) - fc, uInvert);
      gl_FragColor = vec4(fc, 1.0);
      return;
    }

    vec2 uv = vUv;

    // ── Horizontal-bar displacement ────────────────────────────────────────
    float barH   = 1.0 / 24.0;
    float barIdx = floor(uv.y / barH);
    float barR   = rand(vec2(barIdx, floor(uTime * 12.0)));
    float disp   = (step(0.88, barR) - 0.5) * uGlitch * 0.1;
    uv.x = fract(uv.x + disp);

    // ── Global RGB split ──────────────────────────────────────────────────
    float split = uGlitch * 0.012;
    float r     = texture2D(tDiffuse, uv + vec2(split,  0.0)).r;
    float g     = texture2D(tDiffuse, uv).g;
    float b     = texture2D(tDiffuse, uv + vec2(-split, 0.0)).b;

    // ── VHS static noise ──────────────────────────────────────────────────
    float noise = rand(uv + fract(uTime * 2.13)) * uGlitch * 0.07;

    // ── Soft vignette ─────────────────────────────────────────────────────
    vec2  center = vUv - 0.5;
    float vign   = 1.0 - dot(center, center) * 1.2;

    vec3 col = vec3(r + noise, g + noise * 0.5, b) * max(vign, 0.0) * uBrightness;

    // ── Faint interlaced scanlines (always subtle) ────────────────────────
    float scan = 1.0 - step(0.5, fract(vUv.y * 360.0)) * 0.04;
    col *= scan;

    // ── Color invert (triggered on marked scroll-texts) ────────────────────
    col = mix(col, vec3(1.0) - col, uInvert);

    gl_FragColor = vec4(col, 1.0);
  }
`;

// ── PostFX ───────────────────────────────────────────────────────────────────
export class PostFX {
  private readonly _composer:   EffectComposer;
  private readonly _glitchPass: ShaderPass;
  private readonly _bloom:      UnrealBloomPass;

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
  }

  setGlitch(intensity: number) {
    this._glitchPass.uniforms['uGlitch'].value = intensity;
  }

  setTime(t: number) {
    this._glitchPass.uniforms['uTime'].value = t;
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

  render() {
    this._composer.render();
  }

  resize(width: number, height: number) {
    this._composer.setSize(width, height);
  }
}
