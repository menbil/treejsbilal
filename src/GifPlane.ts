import * as THREE from 'three';
import type { GifData } from './GifDecoder.ts';
import type { PlaneConfig } from './config.ts';

// ── Vertex shader ────────────────────────────────────────────────────────────
// Slight vertex jitter during high glitch — gives a "tearing mesh" vibe
const VERT = /* glsl */`
  uniform float uTime;
  uniform float uGlitch;
  varying vec2  vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // vertex-level jitter on glitch peaks
    float jx = sin(uv.y * 60.0 + uTime * 28.0) * uGlitch * 0.035;
    float jy = cos(uv.x * 50.0 + uTime * 22.0) * uGlitch * 0.02;
    pos.x += jx;
    pos.y += jy;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

// ── Fragment shader ──────────────────────────────────────────────────────────
// RGB shift + block-tear + scanline flicker + digital noise
const FRAG = /* glsl */`
  uniform sampler2D uTexture;
  uniform float     uGlitch;
  uniform float     uTime;
  uniform float     uOpacity;
  varying vec2      vUv;

  float rand(vec2 co) {
    return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
  }

  void main() {
    vec2 uv = vUv;

    // ── Block tear ────────────────────────────────────────────────────────
    float blockSize = 0.04 + rand(vec2(floor(uTime * 9.0), 0.0)) * 0.12;
    float blockY    = floor(uv.y / blockSize) * blockSize;
    float blockSeed = rand(vec2(blockY, floor(uTime * 14.0)));
    float tear      = step(0.87, blockSeed) * uGlitch
                      * (rand(vec2(blockY, uTime * 0.31)) - 0.5) * 0.18;
    uv.x = fract(uv.x + tear);

    // ── Horizontal scanline shift ─────────────────────────────────────────
    float scanFreq  = 180.0 + rand(vec2(floor(uTime * 6.0), 1.0)) * 280.0;
    float scanShift = sin(uv.y * scanFreq + uTime * 45.0) * 0.005 * uGlitch;
    uv.x = fract(uv.x + scanShift);

    // ── Chromatic aberration (RGB split) ──────────────────────────────────
    float ca = uGlitch * 0.022 + 0.0015;
    float r  = texture2D(uTexture, vec2(uv.x + ca, uv.y)).r;
    float g  = texture2D(uTexture, uv).g;
    float b  = texture2D(uTexture, vec2(uv.x - ca, uv.y)).b;
    float a  = texture2D(uTexture, uv).a;

    // ── Digital noise overlay ─────────────────────────────────────────────
    float noise = rand(uv * vec2(1920.0, 1080.0) + fract(uTime * 17.37));
    float nAmt  = noise * uGlitch * 0.14;

    // ── Slight gamma lift so bloom can catch bright pixels ────────────────
    vec3 col = pow(vec3(r, g, b) + nAmt, vec3(0.88));

    gl_FragColor = vec4(col, a * uOpacity);
  }
`;

// ── Fallback colours for planes without a valid GIF ──────────────────────────
const FALLBACK_PALETTE: [number, number, number][] = [
  [255, 20,  120],
  [20,  255, 200],
  [160, 0,   255],
  [255, 200, 0  ],
  [0,   160, 255],
  [255, 60,  0  ],
];
let _paletteIdx = 0;

// ── GifPlane ─────────────────────────────────────────────────────────────────
export class GifPlane {
  readonly mesh: THREE.Mesh;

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

  /** Current world position (lerped) */
  readonly worldPos = new THREE.Vector3();

  constructor(cfg: PlaneConfig) {
    this._cfg = cfg;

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
        uTexture: { value: this._texture },
        uGlitch:  { value: 0 },
        uTime:    { value: 0 },
        uOpacity: { value: 0 },
      },
      vertexShader:   VERT,
      fragmentShader: FRAG,
      transparent:    true,
      depthWrite:     false,
      side:           THREE.DoubleSide,
    });

    // ─ Mesh — aspect ratio corrected later when GIF is known
    const geo  = new THREE.PlaneGeometry(1, 1);
    this.mesh  = new THREE.Mesh(geo, this._material);
    this.mesh.position.z = cfg.z;
    this.mesh.scale.setScalar(cfg.scale);
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  loadGif(gifData: GifData) {
    this._gifData = gifData;
    this._canvas.width  = gifData.width;
    this._canvas.height = gifData.height;

    // Correct aspect ratio on the mesh scale
    const aspect = gifData.width / gifData.height;
    this.mesh.scale.set(this._cfg.scale * aspect, this._cfg.scale, 1);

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
   * @param target      World-space position to follow
   * @param glitch      Glitch intensity [0..1]
   * @param time        Elapsed seconds
   * @param delta       Frame delta in seconds
   */
  update(target: THREE.Vector3, glitch: number, time: number, delta: number) {
    // ─ Lerp towards mouse world position
    this.worldPos.lerp(target, this._cfg.lerpAlpha);
    this.mesh.position.x = this.worldPos.x;
    this.mesh.position.y = this.worldPos.y;

    // ─ Subtle parallax tilt
    this.mesh.rotation.z = this.worldPos.x * 0.04;
    this.mesh.rotation.x = -this.worldPos.y * 0.025;

    // ─ Uniforms
    this._material.uniforms.uGlitch.value = glitch;
    this._material.uniforms.uTime.value   = time;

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

    // ─ Fallback: animated colour-wave procedural texture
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
        const v = (wave + noise) * (0.5 + glitch * 0.5);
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
