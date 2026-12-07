import { describe, expect, it } from 'vitest';
import { PatternDefSchema } from '../../src/data/schemas';
import {
  addShotHeat,
  createHeat,
  heatShare,
  isOverheated,
  stepHeat,
  type Heat,
} from '../../src/sim/heat';
import { startPattern } from '../../src/sim/patterns';
import { createWeapon, pullTrigger, type Weapon, type WeaponTuning } from '../../src/sim/weapon';

/**
 * The handover's starting numbers, written out here so the tests keep
 * checking them whatever tuning.ts says: 8 shots a second, capacity 100, 4
 * heat a shot, cooling at 30 a second after a 400 ms pause, and a 1.5 s
 * overheat lockout.
 */
const settings: WeaponTuning = {
  weapon: { fireRate: 8 },
  heat: { capacity: 100, perShot: 4, coolRate: 30, coolDelayMs: 400, lockoutMs: 1500 },
};
const { heat: heatSettings } = settings;

const shots = (heat: Heat, n: number) => {
  for (let i = 0; i < n; i++) addShotHeat(heat, heatSettings);
};
const steps = (heat: Heat, n: number) => {
  for (let i = 0; i < n; i++) stepHeat(heat, heatSettings);
};

/** Holds or lets go of the trigger for each step, and returns the steps that fired. */
function trigger(weapon: Weapon, held: (step: number) => boolean, count: number, s = settings) {
  const fired: number[] = [];
  for (let i = 0; i < count; i++) if (pullTrigger(weapon, held(i), s)) fired.push(i);
  return fired;
}

const gaps = (fired: number[]) => fired.slice(1).map((step, i) => step - fired[i]!);

describe('heat', () => {
  it('builds by perShot with each shot', () => {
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
    addShotHeat(heat, { ...heatSettings, perShot: 30 });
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
    startPattern(weapon.emitter, burst);
    expect(pullTrigger(weapon, true, settings)).toBe(false);
    weapon.emitter.pattern = null;
    expect(pullTrigger(weapon, true, settings)).toBe(true);
  });

  it('takes a new fire rate from the next shot', () => {
    const weapon = createWeapon();
    const faster = { ...settings, weapon: { fireRate: 20 } };
    expect(trigger(weapon, () => true, 9)).toEqual([0, 8]);
    // 20 a second is a shot every 3 steps.
    const fired = trigger(weapon, () => true, 13, faster).map((i) => i + 9);
    expect(fired).toEqual([15, 18, 21]);
  });
});
