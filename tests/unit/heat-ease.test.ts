import { describe, expect, it } from 'vitest';
import {
  bestEased,
  buildOf,
  easeGain,
  freshContent,
  freshTuning,
  measure,
  tweakHeat,
} from './heatMeasure';

/**
 * Easing off must beat holding the trigger (plan, Phase 8): a hand that stops
 * short of the limit and starts again at the best moment deals about 15% more
 * in 30 s than one that holds the trigger down and takes each lockout. Before,
 * the lockout drained faster than any core cools, so it never did. The measure
 * is in heatMeasure.ts; every damage is to one enemy that all of it hits.
 */

const content = freshContent();
const tuning = freshTuning();

/** What a held trigger dealt a second before the heat rule changed, from the first measure. */
const HELD_BEFORE: Record<string, number> = {
  autocannon: 5.8,
  'rotary-cannon': 8.53,
  'beam-cutter': 8.03,
  'echo-carbine': 7.87,
};

describe('easing off', () => {
  it('beats a held trigger by 10% to 40% for each core that locks, with each gun that overheats it', () => {
    for (const core of ['fission-core', 'overclocked-core', 'bastion-core']) {
      for (const arm of Object.keys(HELD_BEFORE)) {
        const gain = easeGain(content, tuning, buildOf({ core, leftArm: arm }));
        expect(gain, `${arm} on ${core}`).toBeGreaterThan(1.1);
        expect(gain, `${arm} on ${core}`).toBeLessThan(1.4);
      }
    }
  });

  it('does so a little less for the skirmish core, which cools while it fires', () => {
    for (const arm of Object.keys(HELD_BEFORE)) {
      const gain = easeGain(content, tuning, buildOf({ core: 'skirmish-core', leftArm: arm }));
      expect(gain, arm).toBeGreaterThan(1.04);
    }
  });

  it('beats it for each build in builds.json by 10% to 40%', () => {
    for (const [id, { slots }] of content.builds) {
      const gain = easeGain(content, tuning, buildOf(slots));
      expect(gain, id).toBeGreaterThan(1.1);
      expect(gain, id).toBeLessThan(1.4);
    }
  });

  it('leaves a held trigger with what it dealt before, within 5%', () => {
    for (const [arm, before] of Object.entries(HELD_BEFORE)) {
      const held = measure(content, tuning, buildOf({ leftArm: arm }), { kind: 'held' }).rate;
      expect(held, arm).toBeGreaterThan(before * 0.95);
    }
  });

  it('is not worth it with no rested cooling, which is the rule that makes it so', () => {
    const build = buildOf({ leftArm: 'autocannon' });
    tweakHeat((heat) => ({ ...heat, restMs: undefined, restCool: undefined }));
    const eased = bestEased(content, tuning, build).rate;
    const held = measure(content, tuning, build, { kind: 'held' }).rate;
    tweakHeat(null);
    expect(eased).toBeLessThan(held);
  });
});
