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
