import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { sparkOf } from '../../src/game/grazeSpark';
import { LAYER } from '../../src/game/layers';
import { PALETTES } from '../../src/config/palettes';
import { stepsIn } from '../../src/sim/time';
import { luminance, mixed } from './colours';

const tuning = defaultTuning();
const mech = { x: 100, y: 100 };
const at = (age: number) => sparkOf({ x: 120, y: 100, age }, mech, tuning);

describe('the spark of a near miss', () => {
  it('fades over its time, and is gone at the end of it', () => {
    const steps = stepsIn(tuning.graze.sparkMs);
    const alphas = Array.from({ length: steps }, (_, age) => at(age)!.alpha);
    expect(alphas[0]).toBe(tuning.grazeSpark.alpha);
    for (let i = 1; i < steps; i++) expect(alphas[i]).toBeLessThan(alphas[i - 1]!);
    expect(at(steps)).toBeNull();
    expect(sparkOf({ x: 120, y: 100, age: steps - 1 }, mech, tuning, 0.99)!.alpha).toBeLessThan(
      0.05,
    );
  });

  it('flies away from the mech, on the side the bullet passed', () => {
    for (const age of [0, 5]) {
      for (const { x0, y0, x1, y1 } of at(age)!.strokes) {
        expect(Math.hypot(x1 - 100, y1 - 100)).toBeGreaterThan(Math.hypot(x0 - 100, y0 - 100));
        expect(Math.min(x0, x1)).toBeGreaterThanOrEqual(120);
      }
    }
    // Every part of it stays small.
    const { length, travel } = tuning.grazeSpark;
    for (const { x1, y1 } of at(stepsIn(tuning.graze.sparkMs) - 1)!.strokes) {
      expect(Math.hypot(x1 - 120, y1 - 100)).toBeLessThanOrEqual(length + travel);
    }
  });

  it('is under every bullet, and far duller than any, in every pair of bullet colours', () => {
    expect(LAYER.effects).toBeLessThan(LAYER.playerBullets);
    expect(LAYER.effects).toBeLessThan(LAYER.enemyBullets);
    // At its strongest, over the dark of the room.
    const { color, alpha } = tuning.grazeSpark;
    const spark = luminance(mixed(tuning.view.background, color, alpha));
    for (const [name, { enemy, player }] of Object.entries(PALETTES)) {
      expect(luminance(enemy), name).toBeGreaterThan(spark * 1.4);
      expect(luminance(player), name).toBeGreaterThan(spark * 1.4);
    }
  });
});
