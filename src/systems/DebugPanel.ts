import { Pane } from 'tweakpane';
import { appSettings, setReducedMotion } from '../state/AppState.ts';
import { LUT_PRESETS } from './LUTLibrary.ts';
import type { ScrollTracker } from '../ScrollTracker.ts';

/**
 * "Director mode" — a hidden-by-default live tweak panel (press the
 * backtick key ` to toggle). Doubles as a demonstration of the tunable
 * parameters for anyone inspecting the project.
 */
export class DebugPanel {
  private readonly _pane: Pane;
  private _visible = false;

  constructor(scroll: ScrollTracker) {
    this._pane = new Pane({ title: 'director mode' });
    const el = this._pane.element;
    el.style.position = 'fixed';
    el.style.top      = '12px';
    el.style.right    = '12px';
    el.style.zIndex   = '200';
    el.style.width    = '260px';
    el.style.display  = 'none';

    const settings = { ...appSettings.value };

    const motion = this._pane.addFolder({ title: 'motion' });
    motion.addBinding(settings, 'reducedMotion', { label: 'reduced motion' })
      .on('change', ev => setReducedMotion(ev.value));

    const fx = this._pane.addFolder({ title: 'post-fx' });
    fx.addBinding(settings, 'bloomBase', { label: 'bloom base', min: 0, max: 1.5, step: 0.01 })
      .on('change', ev => appSettings.update({ bloomBase: ev.value }));
    fx.addBinding(settings, 'glitchMax', { label: 'glitch ceiling', min: 0, max: 1, step: 0.01 })
      .on('change', ev => appSettings.update({ glitchMax: ev.value }));
    fx.addBinding(settings, 'orbitScale', { label: 'orbit scale', min: 0.3, max: 2, step: 0.01 })
      .on('change', ev => appSettings.update({ orbitScale: ev.value }));

    // ─ Real 3D LUT (.cube) color grading — see src/systems/LUTLibrary.ts
    const grade = this._pane.addFolder({ title: 'color grade (LUT)' });
    grade.addBinding(settings, 'lutPreset', {
      label: 'preset',
      options: Object.fromEntries(LUT_PRESETS.map(p => [p, p])),
    }).on('change', ev => appSettings.update({ lutPreset: ev.value }));
    grade.addBinding(settings, 'lutIntensity', { label: 'intensity', min: 0, max: 1, step: 0.01 })
      .on('change', ev => appSettings.update({ lutIntensity: ev.value }));

    // ─ Real Lenis smooth-scroll tuning
    const motionFeel = this._pane.addFolder({ title: 'scroll feel (Lenis)' });
    motionFeel.addBinding(scroll, 'lenisDuration', { label: 'duration', min: 0.3, max: 3, step: 0.05 });
    motionFeel.addBinding(scroll, 'wheelMultiplier', { label: 'wheel mult.', min: 0.2, max: 2.5, step: 0.05 });

    window.addEventListener('keydown', e => {
      if (e.key === '`') this.toggle();
    });
  }

  toggle() {
    this._visible = !this._visible;
    this._pane.element.style.display = this._visible ? 'block' : 'none';
  }
}

