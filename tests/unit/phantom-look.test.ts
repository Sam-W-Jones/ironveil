import { describe, expect, it } from 'vitest';
import { defaultTuning, tuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { phantomStrength } from '../../src/game/phantomLook';

const look = tuning.phantoms;
/** Its strength at each age in its first four seconds. */
const life = Array.from({ length: 240 }, (_, age) => phantomStrength(age, false, look));

describe('how strongly a phantom shows', () => {
  it('swells and fades about twice a second', () => {
    const peaks = life.filter((it, i) => i > 0 && it > life[i - 1]! && it >= (life[i + 1] ?? 0));
    expect(peaks.length / 4).toBeGreaterThanOrEqual(1.5);
    expect(peaks.length / 4).toBeLessThanOrEqual(2.5);
    expect(Math.max(...life) - Math.min(...life)).toBeGreaterThan(0.4);
  });

  it('is never so faint that a phantom comes from nowhere', () => {
    expect(Math.min(...life)).toBeGreaterThanOrEqual(0.4);
  });

  it('is steady and faint where phantoms are shown plainly', () => {
    const plain = new Set(life.map((_, age) => phantomStrength(age, true, look)));
    expect([...plain]).toEqual([look.plainAlpha]);
    expect(look.plainAlpha).toBeLessThan(Math.min(...life));
  });

  it('is a number whatever the panel is set to', () => {
    const odd = { ...defaultTuning().phantoms, fadeMs: 0 };
    for (const age of [0, 1, 30]) expect(phantomStrength(age, false, odd)).toBeGreaterThan(0);
  });
});

describe('a phantom in a still picture', () => {
  it('has a dark middle, and a ring round it, that the smallest bullet still shows at 960 by 540', () => {
    // The view is 960 by 540 of its own pixels, so at that size a radius is in the screen's.
    const { patterns, enemies } = loadBuiltInContent();
    const theirs = JSON.stringify([...enemies.values()]);
    const radii = [...patterns.values()]
      .filter(({ id }) => theirs.includes(`"${id}"`))
      .map((it) => it.bulletRadius);
    expect(radii.length).toBeGreaterThan(5);
    const least = Math.min(...radii);
    expect(tuning.view.height).toBe(540);
    expect(2 * least * look.hole).toBeGreaterThanOrEqual(3);
    expect(least * (1 - look.hole)).toBeGreaterThanOrEqual(1);
  });
});
