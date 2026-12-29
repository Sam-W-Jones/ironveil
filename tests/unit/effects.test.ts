import { describe, expect, it } from 'vitest';
import {
  burstShare,
  DeathWatch,
  flashStrength,
  mixColor,
  warningRadius,
} from '../../src/stage/effects';
import { loadBuiltInContent } from '../../src/data/content';
import { createEnemy, type Enemy } from '../../src/sim/enemies';
import { Rng } from '../../src/sim/rng';

describe('a flash', () => {
  it('is full in the step of the hit and fades evenly to nothing over its time', () => {
    // 100 ms is 6 steps.
    const strengths = [0, 1, 2, 3, 4, 5, 6, 7].map((since) => flashStrength(since, 100));
    const want = [1, 5 / 6, 4 / 6, 3 / 6, 2 / 6, 1 / 6, 0, 0];
    expect(strengths).toEqual(want.map((value) => expect.closeTo(value, 12)));
  });

  it('shows nothing before the first hit, or with no time', () => {
    expect(flashStrength(null, 100)).toBe(0);
    expect(flashStrength(0, 0)).toBe(0);
  });
});

describe('the spawn warning', () => {
  it('starts at scale times the radius and closes evenly onto the edge as warmup ends', () => {
    // 600 ms is 36 steps.
    expect(warningRadius(0, 600, 14, 3)).toBe(42);
    expect(warningRadius(18, 600, 14, 3)).toBe(28);
    expect(warningRadius(36, 600, 14, 3)).toBe(14);
    expect(warningRadius(50, 600, 14, 3)).toBe(14);
  });

  it('sits on the edge with no warmup, or a scale of 1', () => {
    expect(warningRadius(0, 0, 14, 3)).toBe(14);
    expect(warningRadius(0, 600, 14, 1)).toBe(14);
  });
});

describe('a death burst', () => {
  const burst = { x: 0, y: 0, radius: 14, born: 100 };

  it('runs from its first step to the end of its time', () => {
    // 300 ms is 18 steps.
    expect(burstShare(burst, 100, 300)).toBe(0);
    expect(burstShare(burst, 109, 300)).toBe(0.5);
    expect(burstShare(burst, 118, 300)).toBe(1);
    expect(burstShare(burst, 200, 300)).toBe(1);
  });

  it('is over at once with no time', () => {
    expect(burstShare(burst, 100, 0)).toBe(1);
  });
});

describe('mixing colours', () => {
  it('goes channel by channel from one colour to the other', () => {
    expect(mixColor(0x102030, 0x90a0b0, 0)).toBe(0x102030);
    expect(mixColor(0x102030, 0x90a0b0, 1)).toBe(0x90a0b0);
    expect(mixColor(0x102030, 0x90a0b0, 0.5)).toBe(0x506070);
    expect(mixColor(0x000000, 0xffffff, 0.5)).toBe(0x808080);
  });
});

describe('the death watch', () => {
  const def = loadBuiltInContent().enemies.get('husk')!;
  const rng = new Rng(1);
  const husk = (): Enemy => createEnemy(0, def, { x: 0, y: 0 }, 0, rng);

  function deathsOver(...frames: Enemy[][]): Enemy[][] {
    const watch = new DeathWatch();
    return frames.map((enemies) => {
      const died: Enemy[] = [];
      watch.look(enemies, (enemy) => died.push(enemy));
      return died;
    });
  }

  it('reports each enemy killed since it last looked, once', () => {
    const [a, b, c] = [husk(), husk(), husk()];
    b.harm = def.health;
    c.harm = def.health + 3;
    expect(deathsOver([a, b, c], [a], [a], [])).toEqual([[], [b, c], [], []]);
  });

  it('waits for a killed enemy to be gone from the list', () => {
    const [a, b] = [husk(), husk()];
    b.harm = def.health;
    expect(deathsOver([a, b], [a, b], [a])).toEqual([[], [], [b]]);
  });

  it('ignores enemies taken away alive, as by a room reset, and new ones', () => {
    const [a, b] = [husk(), husk()];
    expect(deathsOver([a], [b], [])).toEqual([[], [], []]);
  });
});
