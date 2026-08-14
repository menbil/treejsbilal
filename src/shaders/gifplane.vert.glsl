uniform float uTime;
uniform float uGlitch;
uniform float uBass;
uniform float uMid;
uniform float uPointSize;
varying vec2  vUv;

void main() {
  // Points geometry has no built-in UV — derive it from the flat grid
  // position, which stays in [-0.5, 0.5] regardless of the mesh's scale.
  vUv = position.xy + 0.5;
  vec3 pos = position;

  // ── Bass: radial membrane ripple ──────────────────────────────────────
  vec2  fc   = vUv - 0.5;
  float dist = length(fc) * 2.0;
  float membrane = sin(dist * 10.0 - uTime * 6.0) * (1.0 - dist * 0.4);
  pos.z += membrane * uBass * 0.55;

  // ── Mid: flag-wave propagating along X ───────────────────────────────
  float flag = sin(vUv.x * 6.28318 + uTime * 3.5) * (vUv.y * 0.8 + 0.2);
  pos.z += flag * uMid * 0.25;

  // ── Glitch: per-point scatter (each point jitters independently) ──────
  float jx = sin(vUv.y * 60.0 + uTime * 28.0 + pos.x * 13.0) * uGlitch * 0.05;
  float jy = cos(vUv.x * 50.0 + uTime * 22.0 + pos.y * 17.0) * uGlitch * 0.035;
  float jz = sin((vUv.x + vUv.y) * 40.0 + uTime * 19.0) * uGlitch * 0.14;
  pos.x += jx;
  pos.y += jy;
  pos.z += jz;

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  // Perspective-scaled point size (uPointSize precomputed in JS from the
  // plane's world-space point spacing so the cloud reads as one image).
  gl_PointSize = uPointSize / max(0.001, -mvPosition.z);
}

