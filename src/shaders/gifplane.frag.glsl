uniform sampler2D uTexture;
uniform float     uGlitch;
uniform float     uTime;
uniform float     uOpacity;
uniform float     uTreble;
uniform float     uBrightness;
varying vec2      vUv;

float rand(vec2 co) {
  return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  // ── Circular point sprite mask (Points geometry has no natural shape) ──
  vec2  pc = gl_PointCoord - 0.5;
  float pd = length(pc);
  if (pd > 0.5) discard;

  vec2 uv = vUv;

  // ── Block tear ────────────────────────────────────────────────────────
  float blockSize = 0.04 + rand(vec2(floor(uTime * 9.0), 0.0)) * 0.12;
  float blockY    = floor(uv.y / blockSize) * blockSize;
  float blockSeed = rand(vec2(blockY, floor(uTime * 14.0)));
  float tear      = step(0.87, blockSeed) * uGlitch
                    * (rand(vec2(blockY, uTime * 0.31)) - 0.5) * 0.18;
  uv.x = fract(uv.x + tear);

  // ── Chromatic aberration — treble boosts the split ────────────────────
  float ca = uGlitch * 0.022 + 0.0015 + uTreble * 0.012;
  float r  = texture2D(uTexture, vec2(uv.x + ca, uv.y)).r;
  float g  = texture2D(uTexture, uv).g;
  float b  = texture2D(uTexture, vec2(uv.x - ca, uv.y)).b;
  float a  = texture2D(uTexture, uv).a;

  // GIF transparency (or near-black background) punches a hole in the
  // cloud — this is what makes it read as scattered particles tracing the
  // subject instead of a filled rectangle.
  if (a < 0.06) discard;

  // ── Digital noise overlay ─────────────────────────────────────────────
  float noise = rand(uv * vec2(1920.0, 1080.0) + fract(uTime * 17.37));
  float nAmt  = noise * (uGlitch * 0.14 + uTreble * 0.09);

  // ── Gamma lift + scroll-driven brightness ─────────────────────────────
  vec3 col = pow(vec3(r, g, b) + nAmt, vec3(0.88));
  col *= (0.45 + uBrightness * 1.6);

  // Soft circular falloff so points blend rather than showing hard edges
  float edgeFade = smoothstep(0.5, 0.32, pd);

  gl_FragColor = vec4(col, a * uOpacity * edgeFade);
}

