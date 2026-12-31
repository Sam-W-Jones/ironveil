import type { EnemyDef } from '../../src/data/schemas';
import { putPart, type Build, type SlotName } from '../../src/sim/build';
import { createEnemy, type Enemy } from '../../src/sim/enemies';
import { isOverheated } from '../../src/sim/heat';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { STEPS_PER_SECOND } from '../../src/sim/time';
import { chargeShares } from '../../src/sim/weapon';
import { statsOf, step, type World } from '../../src/sim/world';
import { makeWorld } from './worlds';

/** Shared by the parts' tests: a quiet room, a mech with chosen parts, and targets that stand still. */

/** A quiet room and a mech with these parts in place of the starting ones. */
export function fitted(parts: Partial<Build>, seed = 1): World {
  const world = makeWorld(seed, 0);
  for (const [slot, id] of Object.entries(parts)) {
    putPart(world.player.build, slot as SlotName, id);
  }
  return world;
}

/** Puts an enemy that never moves or fires this far to the right of the mech, and `side` below it, ready to be hurt. */
export function addTarget(world: World, distance: number, health = 10, side = 0): Enemy {
  const husk = world.content.enemies.get('husk')!;
  const def: EnemyDef = {
    ...husk,
    ...{ health, moveSpeed: 0, contactDamage: 0 },
    // Its first shot is hours away.
    attacks: [{ ...husk.attacks[0]!, cooldownMs: 1e9 }],
  };
  const { player, enemies, rng } = world;
  const at = { x: player.x + distance, y: player.y + side };
  const enemy = createEnemy(enemies.length + 100, def, at, 0, rng);
  enemy.idle = 0;
  enemy.age = 10_000;
  enemies.push(enemy);
  return enemy;
}

/** Aiming straight right, with the trigger held or not, and any other keys. */
export const right = (
  world: World,
  fire: boolean,
  keys: Partial<PlayerInput> = {},
): PlayerInput => ({
  ...NO_INPUT,
  aimAt: { x: world.player.x + 200, y: world.player.y },
  fire,
  ...keys,
});

/** Takes `steps` steps aiming right with the trigger held. */
export function hold(world: World, steps: number): void {
  for (let i = 0; i < steps; i++) step(world, right(world, true));
}

/** Takes `steps` steps with no key held. */
export function rest(world: World, steps: number): void {
  for (let i = 0; i < steps; i++) step(world, NO_INPUT);
}

/** Whether to hold the trigger now: always, but a charged arm is let go when it is full. */
export function triggerHeld(world: World): boolean {
  if (isOverheated(world.player.weapon.heat)) return false;
  const charges = chargeShares(world.player.weapon, statsOf(world).guns);
  return charges.leftArm < 1 && charges.rightArm < 1;
}

/**
 * How long one arm on the starting mech takes to kill a target that stands
 * still, in seconds, heat and all. Infinity if a minute is not enough. One that
 * is thrown about by the arm is put back, as if you had gone after it, unless a
 * line has hold of it.
 */
export function timeToKill(arm: string, health: number, distance: number): number {
  const world = fitted({ leftArm: arm });
  const target = addTarget(world, distance, health);
  for (let i = 1; i <= 60 * STEPS_PER_SECOND; i++) {
    // At where it is now: some weapons knock it back.
    const aimAt = { x: target.x, y: target.y };
    step(world, { ...NO_INPUT, aimAt, fire: triggerHeld(world) });
    if (world.tally.kills > 0) return i / STEPS_PER_SECOND;
    if (world.player.weapon.guns.leftArm.hook.phase === null) Object.assign(target, aimAt);
  }
  return Infinity;
}
