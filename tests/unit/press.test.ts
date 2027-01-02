import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import { ArmPartSchema } from '../../src/data/armSchemas';
import type { PartDef } from '../../src/data/schemas';
import { upgradedIds } from '../../src/data/upgrades';
import { putPart, type Build, type SlotName } from '../../src/sim/build';
import { isSide } from '../../src/sim/couplings';
import { NO_INPUT } from '../../src/sim/player';
import { statsOf, step, type World } from '../../src/sim/world';
import { addTarget, fitted } from './shootingRange';

/**
 * The press is the shot (1 Jan 2027): whatever arm you have, with any upgrade and
 * in any coupling, a press alone makes it do its thing, and nothing you own waits
 * for the trigger to come up, or is worth more for it.
 */

const content = loadBuiltInContent();
type Arm = Extract<PartDef, { slot: 'arm' }>;
const isArm = (part: PartDef): part is Arm => part.slot === 'arm';
const made = upgradedIds({ defs: content.upgrades, parts: content.parts }).map((id) =>
  content.parts.get(id)!,
);
/** Every part there is, and every one an upgrade makes of it. */
const all = [...content.parts.values(), ...made].filter(({ id }) => !id.includes('+'));
const arms = all.filter(isArm);
/** What you ask for with the trigger: a drone finds its own targets, and a shield is held up. */
const fired = arms.filter(({ auto, shield }) => !auto && !shield);

/** A quiet room, these parts, and a large enemy that stands where each arm can reach it. */
function room(parts: Partial<Build>, far: number): World {
  const world = fitted({ leftArm: null, rightArm: null, head: null, back: null, ...parts });
  world.arena = { ...world.arena, cover: [] };
  const enemy = addTarget(world, far, 1e9);
  Object.assign(enemy, { def: { ...enemy.def, radius: 30 } });
  return world;
}

/** Whether it strikes from the mech itself: a hand of its own goes to where you point. */
const near = (arm: Arm): boolean => arm.family === 'melee' && !arm.hand;
const at = (world: World) => ({ x: world.player.x + 150, y: world.player.y });
const press = (world: World, fire: boolean): void =>
  step(world, { ...NO_INPUT, aimAt: at(world), fire });
const harmOf = (world: World): number => world.enemies.reduce((sum, { harm }) => sum + harm, 0);

/** The steps from a press of one step to the first thing that comes of it, or null. */
function deedAfterPress(world: World, slot: SlotName, most = 12): number | null {
  const gun = world.player.weapon.guns[slot as 'leftArm'];
  const shots = world.tally.armShots[slot as 'leftArm'];
  for (let k = 1; k <= most; k++) {
    press(world, k === 1);
    if (world.tally.armShots[slot as 'leftArm'] > shots || gun.up) return k;
  }
  return null;
}

describe('a press alone, let go in the next step', () => {
  it.each(fired.map((arm) => [arm.id, arm] as const))('%s does its thing and hurts', (id, arm) => {
    const world = room({ leftArm: id }, near(arm) ? 62 : 150);
    expect(deedAfterPress(world, 'leftArm')).toBe(1);
    // A maul falls within 120 ms, and a weight starts a hand's breadth to the side.
    let first = harmOf(world) > 0 ? 1 : null;
    for (let k = 2; k <= 240; k++) {
      press(world, false);
      if (first === null && harmOf(world) > 0) first = k;
    }
    expect(harmOf(world)).toBeGreaterThan(0);
    if (near(arm) && !arm.hook) expect(first).toBeLessThanOrEqual(arm.maul ? 7 : 4);
    // What is fired is on its way, and what is there at once has struck.
    const ray = content.patterns.get(arm.patternId ?? '')?.ray;
    if (ray) expect(first).toBe(1);
  });

  it.each(arms.filter(({ shield }) => shield).map(({ id }) => id))('%s goes up', (id) => {
    const world = room({ leftArm: id }, 200);
    press(world, true);
    expect(world.player.weapon.guns.leftArm.up).toBe(true);
  });

  const pairs = [...content.couplings.values()].flatMap((def) => {
    const sides = def.parts.map((side) =>
      all.filter((part) => isSide(side, part, content.patterns)),
    );
    // Each of its first side's makes with the plain one of the other, and the other way about.
    const [ones, others] = sides;
    return [
      ...ones.map((one) => [one, others.find((other) => other !== one) ?? others[0]!] as const),
      ...others.map((other) => [ones.find((one) => one !== other) ?? ones[0]!, other] as const),
    ].map(([one, other]) => [`${def.id}: ${one.id} and ${other.id}`, def.id, one, other] as const);
  });
  it.each(pairs)('%s', (_, id, one, other) => {
    const slots: Partial<Record<SlotName, string>> = {};
    for (const part of [one, other]) {
      const slot = part.slot === 'arm' ? (slots.leftArm ? 'rightArm' : 'leftArm') : part.slot;
      slots[slot === 'back' && slots.back ? 'head' : slot] = part.id;
    }
    // Two backs want a core that takes them both.
    if (one.slot === 'back' && other.slot === 'back') slots.core = 'unison-frame';
    const wields = [one, other].filter(isArm);
    const world = room(slots, wields.some(near) ? 62 : 150);
    expect(statsOf(world).couplings.map(({ def }) => def.id)).toContain(id);
    const before = { ...world.tally.armShots };
    press(world, true);
    const { guns } = world.player.weapon;
    for (const slot of ['leftArm', 'rightArm'] as const) {
      const part = content.parts.get(world.player.build[slot] ?? '');
      if (!part || !isArm(part) || part.auto) continue;
      // A shield that a strike throws in the same step is off its arm again already.
      const thrown = world.player.gear.disc === slot;
      const did = thrown || guns[slot].up || world.tally.armShots[slot] > before[slot];
      expect(did, `${part.id} in ${slot}`).toBe(true);
    }
    for (let k = 0; k < 240; k++) press(world, false);
    if (wields.some((arm) => !arm.shield)) expect(harmOf(world)).toBeGreaterThan(0);
  });

  const worn = all.filter(({ slot }) => slot === 'head' || slot === 'back' || slot === 'core');
  it.each(worn.map(({ id, slot }) => [id, slot as SlotName] as const))(
    'fires a gun, a beam, missiles and a blade as well with %s',
    (id, slot) => {
      for (const arm of ['autocannon', 'charge-lance', 'missile-pod', 'arc-blade']) {
        const world = room({ leftArm: arm }, 60);
        putPart(world.player.build, slot, id);
        // A head may have a blade strike by itself as well.
        press(world, true);
        expect(world.tally.armShots.leftArm, arm).toBeGreaterThan(0);
      }
    },
  );
});

describe('letting go', () => {
  it('is no field an arm could have: nothing charges by being held', () => {
    const fields = Object.keys(ArmPartSchema.shape);
    expect(fields).toContain('ready');
    expect(fields).not.toContain('charge');
    const files = JSON.stringify([...content.parts.values()].filter(isArm));
    expect(files).not.toMatch(/"(charge|minMs)"/);
  });

  it.each(fired.map((arm) => [arm.id, arm] as const))('fires nothing of %s', (id, arm) => {
    const world = room({ leftArm: id }, near(arm) ? 62 : 150);
    for (let k = 0; k < 130; k++) {
      world.player.weapon.heat.value = 0;
      press(world, true);
    }
    press(world, false);
    const { volleys = 1 } = content.patterns.get(arm.patternId ?? '') ?? {};
    const shots = world.tally.armShots.leftArm;
    for (let k = 0; k < 90; k++) press(world, false);
    // The rest of a burst already begun goes on.
    expect(world.tally.armShots.leftArm - shots).toBeLessThan(volleys);
  });
});

describe('working the trigger', () => {
  /** What an arm does in fifteen seconds, heat aside, with the trigger held for `held` of every `beat` steps. */
  function dealt(arm: Arm, held: number, beat: number): number {
    const world = room({ leftArm: arm.id }, near(arm) ? 62 : 150);
    const [enemy] = world.enemies;
    const spot = { x: enemy!.x, y: enemy!.y };
    for (let k = 0; k < 900; k++) {
      world.player.weapon.heat.value = 0;
      press(world, k % beat < held);
      // Neither is moved, so that only the trigger tells.
      Object.assign(enemy!, spot);
    }
    // What is on its way still counts.
    for (let k = 0; k < 90; k++) press(world, false);
    return harmOf(world);
  }

  const slow = arms.filter(({ ready, ball, paint, orbit }) => ready ?? ball ?? paint ?? orbit);
  it.each(slow.map((arm) => [arm.id, arm] as const))(
    'taps do no more with %s than holding',
    (_, arm) => {
      const held = dealt(arm, 1, 1);
      for (const [on, beat] of [
        ...[
          [1, 2],
          [1, 5],
          [2, 9],
          [1, 16],
          [12, 24],
          [1, 33],
          [30, 40],
          [50, 62],
        ],
      ]) {
        expect(dealt(arm, on!, beat!), `${on} of every ${beat}`).toBeLessThanOrEqual(held * 1.1);
      }
    },
  );
});
