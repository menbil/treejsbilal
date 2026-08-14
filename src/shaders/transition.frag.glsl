uniform sampler2D tDiffuse;
uniform float     uProgress; // 1.0 at trigger → decays to 0.0
uniform float     uType;     // 0 = wipe, 1 = dissolve, 2 = chromatic burst
uniform float     uTime;
varying vec2      vUv;

float rand(vec2 co) {
  return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec3 col = texture2D(tDiffuse, vUv).rgb;

  if (uProgress > 0.001) {
    if (uType < 0.5) {
      // ── Wipe: a bright diagonal edge sweeps across the screen ───────────
      float sweep = (1.0 - uProgress) * 1.5 - 0.2;
      float edge  = vUv.x + vUv.y * 0.3;
      float band  = smoothstep(0.0, 0.09, 0.09 - abs(edge - sweep));
      col = mix(col, vec3(1.0), band * uProgress);

    } else if (uType < 1.5) {
      // ── Dissolve: noise-threshold patches fading to black ────────────────
      float n         = rand(floor(vUv * 90.0) + floor(uTime * 30.0));
      float threshold = 1.0 - uProgress;
      float mask      = step(threshold, n) * step(n, threshold + 0.5);
      col = mix(col, vec3(0.0), mask * uProgress * 0.85);

    } else {
      // ── Chromatic burst: radial RGB split + white flash from center ─────
      float d  = length(vUv - 0.5);
      float ca = uProgress * 0.045 * (1.0 - d);
      float r  = texture2D(tDiffuse, vUv + vec2(ca, 0.0)).r;
      float g  = col.g;
      float b  = texture2D(tDiffuse, vUv - vec2(ca, 0.0)).b;
      col = vec3(r, g, b) + uProgress * 0.35 * (1.0 - d);
    }
  }

  gl_FragColor = vec4(col, 1.0);
}
