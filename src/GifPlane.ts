import * as THREE from 'three';
import type { GifData } from './GifDecoder.ts';
import type { PlaneConfig } from './config.ts';
import VERT from './shaders/gifplane.vert.glsl';
import FRAG from './shaders/gifplane.frag.glsl';

// ── Fallback colours for planes without a valid GIF ──────────────────────────
const FALLBACK_PALETTE: [number, number, number][] = [
  [255, 20,  120],
  [20,  255, 200],
  [160, 0,   255],
  [255, 200, 0  ],
  [0,   160, 255],
  [255, 60,  0  ],
  [0,   255, 110],
  [220, 0,   255],
  [255, 140, 20 ],
  [0,   200, 255],
];
let _paletteIdx = 0;

// Point-cloud density per plane — 56×56 ≈ 3.1k points, enough to read as a
// coherent image while still looking like scattered particles up close.
const POINTS_GRID = 56;

// Vertical FOV used by the shared camera (see SceneSetup) — needed here to
// convert a world-space point spacing into a screen-space gl_PointSize.
const _HALF_FOV_TAN = Math.tan((50 / 2) * (Math.PI / 180));

// ── GifPlane ─────────────────────────────────────────────────────────────────
export class GifPlane {
  readonly mesh: THREE.Points;

  private readonly _material: THREE.ShaderMaterial;
  private readonly _texture: THREE.CanvasTexture;
  private readonly _canvas: HTMLCanvasElement;
  private readonly _ctx: CanvasRenderingContext2D;
  private readonly _cfg: PlaneConfig;

  private _gifData:       GifData | null = null;
  private _currentFrame = 0;
  private _frameTimer   = 0;

  private _isFallback   = false;
  private _fallbackCol: [number, number, number] = [128, 128, 128];
  private _aspect       = 1;
  private _viewScale    = 1.0;
  private readonly _depthPhase: number;  // random phase for Z animation
  private _depthZ:      number;          // current animated Z depth

  /** Current world position (lerped) */
  readonly worldPos = new THREE.Vector3();

  constructor(cfg: PlaneConfig) {
    this._cfg        = cfg;
    this._depthPhase = Math.random() * Math.PI * 2;
    this._depthZ     = cfg.z;

    // ─ Canvas / texture
    this._canvas       = document.createElement('canvas');
    this._canvas.width = this._canvas.height = 4; // placeholder
    this._ctx          = this._canvas.getContext('2d')!;

    this._texture            = new THREE.CanvasTexture(this._canvas);
    this._texture.minFilter  = THREE.LinearFilter;
    this._texture.magFilter  = THREE.LinearFilter;

    // ─ Shader material
    this._material = new THREE.ShaderMaterial({
      uniforms: {
        uTexture:    { value: this._texture },
        uGlitch:     { value: 0 },
        uTime:       { value: 0 },
        uOpacity:    { value: 0 },
        uBass:       { value: 0 },
        uMid:        { value: 0 },
        uTreble:     { value: 0 },
        uBrightness: { value: 0.5 },
        uPointSize:  { value: 4 },
      },
      vertexShader:   VERT,
      fragmentShader: FRAG,
      transparent:    true,
      depthWrite:     false,
    });

    // ─ Geometry — a flat grid of points in [-0.5, 0.5]; the GIF texture is
    // sampled per-point in the fragment shader (uv derived from position),
    // so the image reads as a cloud of particles rather than a solid plane.
    const geo = new THREE.BufferGeometry();
    const n = POINTS_GRID;
    const positions = new Float32Array(n * n * 3);
    let p = 0;
    for (let j = 0; j < n; j++) {
      const y = j / (n - 1) - 0.5;
      for (let i = 0; i < n; i++) {
        const x = i / (n - 1) - 0.5;
        positions[p++] = x;
        positions[p++] = y;
        positions[p++] = 0;
      }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    this.mesh  = new THREE.Points(geo, this._material);
    this.mesh.position.z = cfg.z;
    this.mesh.scale.setScalar(cfg.scale);
    this._updatePointSize();
  }

  /** Recomputes gl_PointSize's numerator from the current world-space scale
   *  so neighbouring points touch/slightly overlap regardless of plane size
   *  or window height. */
  private _updatePointSize() {
    const spacingWorld = (this._cfg.scale * this._viewScale) / (POINTS_GRID - 1);
    const projectionK  = window.innerHeight / (2 * _HALF_FOV_TAN);
    this._material.uniforms.uPointSize.value = spacingWorld * projectionK * 1.6;
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  setViewScale(s: number) {
    this._viewScale = s;
    this._updatePointSize();
  }

  loadGif(gifData: GifData) {
    this._gifData = gifData;
    this._canvas.width  = gifData.width;
    this._canvas.height = gifData.height;

    // Correct aspect ratio on the mesh scale
    this._aspect = gifData.width / gifData.height;
    this.mesh.scale.set(this._cfg.scale * this._aspect * this._viewScale, this._cfg.scale * this._viewScale, 1);
    this._updatePointSize();

    // Draw first frame immediately
    this._ctx.putImageData(gifData.frames[0], 0, 0);
    this._texture.needsUpdate = true;
    this._material.uniforms.uOpacity.value = 0.9;
  }

  loadFallback() {
    this._isFallback   = true;
    this._fallbackCol  = FALLBACK_PALETTE[_paletteIdx++ % FALLBACK_PALETTE.length];
    this._canvas.width = this._canvas.height = 64;
    this._material.uniforms.uOpacity.value = 0.7;
  }

  /**
   * Called every frame.
   * @param target     World-space position to follow
   * @param glitch     Glitch intensity [0..1]
   * @param time       Elapsed seconds
   * @param delta      Frame delta in seconds
   * @param brightness Scroll-driven brightness [0..1]
   * @param audio      Normalised frequency bands from AudioAnalyser
   */
  update(
    target:     THREE.Vector3,
    glitch:     number,
    time:       number,
    delta:      number,
    brightness: number,
    audio:      { bass: number; mid: number; treble: number; beat: number },
  ) {
    // ─ Lerp towards mouse world position
    this.worldPos.lerp(target, this._cfg.lerpAlpha);
    this.mesh.position.x = this.worldPos.x;
    this.mesh.position.y = this.worldPos.y;

    // ─ Depth (Z) animation — each plane breathes in/out independently
    // Two overlapping sine waves + bass pulse give organic, non-repetitive motion
    const zWave = Math.sin(time * 0.35 + this._depthPhase) * 1.4
                + Math.sin(time * 0.13 + this._depthPhase * 1.8) * 0.55
                + audio.bass * 0.6;
    const zTarget = this._cfg.z + zWave;
    this._depthZ += (zTarget - this._depthZ) * 0.018; // slow, weighty lerp
    this.mesh.position.z = this._depthZ;

    // ─ Beat-driven scale pulse (snaps up on beat, decays with lerp)
    const pulse = 1.0 + audio.beat * 0.15 + audio.bass * 0.07;
    this.mesh.scale.set(
      this._cfg.scale * this._aspect * pulse * this._viewScale,
      this._cfg.scale * pulse * this._viewScale,
      1,
    );

    // ─ Subtle parallax tilt
    this.mesh.rotation.z = this.worldPos.x * 0.04;
    this.mesh.rotation.x = -this.worldPos.y * 0.025;

    // ─ Uniforms
    this._material.uniforms.uGlitch.value     = glitch;
    this._material.uniforms.uTime.value       = time;
    this._material.uniforms.uBass.value       = audio.bass;
    this._material.uniforms.uMid.value        = audio.mid;
    this._material.uniforms.uTreble.value     = audio.treble;
    this._material.uniforms.uBrightness.value = brightness;

    // ─ Animate GIF frames
    if (this._gifData) {
      this._frameTimer += delta * 1000;
      const delay = this._gifData.delays[this._currentFrame];
      if (this._frameTimer >= delay) {
        this._frameTimer -= delay;
        this._currentFrame = (this._currentFrame + 1) % this._gifData.frames.length;
        this._ctx.putImageData(this._gifData.frames[this._currentFrame], 0, 0);
        this._texture.needsUpdate = true;
      }
      return;
    }

    // ─ Fallback: animated colour-wave procedural texture (audio-reactive)
    if (this._isFallback) {
      const W = this._canvas.width;
      const H = this._canvas.height;
      const id = this._ctx.createImageData(W, H);
      const d  = id.data;
      const [fr, fg, fb] = this._fallbackCol;
      for (let i = 0; i < d.length; i += 4) {
        const px = (i / 4) % W;
        const py = Math.floor(i / 4 / W);
        const wave = (Math.sin(px * 0.18 + time * 2.0) * Math.cos(py * 0.18 + time * 1.4) + 1) * 0.5;
        const noise = Math.random() * 0.1;
        const v = (wave + noise) * (0.45 + glitch * 0.3 + audio.bass * 0.55 + brightness * 0.4);
        d[i]   = fr * v;
        d[i+1] = fg * v;
        d[i+2] = fb * v;
        d[i+3] = 200;
      }
      this._ctx.putImageData(id, 0, 0);
      this._texture.needsUpdate = true;
    }
  }

  dispose() {
    this.mesh.geometry.dispose();
    this._material.dispose();
    this._texture.dispose();
  }
}
