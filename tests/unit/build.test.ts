import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { BuildDefSchema } from '../../src/data/schemas';
import {
  DEFAULT_BUILD_ID,
  fitPart,
  fitRefusal,
  isRequired,
  mechStats,
  partOf,
  SLOT_NAMES,
  slotKinds,
  type Build,
} from '../../src/sim/build';
import { USUAL_KINDS } from '../../src/sim/slots';

const content = loadBuiltInContent();
const startBuild = (): Build => ({ ...content.builds.get(DEFAULT_BUILD_ID)!.slots });

/** What a slot without a back part gives. */
const none = {
  ...{ part: null, pulse: null, vent: null, aegis: null, stillness: null },
  ...{ rush: null, exchange: null, opposite: null },
};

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
      player: { moveSpeed: 220, glide: null, drift: null, bodyRadius: 14, hitboxRadius: 4 },
      dash: {
        ...{ distance: 140, durationMs: 180, invulnMs: 200, cooldownMs: 900 },
        ...{ charges: 1, gapMs: 30, bufferMs: 100, slips: false },
      },
      armour: { pips: 3, hitInvulnMs: 1000, resetDelayMs: 1000 },
      heat: {
        ...{ capacity: 100, coolRate: 30, coolDelayMs: 400, lockoutMs: 1500, floor: 0 },
        ...{ restMs: 520, restCool: 12 },
      },
      guns: {
        leftArm: {
          patternId: 'autocannon',
          fireRate: 8,
          heatPerShot: 4,
          barrelLength: 24,
          charge: null,
          single: false,
          family: 'gun',
        },
        ...{ rightArm: null, head: null, back: null },
      },
      budget: { powerSupply: 14, powerDraw: 4, weight: 7, carry: 12, heatLoad: 0 },
      speedShare: 1,
      exposure: 0,
      ...{ scanner: null, homing: 0, luck: null, heatPerKill: 0, sight: null, held: null },
      ...{ coolsByGraze: null, intake: null, turnDeg: 0, quirks: {} },
      backs: { leftArm: none, rightArm: none, head: none, back: none },
      // Only a melee arm gives any.
      guard: { arms: 0, most: 0, rules: defaultTuning().guard },
      ...{ headPart: null, couplings: [] },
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
    const scattergun = {
      patternId: 'scattergun',
      fireRate: 2,
      heatPerShot: 12,
      barrelLength: 16,
      charge: null,
      single: false,
      family: 'gun',
    };
    expect(mechStats(build, content, defaultTuning()).guns.rightArm).toEqual(scattergun);
    fitPart(build, 'leftArm', null, content);
    expect(mechStats(build, content, defaultTuning()).guns).toEqual({
      ...{ leftArm: null, head: null, back: null },
      rightArm: scattergun,
    });
  });
});

describe('the budgets in mechStats', () => {
  it("slow the walk and shorten the dash once the weight passes the legs' carry", () => {
    const own = loadBuiltInContent();
    const build = startBuild();
    // 7 weight against a carry of 4: 3 over, 12% slower.
    partOf(own, build.legs, 'legs').carry = 4;
    const stats = mechStats(build, own, defaultTuning());
    expect(stats.speedShare).toBeCloseTo(0.88, 12);
    expect(stats.player.moveSpeed).toBeCloseTo(220 * 0.88, 9);
    expect(stats.dash.distance).toBeCloseTo(140 * 0.88, 9);
    // The dash takes as long as before, so it is slower too.
    expect(stats.dash.durationMs).toBe(180);
  });

  it('put the heat floor at the heat loads added up', () => {
    const build = { ...startBuild(), rightArm: 'scattergun' };
    expect(mechStats(build, content, defaultTuning()).heat.floor).toBe(8);
  });
});

describe('partOf', () => {
  it('refuses an unknown id, or a part of another kind', () => {
    expect(() => partOf(content, 'nope', 'core')).toThrow(/no core part "nope"/);
    expect(() => partOf(content, 'autocannon', 'legs')).toThrow(/no legs part "autocannon"/);
  });
});

describe('fitRefusal', () => {
  it('says why a part cannot go in a slot', () => {
    const build = startBuild();
    expect(fitRefusal(build, 'rightArm', 'scattergun', content)).toBeNull();
    expect(fitRefusal(build, 'rightArm', 'fission-core', content)).toBe('kind');
    expect(fitRefusal(build, 'head', 'nope', content)).toBe('kind');
    expect(fitRefusal(build, 'legs', null, content)).toBe('required');
    expect(fitRefusal(build, 'leftArm', null, content)).toBeNull();
  });

  it('refuses a part that would draw more power than the core supplies', () => {
    const own = loadBuiltInContent();
    const build = startBuild();
    // 14 power: legs 2 and autocannon 2 leave 10, and a scattergun draws 3.
    partOf(own, 'scattergun', 'arm').powerDraw = 10;
    expect(fitRefusal(build, 'rightArm', 'scattergun', own)).toBeNull();
    partOf(own, 'scattergun', 'arm').powerDraw = 11;
    expect(fitRefusal(build, 'rightArm', 'scattergun', own)).toBe('power');
    // In place of the autocannon, it has 2 more power to draw on.
    expect(fitRefusal(build, 'leftArm', 'scattergun', own)).toBeNull();
  });
});

describe('fitPart', () => {
  it('keeps to the power limit, unless told not to', () => {
    const own = loadBuiltInContent();
    partOf(own, 'scattergun', 'arm').powerDraw = 11;
    const build = startBuild();
    expect(fitPart(build, 'rightArm', 'scattergun', own)).toBe(false);
    expect(build.rightArm).toBeNull();
    expect(fitPart(build, 'rightArm', 'scattergun', own, { power: false })).toBe(true);
    expect(build.rightArm).toBe('scattergun');
    // Only the power limit gives way.
    expect(fitPart(build, 'head', 'scattergun', own, { power: false })).toBe(false);
    expect(fitPart(build, 'core', null, own, { power: false })).toBe(false);
  });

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
    expect(slotKinds(startBuild(), content.parts)).toEqual(USUAL_KINDS);
    expect([USUAL_KINDS.leftArm, USUAL_KINDS.rightArm]).toEqual(['arm', 'arm']);
  });
});
