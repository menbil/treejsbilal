// Generates real 3D LUT (.cube) files consumed by three.js's LUTCubeLoader +
// LUTPass — genuine texture-based color grading (not a parametric shader
// substitute). Run once via `npm run generate-luts` whenever a look changes.
//
// .cube format spec: https://web.archive.org/web/20220220033515/https://wwwimages2.adobe.com/content/dam/acom/en/products/speedgrade/cc/pdfs/cube-lut-specification-1.0.pdf
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR   = join(__dirname, '..', 'public', 'luts');
const SIZE      = 16; // LUT_3D_SIZE — 16^3 = 4096 entries, plenty for screen-space grading

function clamp01(v) { return Math.min(1, Math.max(0, v)); }
function luminance(r, g, b) { return 0.299 * r + 0.587 * g + 0.114 * b; }
function smoothstep(a, b, x) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** @type {Record<string, (r:number,g:number,b:number)=>[number,number,number]>} */
const LOOKS = {
  neutral: (r, g, b) => [r, g, b],

  // Cinematic teal-shadows / orange-highlights split-tone + gentle S-curve.
  'cinematic-teal-orange': (r, g, b) => {
    const lum      = luminance(r, g, b);
    const shadowAmt    = smoothstep(0.55, 0.0, lum);
    const highlightAmt = smoothstep(0.45, 1.0, lum);
    let R = r + 0.08 * highlightAmt - 0.055 * shadowAmt;
    let G = g + 0.02 * highlightAmt + 0.015 * shadowAmt;
    let B = b - 0.06 * highlightAmt + 0.085 * shadowAmt;
    R = (R - 0.5) * 1.08 + 0.5;
    G = (G - 0.5) * 1.08 + 0.5;
    B = (B - 0.5) * 1.08 + 0.5;
    return [clamp01(R), clamp01(G), clamp01(B)];
  },

  // Magenta/cyan cross-process pop — matches the existing glitch/rose palette.
  'glitch-neon': (r, g, b) => {
    let R = r * 1.16 + 0.035;
    let G = g * 0.84;
    let B = b * 1.22 + 0.05;
    const lum = luminance(R, G, B);
    R = lum + (R - lum) * 1.35;
    G = lum + (G - lum) * 1.35;
    B = lum + (B - lum) * 1.35;
    return [clamp01(R), clamp01(G), clamp01(B)];
  },

  // Desaturated, high-contrast, cool-toned "bleach bypass" film noir.
  'bleach-noir': (r, g, b) => {
    const lum = luminance(r, g, b);
    let R = r + (lum - r) * 0.55;
    let G = g + (lum - g) * 0.55;
    let B = b + (lum - b) * 0.55;
    R = (R - 0.5) * 1.35 + 0.5 - 0.03;
    G = (G - 0.5) * 1.35 + 0.5;
    B = (B - 0.5) * 1.35 + 0.5 + 0.04;
    return [clamp01(R), clamp01(G), clamp01(B)];
  },
};

mkdirSync(OUT_DIR, { recursive: true });

for (const [name, look] of Object.entries(LOOKS)) {
  const lines = [
    `TITLE "${name}"`,
    `LUT_3D_SIZE ${SIZE}`,
    'DOMAIN_MIN 0.0 0.0 0.0',
    'DOMAIN_MAX 1.0 1.0 1.0',
  ];

  // Per the .cube spec, red iterates fastest, then green, then blue.
  for (let b = 0; b < SIZE; b++) {
    for (let g = 0; g < SIZE; g++) {
      for (let r = 0; r < SIZE; r++) {
        const [outR, outG, outB] = look(r / (SIZE - 1), g / (SIZE - 1), b / (SIZE - 1));
        lines.push(`${outR.toFixed(6)} ${outG.toFixed(6)} ${outB.toFixed(6)}`);
      }
    }
  }

  const filePath = join(OUT_DIR, `${name}.cube`);
  writeFileSync(filePath, lines.join('\n') + '\n', 'utf-8');
  console.log(`[generate-luts] wrote ${filePath}`);
}
