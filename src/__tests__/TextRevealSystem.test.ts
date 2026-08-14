import { describe, it, expect, beforeEach } from 'vitest';
import { TextRevealSystem } from '../ui/TextRevealSystem.ts';

function setupDom() {
  document.body.innerHTML = `
    <div class="scroll-text" data-at="0.2">Intro</div>
    <div class="scroll-text" data-at="0.5" data-invert="true">Midpoint</div>
    <div class="scroll-text" data-at="0.8">Outro</div>
  `;
}

describe('TextRevealSystem', () => {
  beforeEach(() => setupDom());

  it('reports thresholds from data-at attributes', () => {
    const texts = new TextRevealSystem();
    expect(texts.thresholds).toEqual([0.2, 0.5, 0.8]);
  });

  it('activates the matching text zone within the tolerance band', () => {
    const texts = new TextRevealSystem();
    texts.update(0.2, 1 / 60, true);

    const active = document.querySelectorAll('.scroll-text.active');
    expect(active.length).toBe(1);
    expect(active[0].textContent).toBe('Intro');
  });

  it('deactivates the previous zone when moving to a new one', () => {
    const texts = new TextRevealSystem();
    texts.update(0.2, 1 / 60, true);
    texts.update(0.8, 1 / 60, true);

    const active = document.querySelectorAll('.scroll-text.active');
    expect(active.length).toBe(1);
    expect(active[0].textContent).toBe('Outro');
  });

  it('activates no zone when brightness is far from every threshold', () => {
    const texts = new TextRevealSystem();
    texts.update(0.35, 1 / 60, true);

    expect(document.querySelectorAll('.scroll-text.active').length).toBe(0);
  });

  it('ramps invertValue toward 1 for an invert zone when allowInvert is true', () => {
    const texts = new TextRevealSystem();
    for (let i = 0; i < 120; i++) texts.update(0.5, 1 / 60, true);

    expect(texts.invertValue).toBeGreaterThan(0.9);
  });

  it('keeps invertValue at 0 for an invert zone when allowInvert is false (reduced motion)', () => {
    const texts = new TextRevealSystem();
    for (let i = 0; i < 120; i++) texts.update(0.5, 1 / 60, false);

    expect(texts.invertValue).toBeCloseTo(0, 5);
  });
});
