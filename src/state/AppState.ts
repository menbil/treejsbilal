import { Store } from './Store.ts';
import type { LUTPreset } from '../systems/LUTLibrary.ts';

export interface AppSettings {
  /** User (or OS `prefers-reduced-motion`) opt-in to a calmer experience. */
  reducedMotion: boolean;
  /** Base bloom strength added on top of the audio/scroll-reactive value. */
  bloomBase: number;
  /** Hard ceiling for glitch intensity — lowered automatically in reduced motion. */
  glitchMax: number;
  /** Multiplier applied to every plane's orbit radius. */
  orbitScale: number;
  /** Active real 3D LUT (.cube) preset — see src/systems/LUTLibrary.ts. */
  lutPreset: LUTPreset;
  /** 0 = grading disabled, 1 = full strength. */
  lutIntensity: number;
}

const MOTION_STORAGE_KEY = 'gifverse:reducedMotion';

function prefersReducedMotionOS(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

function loadStoredReducedMotion(): boolean | null {
  const raw = localStorage.getItem(MOTION_STORAGE_KEY);
  return raw === null ? null : raw === 'true';
}

export function saveReducedMotionChoice(value: boolean) {
  localStorage.setItem(MOTION_STORAGE_KEY, String(value));
}

/** Null if the user has never been asked (and the OS has no preference either). */
export function hasStoredMotionChoice(): boolean {
  return loadStoredReducedMotion() !== null || prefersReducedMotionOS();
}

const initialReducedMotion = loadStoredReducedMotion() ?? prefersReducedMotionOS();

export const DEFAULT_SETTINGS: AppSettings = {
  reducedMotion: initialReducedMotion,
  bloomBase:     0,
  glitchMax:     initialReducedMotion ? 0.12 : 1,
  orbitScale:    1,
  lutPreset:     'neutral',
  lutIntensity:  0.85,
};

export const appSettings = new Store<AppSettings>(DEFAULT_SETTINGS);

/** Convenience helper: flips reducedMotion and re-derives the glitch ceiling. */
export function setReducedMotion(enabled: boolean) {
  saveReducedMotionChoice(enabled);
  appSettings.update({
    reducedMotion: enabled,
    glitchMax:     enabled ? 0.12 : 1,
  });
}
