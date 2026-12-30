import { loadBuiltInContent } from '../../src/data/content';
import type { Build } from '../../src/sim/build';
import { createEnemy, type Enemy } from '../../src/sim/enemies';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { step, type World } from '../../src/sim/world';
import { fitted } from './shootingRange';

/** Shared by the tests of the melee arms: a room without cover, one arm, and enemies of any kind. */

/** What one blow of a melee arm does at its hardest, by parts.json, so that a change of numbers there needs none here. */
export function blowOf(id: string): number {
  const part = loadBuiltInContent().parts.get(id);
  if (part?.slot !== 'arm') throw new Error(`${id} is no arm`);
  const { sweep, ball, saw, pile, charge, hook, maul } = part;
  if (saw) return saw.damage * saw.times;
  if (pile) return charge!.fullDamage;
  return (sweep ?? hook ?? maul)?.damage ?? ball?.fullDamage ?? 0;
}

/** A quiet room without cover, the mech in its middle, and nothing on it but what is asked for. */
export function ring(parts: Partial<Build>): World {
  const world = fitted({ leftArm: null, rightArm: null, head: null, back: null, ...parts });
  world.arena = { ...world.arena, cover: [], crates: [] };
  world.crates = [];
  const { width, height } = world.arena;
  Object.assign(world.player, { x: width / 2, y: height / 2, prevX: width / 2, prevY: height / 2 });
  return world;
}

/** An enemy of the shipped kinds, warmed up, so far to the right of the mech and `side` below it. */
export function add(
  world: World,
  kind: string,
  distance: number,
  side = 0,
  change: Record<string, unknown> = {},
): Enemy {
  const def = { ...world.content.enemies.get(kind)!, ...change };
  const { player, enemies, rng } = world;
  const at = { x: player.x + distance, y: player.y + side };
  const enemy = createEnemy(enemies.length + 500, def, at, Math.PI, rng);
  enemy.age = 10_000;
  enemy.idle = 0;
  enemies.push(enemy);
  return enemy;
}

/** One step, aiming at a point given from the mech, straight right if left out. */
export function act(
  world: World,
  keys: Partial<PlayerInput> = {},
  to: { x: number; y: number } = { x: 200, y: 0 },
): void {
  const { x, y } = world.player;
  step(world, { ...NO_INPUT, aimAt: { x: x + to.x, y: y + to.y }, ...keys });
}

/** So many of them. */
export function acts(
  world: World,
  steps: number,
  keys: Partial<PlayerInput> = {},
  to?: { x: number; y: number },
): void {
  for (let i = 0; i < steps; i++) act(world, keys, to);
}

/** Lets time pass until something is so. Fails after ten seconds. */
export function until(
  world: World,
  so: () => boolean,
  keys: Partial<PlayerInput> = {},
  to?: { x: number; y: number },
): number {
  for (let i = 0; i < 600; i++) {
    if (so()) return i;
    act(world, keys, to);
  }
  throw new Error('it never came to that');
}

export const far = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
  Math.hypot(a.x - b.x, a.y - b.y);
