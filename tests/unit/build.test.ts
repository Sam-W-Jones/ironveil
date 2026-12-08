import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { BuildDefSchema } from '../../src/data/schemas';
import {
  DEFAULT_BUILD_ID,
  fitPart,
  isRequired,
  mechStats,
  partOf,
  SLOT_KIND,
  SLOT_NAMES,
  type Build,
} from '../../src/sim/build';

const content = loadBuiltInContent();
const startBuild = (): Build => ({ ...content.builds.get(DEFAULT_BUILD_ID)!.slots });

describe('the starting build', () => {
  it('is the fission core, biped legs and an autocannon in the left arm', () => {
    expect(startBuild()).toEqual({
      core: 'fission-core',
      legs: 'biped-legs',
      leftArm: 'autocannon',
      rightArm: null,
      head: null,
      back: null,
    });
  });

  it("gives the mech Phase 1's numbers", () => {
    // Written out, so moving the numbers into parts cannot change how the
    // starting mech plays.
    expect(mechStats(startBuild(), content, defaultTuning())).toEqual({
      player: { moveSpeed: 220, bodyRadius: 14, hitboxRadius: 4 },
      dash: { distance: 140, durationMs: 180, invulnMs: 200, cooldownMs: 900, bufferMs: 100 },
      armour: { pips: 3, hitInvulnMs: 1000, resetDelayMs: 1000 },
      heat: { capacity: 100, coolRate: 30, coolDelayMs: 400, lockoutMs: 1500 },
      guns: {
        leftArm: { patternId: 'autocannon', fireRate: 8, heatPerShot: 4, barrelLength: 24 },
        rightArm: null,
      },
    });
  });
});

describe('mechStats', () => {
  it('reads the live parts and tuning', () => {
    const own = loadBuiltInContent();
    const tuning = defaultTuning();
    const build = startBuild();
    partOf(own, build.legs, 'legs').moveSpeed = 300;
    tuning.dash.bufferMs = 0;
    const stats = mechStats(build, own, tuning);
    expect(stats.player.moveSpeed).toBe(300);
    expect(stats.dash.bufferMs).toBe(0);
  });

  it('takes a gun from each arm, and none from an empty one', () => {
    const build = startBuild();
    fitPart(build, 'rightArm', 'scattergun', content);
    const scattergun = { patternId: 'scattergun', fireRate: 2, heatPerShot: 12, barrelLength: 16 };
    expect(mechStats(build, content, defaultTuning()).guns.rightArm).toEqual(scattergun);
    fitPart(build, 'leftArm', null, content);
    expect(mechStats(build, content, defaultTuning()).guns).toEqual({
      leftArm: null,
      rightArm: scattergun,
    });
  });
});

describe('partOf', () => {
  it('refuses an unknown id, or a part of another kind', () => {
    expect(() => partOf(content, 'nope', 'core')).toThrow(/no core part "nope"/);
    expect(() => partOf(content, 'autocannon', 'legs')).toThrow(/no legs part "autocannon"/);
  });
});

describe('fitPart', () => {
  it('puts a part of the right kind in a slot', () => {
    const build = startBuild();
    expect(fitPart(build, 'rightArm', 'scattergun', content)).toBe(true);
    expect(build.rightArm).toBe('scattergun');
    // Both arm slots take the same parts.
    expect(fitPart(build, 'leftArm', 'scattergun', content)).toBe(true);
  });

  it('refuses a part of the wrong kind, or one that does not exist', () => {
    const build = startBuild();
    expect(fitPart(build, 'rightArm', 'fission-core', content)).toBe(false);
    expect(fitPart(build, 'legs', 'autocannon', content)).toBe(false);
    expect(fitPart(build, 'head', 'nope', content)).toBe(false);
    expect(build).toEqual(startBuild());
  });

  it('empties an arm, head or back, but never the core or legs', () => {
    const build = startBuild();
    expect(fitPart(build, 'leftArm', null, content)).toBe(true);
    expect(build.leftArm).toBeNull();
    expect(fitPart(build, 'core', null, content)).toBe(false);
    expect(fitPart(build, 'legs', null, content)).toBe(false);
    expect(build.core).toBe('fission-core');
  });

  it('says nothing changed when the part is already there', () => {
    const build = startBuild();
    expect(fitPart(build, 'leftArm', 'autocannon', content)).toBe(false);
    expect(fitPart(build, 'head', null, content)).toBe(false);
  });
});

describe('the slots', () => {
  it('match the build schema', () => {
    expect([...SLOT_NAMES].sort()).toEqual(Object.keys(BuildDefSchema.shape.slots.shape).sort());
  });

  it('need a core and legs, and take arms in both arm slots', () => {
    expect(SLOT_NAMES.filter(isRequired)).toEqual(['core', 'legs']);
    expect(SLOT_KIND.leftArm).toBe('arm');
    expect(SLOT_KIND.rightArm).toBe('arm');
  });
});
