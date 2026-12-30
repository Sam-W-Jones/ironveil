import { describe, expect, it } from 'vitest';
import { PatternDefSchema } from '../../src/data/schemas';
import {
  addShotHeat,
  createHeat,
  heatShare,
  floorShare,
  isOverheated,
  stepHeat,
  type Heat,
  type HeatSettings,
} from '../../src/sim/heat';
import { startPattern } from '../../src/sim/patterns';
import {
  createWeapon,
  pullTriggers,
  type GunSettings,
  type PerArm,
  type Weapon,
} from '../../src/sim/weapon';

/**
 * The starting parts' numbers, written out here so the tests keep checking
 * them whatever parts.json and tuning.ts say: the autocannon fires 8 shots
 * a second at 4 heat a shot, and the fission core holds 100 heat and cools
 * at 30 a second after a 400 ms pause. An overheat locks for 1.5 s. The
 * scattergun fires 2 shots a second at 12 heat a shot.
 */
const gun: GunSettings = {
  patternId: 'autocannon',
  fireRate: 8,
  heatPerShot: 4,
  barrelLength: 24,
  charge: null,
  single: false,
};
const scatter: GunSettings = {
  patternId: 'scattergun',
  fireRate: 2,
  heatPerShot: 12,
  barrelLength: 16,
  charge: null,
  single: false,
};
const heatSettings: HeatSettings = {
  capacity: 100,
  coolRate: 30,
  coolDelayMs: 400,
  lockoutMs: 1500,
  floor: 0,
};
/** The same with a standing heat load of 52 from the parts. */
const warm: HeatSettings = { ...heatSettings, floor: 52 };

const shots = (heat: Heat, n: number) => {
  for (let i = 0; i < n; i++) addShotHeat(heat, gun.heatPerShot, heatSettings);
};
const steps = (heat: Heat, n: number) => {
  for (let i = 0; i < n; i++) stepHeat(heat, heatSettings);
};

/**
 * Holds or lets go of the trigger for each step, with `arm` in the left arm
 * and the right arm empty, and returns the steps that fired.
 */
function trigger(
  weapon: Weapon,
  held: (step: number) => boolean,
  count: number,
  arm: GunSettings | null = gun,
) {
  return triggerBoth(weapon, held, count, { leftArm: arm, rightArm: null }).leftArm;
}

/** The same with a gun, or none, in each arm: the steps each arm fired. */
function triggerBoth(
  weapon: Weapon,
  held: (step: number) => boolean,
  count: number,
  guns: PerArm<GunSettings | null>,
) {
  const fired = { leftArm: [] as number[], rightArm: [] as number[] };
  for (let i = 0; i < count; i++) {
    const shots = pullTriggers(weapon, held(i), guns, heatSettings);
    if (shots.leftArm) fired.leftArm.push(i);
    if (shots.rightArm) fired.rightArm.push(i);
  }
  return fired;
}

const held = () => true;
/** A burst of three volleys 100 ms apart, which keeps an emitter busy for 12 steps. */
const burst = PatternDefSchema.parse({
  id: 'burst',
  bulletsPerVolley: 1,
  spreadDeg: 0,
  speed: 600,
  volleys: 3,
  volleyIntervalMs: 100,
  aim: 'fixed',
  bulletRadius: 4,
});

const gaps = (fired: number[]) => fired.slice(1).map((step, i) => step - fired[i]!);

describe('heat', () => {
  it("builds by the arm's heat per shot", () => {
    const heat = createHeat();
    shots(heat, 3);
    expect(heat.value).toBe(12);
    expect(heatShare(heat, heatSettings)).toBeCloseTo(0.12, 12);
  });

  it('holds for 400 ms after the last shot, then cools at 30 a second', () => {
    const heat = createHeat();
    shots(heat, 5);
    // 400 ms is 24 steps: the first 23 hold, and the 24th starts cooling.
    steps(heat, 23);
    expect(heat.value).toBe(20);
    steps(heat, 1);
    expect(heat.value).toBe(19.5);
    // Half a second of cooling takes off 15.
    steps(heat, 29);
    expect(heat.value).toBeCloseTo(5, 9);
  });

  it('cools no lower than zero', () => {
    const heat = createHeat();
    shots(heat, 1);
    steps(heat, 24 + 60);
    expect(heat.value).toBe(0);
  });

  it('starts the pause again with each shot', () => {
    const heat = createHeat();
    shots(heat, 5);
    steps(heat, 30);
    const cooled = heat.value;
    expect(cooled).toBeLessThan(20);
    shots(heat, 1);
    steps(heat, 23);
    expect(heat.value).toBe(cooled + 4);
  });

  it('overheats on the shot that reaches the capacity, and not before', () => {
    const heat = createHeat();
    shots(heat, 24);
    expect(heat.value).toBe(96);
    expect(isOverheated(heat)).toBe(false);
    shots(heat, 1);
    expect(heat.value).toBe(100);
    expect(isOverheated(heat)).toBe(true);
  });

  it('stops at the capacity when a shot would pass it', () => {
    const heat = createHeat();
    shots(heat, 24);
    addShotHeat(heat, 30, heatSettings);
    expect(heat.value).toBe(100);
    expect(isOverheated(heat)).toBe(true);
  });

  it('locks for exactly 1.5 s after an overheat, while the heat drains to zero', () => {
    const heat = createHeat();
    shots(heat, 25);
    // 1.5 s is 90 steps: locked through step 89, draining evenly.
    for (let step = 1; step < 90; step++) {
      stepHeat(heat, heatSettings);
      expect(isOverheated(heat), `step ${step}`).toBe(true);
      expect(heat.value).toBeCloseTo(100 * (1 - step / 90), 9);
    }
    stepHeat(heat, heatSettings);
    expect(isOverheated(heat)).toBe(false);
    expect(heat.value).toBe(0);
  });
});

describe('the heat floor', () => {
  it('lifts the heat to the floor at once, and holds it there', () => {
    const heat = createHeat();
    stepHeat(heat, warm);
    expect(heat.value).toBe(52);
    for (let i = 0; i < 120; i++) stepHeat(heat, warm);
    expect(heat.value).toBe(52);
  });

  it('stops the cooling at the floor', () => {
    const heat = createHeat();
    stepHeat(heat, warm);
    addShotHeat(heat, 12, warm);
    // Cooling starts 400 ms (24 steps) after the shot, at 0.5 a step, so 12
    // heat takes 24 steps to go. After 23 of them, 0.5 is left.
    for (let i = 0; i < 23 + 23; i++) stepHeat(heat, warm);
    expect(heat.value).toBeCloseTo(52.5, 9);
    stepHeat(heat, warm);
    expect(heat.value).toBe(52);
    stepHeat(heat, warm);
    expect(heat.value).toBe(52);
  });

  it('leaves less room to fire: the autocannon overheats on the 12th shot, not the 25th', () => {
    const weapon = createWeapon();
    const fired: number[] = [];
    for (let i = 0; i < 100; i++) {
      const shots = pullTriggers(weapon, true, { leftArm: gun, rightArm: null }, warm);
      if (shots.leftArm) fired.push(i);
    }
    // 48 heat of room is 12 shots of 4.
    expect(fired).toHaveLength(12);
    expect(fired.at(-1)).toBe(83);
    expect(isOverheated(weapon.heat)).toBe(true);
  });

  it('drains to the floor during a lockout, not to zero', () => {
    const heat = createHeat();
    addShotHeat(heat, 100, warm);
    expect(isOverheated(heat)).toBe(true);
    // Half way through the 90-step lockout: half way from 100 to 52.
    for (let i = 0; i < 45; i++) stepHeat(heat, warm);
    expect(heat.value).toBeCloseTo(76, 9);
    for (let i = 0; i < 45; i++) stepHeat(heat, warm);
    expect(isOverheated(heat)).toBe(false);
    expect(heat.value).toBe(52);
  });

  it('cools as before when a part with a heat load comes off', () => {
    const heat = createHeat();
    stepHeat(heat, warm);
    // The floor drops to 0: from 52 the heat cools 0.5 a step, at once,
    // since nothing has fired.
    stepHeat(heat, heatSettings);
    expect(heat.value).toBe(51.5);
  });

  it('shows on the bar as a share of the capacity', () => {
    expect(floorShare(warm)).toBe(0.52);
    expect(floorShare(heatSettings)).toBe(0);
    expect(floorShare({ ...warm, floor: 150 })).toBe(1);
  });
});

describe('the trigger', () => {
  it('fires at once, then 8 shots a second: 8 and 7 steps apart in turn', () => {
    const fired = trigger(createWeapon(), () => true, 61);
    expect(fired).toEqual([0, 8, 15, 23, 30, 38, 45, 53, 60]);
  });

  it('fires nothing while the trigger is not held', () => {
    expect(trigger(createWeapon(), () => false, 60)).toEqual([]);
  });

  it('fires a fresh press at once once the gun has reloaded', () => {
    const weapon = createWeapon();
    // One shot, let go, then held again from step 20.
    expect(trigger(weapon, (i) => i === 0 || i >= 20, 30)).toEqual([0, 20, 28]);
  });

  it('never fires faster than the fire rate, however fast the trigger is tapped', () => {
    const weapon = createWeapon();
    const fired = trigger(weapon, (i) => i % 2 === 0, 200);
    expect(fired.length).toBeGreaterThan(10);
    for (const gap of gaps(fired)) expect(gap).toBeGreaterThanOrEqual(7.5);
    // A press during the reload waits for it, rather than being dropped.
    expect(trigger(createWeapon(), (i) => i === 0 || i >= 3, 10)).toEqual([0, 8]);
  });

  it('builds heat with each shot, and overheats on the 25th in a row', () => {
    const weapon = createWeapon();
    const fired = trigger(weapon, () => true, 181);
    expect(fired).toHaveLength(25);
    expect(fired.at(-1)).toBe(180);
    expect(isOverheated(weapon.heat)).toBe(true);
  });

  it('locks the gun for 1.5 s after an overheat, then fires again at once', () => {
    const weapon = createWeapon();
    const fired = trigger(weapon, () => true, 280);
    // The 25th shot overheats in step 180; 90 steps later the gun fires
    // again, and keeps its 8 a second.
    expect(fired.filter((step) => step > 180)).toEqual([270, 278]);
    expect(weapon.heat.value).toBeCloseTo(8, 9);
  });

  it('cools between bursts, so short bursts never overheat', () => {
    const weapon = createWeapon();
    // Bursts of 1 s with 1.5 s pauses: each adds 32 heat and the pause
    // takes off more than that.
    const fired = trigger(weapon, (i) => i % 150 < 60, 1500);
    expect(isOverheated(weapon.heat)).toBe(false);
    expect(fired).toHaveLength(80);
    expect(weapon.heat.value).toBeLessThan(33);
  });

  it("waits while the last shot's pattern is still firing its volleys", () => {
    const weapon = createWeapon();
    const { emitter } = weapon.guns.leftArm;
    startPattern(emitter, burst);
    expect(trigger(weapon, held, 1)).toEqual([]);
    emitter.pattern = null;
    expect(trigger(weapon, held, 1)).toEqual([0]);
  });

  it('never fires with no arm, but the heat still cools', () => {
    const weapon = createWeapon();
    const alone = createHeat();
    shots(weapon.heat, 10);
    shots(alone, 10);
    // 1 s held, against the same heat left to cool on its own.
    expect(trigger(weapon, () => true, 60, null)).toEqual([]);
    steps(alone, 60);
    expect(weapon.heat.value).toBe(alone.value);
    expect(weapon.heat.value).toBeGreaterThan(0);
    expect(weapon.heat.value).toBeLessThan(40);
  });

  it('takes a new fire rate from the next shot', () => {
    const weapon = createWeapon();
    const faster = { ...gun, fireRate: 20 };
    expect(trigger(weapon, () => true, 9)).toEqual([0, 8]);
    // 20 a second is a shot every 3 steps.
    const fired = trigger(weapon, () => true, 13, faster).map((i) => i + 9);
    expect(fired).toEqual([15, 18, 21]);
  });
});

describe('two arms', () => {
  it('fire together from one trigger, each at its own rate', () => {
    const fired = triggerBoth(createWeapon(), held, 61, { leftArm: gun, rightArm: scatter });
    expect(fired.leftArm).toEqual([0, 8, 15, 23, 30, 38, 45, 53, 60]);
    // 2 a second is a shot every 30 steps.
    expect(fired.rightArm).toEqual([0, 30, 60]);
  });

  it('share the heat, so two autocannons overheat in half the shots', () => {
    const weapon = createWeapon();
    const fired = triggerBoth(weapon, held, 190, { leftArm: gun, rightArm: gun });
    // 8 heat a step that both fire: the 13th pair reaches 104, in step 90.
    // The lockout holds both for 90 steps, then both fire again at once.
    const expected = [0, 8, 15, 23, 30, 38, 45, 53, 60, 68, 75, 83, 90, 180, 188];
    expect(fired.leftArm).toEqual(expected);
    expect(fired.rightArm).toEqual(expected);
  });

  it('go by the heat at the start of the step, so neither arm comes first', () => {
    const weapon = createWeapon();
    weapon.heat.value = 90;
    // 4 + 12 more passes 100: both fire, and then the heat locks both.
    const fired = triggerBoth(weapon, held, 1, { leftArm: gun, rightArm: scatter });
    expect(fired).toEqual({ leftArm: [0], rightArm: [0] });
    expect(weapon.heat.value).toBe(100);
    expect(isOverheated(weapon.heat)).toBe(true);
  });

  it('fire nothing from an empty arm, and the other fires as it would alone', () => {
    const both = triggerBoth(createWeapon(), held, 61, { leftArm: null, rightArm: gun });
    expect(both.leftArm).toEqual([]);
    expect(both.rightArm).toEqual(trigger(createWeapon(), held, 61));
  });

  it("each wait for their own pattern's volleys, not the other's", () => {
    const weapon = createWeapon();
    startPattern(weapon.guns.leftArm.emitter, burst);
    const fired = triggerBoth(weapon, held, 1, { leftArm: gun, rightArm: gun });
    expect(fired).toEqual({ leftArm: [], rightArm: [0] });
  });

  it('cools faster once the gun has rested, and not before', () => {
    // 520 ms is 32 steps, and cooling starts at 24: ×12 from the 32nd.
    const rested: HeatSettings = { ...heatSettings, restMs: 520, restCool: 12 };
    const heat = createHeat();
    addShotHeat(heat, 80, rested);
    for (let i = 0; i < 31; i++) stepHeat(heat, rested);
    // Steps 24 to 31 cool at 30 a second: eight of them.
    expect(heat.value).toBeCloseTo(80 - 8 * 0.5, 9);
    stepHeat(heat, rested);
    expect(heat.value).toBeCloseTo(80 - 8 * 0.5 - 6, 9);
    // Another shot starts the wait again.
    addShotHeat(heat, 4, rested);
    const before = heat.value;
    stepHeat(heat, rested);
    expect(heat.value).toBe(before);
  });

  it('cools as before when the rest is left out', () => {
    const heat = createHeat();
    addShotHeat(heat, 80, heatSettings);
    for (let i = 0; i < 100; i++) stepHeat(heat, heatSettings);
    expect(heat.value).toBeCloseTo(80 - (100 - 23) * 0.5, 9);
  });

  it('leaves a lockout draining at its own pace, however rested the gun is', () => {
    const rested: HeatSettings = { ...heatSettings, restMs: 0, restCool: 12 };
    const heat = createHeat();
    addShotHeat(heat, 100, rested);
    expect(isOverheated(heat)).toBe(true);
    for (let i = 0; i < 45; i++) stepHeat(heat, rested);
    expect(heat.value).toBeCloseTo(50, 9);
  });
});
