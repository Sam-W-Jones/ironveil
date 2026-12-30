import { putPart } from '../../src/sim/build';
import { stepsIn, STEPS_PER_SECOND } from '../../src/sim/time';
import { statsOf, step, type World } from '../../src/sim/world';
import { addTarget, fitted, right } from './shootingRange';

/**
 * Measures what an arm deals in the real world (Phase 10): bullets and enemies
 * included, so a pair of bullets, a pierce or a turn counts for what it does.
 * mods-worth.test.ts prints the table with MOD_TABLE=1.
 */

export type Hand = 'held' | 'paced';
export type Scene = 'one' | 'three' | 'off';

/** How long each measure runs. */
const SECONDS = 20;
/** A paced hand stops before the limit, and starts again at this share of the heat limit. */
const RESTART = 0.5;
/** How far the first enemy stands, and the gap between those in a row, in pixels. */
const NEAR = 200;
const GAP = 70;
/** How far off the line of fire the enemy of the `off` scene stands, in degrees. */
const OFF_DEG = 9;

export interface Dealt {
  /** Damage a second. */
  readonly rate: number;
  /** The share of the time the arms were locked by heat. */
  readonly locked: number;
}

/** Puts the enemies of a scene in front of the mech. */
function place(world: World, scene: Scene): void {
  const big = 1e9;
  if (scene === 'three') {
    for (let i = 0; i < 3; i++) addTarget(world, NEAR + i * GAP, big);
  } else if (scene === 'off') {
    const side = Math.tan((OFF_DEG * Math.PI) / 180) * NEAR;
    addTarget(world, NEAR, big, side);
  } else {
    addTarget(world, NEAR, big);
  }
}

/** What an arm in the left hand deals a second, in a quiet room, with the trigger worked by `hand`. */
export function dealt(arm: string, scene: Scene, hand: Hand, seed = 1): Dealt {
  const world = fitted({}, seed);
  putPart(world.player.build, 'leftArm', arm);
  world.enemies.length = 0;
  place(world, scene);
  const stats = statsOf(world);
  const gun = stats.guns.leftArm!;
  const { heat } = world.player.weapon;
  const shot = gun.heatPerShot * (gun.charge ? 1 : 1);
  let resting = false;
  let locked = 0;
  const steps = SECONDS * STEPS_PER_SECOND;
  // An aim off the line, for the scene that wants it: the mech aims at the first enemy.
  for (let i = 0; i < steps; i++) {
    let fire = true;
    if (hand === 'paced') {
      if (heat.value + shot >= stats.heat.capacity) resting = true;
      else if (heat.value <= stats.heat.capacity * RESTART) resting = false;
      fire = !resting;
    }
    // A charged arm held for good would never fire: let go the step it is full.
    const charge = world.player.weapon.guns.leftArm.charge;
    if (gun.charge && charge >= stepsIn(gun.charge.fullMs)) fire = false;
    // The mech aims at the first enemy, but in the `off` scene straight ahead.
    const target =
      scene === 'off' ? { x: world.player.x + NEAR, y: world.player.y } : world.enemies[0]!;
    step(world, { ...right(world, fire), aimAt: { x: target.x, y: target.y } });
    if (heat.lockAge !== null) locked += 1;
  }
  const harm = world.enemies.reduce((sum, enemy) => sum + enemy.harm, 0);
  return { rate: harm / SECONDS, locked: locked / steps };
}
