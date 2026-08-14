import { LUTCubeLoader } from 'three/addons/loaders/LUTCubeLoader.js';
import type { Data3DTexture } from 'three';

export interface LUTEntry {
  texture3D: Data3DTexture;
  size:      number;
}

/** Preset names — must match `public/luts/<name>.cube` (see scripts/generate-luts.mjs). */
export const LUT_PRESETS = ['neutral', 'cinematic-teal-orange', 'glitch-neon', 'bleach-noir'] as const;
export type LUTPreset = (typeof LUT_PRESETS)[number];

const base = import.meta.env.BASE_URL;

/** Preloads every real 3D LUT (.cube) preset used by the color-grade pass. */
export async function loadLUTLibrary(): Promise<Map<LUTPreset, LUTEntry>> {
  const loader  = new LUTCubeLoader();
  const entries = new Map<LUTPreset, LUTEntry>();

  await Promise.all(LUT_PRESETS.map(async name => {
    try {
      const result = await loader.loadAsync(`${base}luts/${name}.cube`);
      entries.set(name, { texture3D: result.texture3D, size: result.size });
    } catch (err) {
      console.warn(`[gifverse] Failed to load LUT preset "${name}"`, err);
    }
  }));

  return entries;
}
