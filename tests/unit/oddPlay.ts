import type { BulletStore } from '../../src/sim/bullets';
import type { PlayerInput } from '../../src/sim/player';
import type { World } from '../../src/sim/world';
import type { RunBot } from './runBot';

/** Shared by the tests that play whole rooms with odd parts: what the bot does, and whether the world still makes sense. */

/** What the bot does, dashing and pressing Q often, which it never does by itself. It leaves the bay's parts alone. */
export function inputOf(bot: RunBot, world: World): PlayerInput {
  const input = bot.input();
  if (world.refit) return { ...input, confirm: false };
  if (world.enemies.length === 0) return input;
  return { ...input, dash: world.tick % 41 === 0, ability: world.tick % 61 === 0 };
}

const COLUMNS = ['x', 'y', 'vx', 'vy', 'damage', 'radius', 'bounces', 'hang', 'eats'] as const;

/** Fails on the first number that is not one, or bullet that is nowhere. */
export function checkSound({
  player,
  enemies,
  playerBullets,
  enemyBullets,
  arena,
  fires,
  sinks,
}: World): void {
  const finite = (value: number) => Number.isFinite(value);
  const { side, kick, dash } = player;
  const mech = [player.x, player.y, player.aim, side.now, side.owed, kick.x, kick.y];
  if (![...mech, dash.dirX, dash.dirY].every(finite)) throw new Error('the mech is nowhere');
  for (const { def, x, y, harm } of enemies) {
    if (![x, y, harm].every(finite)) throw new Error(`the ${def.id} is nowhere`);
  }
  const lost = (store: BulletStore, i: number): boolean =>
    COLUMNS.some((column) => !finite(store[column][i]!)) ||
    Math.abs(store.x[i]! - arena.width / 2) > arena.width ||
    Math.abs(store.y[i]! - arena.height / 2) > arena.height;
  for (const store of [playerBullets, enemyBullets]) {
    for (let i = 0; i < store.count; i++)
      if (lost(store, i)) throw new Error('a bullet is nowhere');
  }
  const { haul, guard, weapon } = player;
  for (const { ball, hook } of Object.values(weapon.guns)) {
    const out = [...ball.weights, hook].flatMap(({ x, y }) => [x, y]);
    if (![...out, ball.angle].every(finite)) throw new Error('a weight or a hook is nowhere');
  }
  if (haul && ![haul.angle, haul.to.x, haul.to.y].every(finite)) throw new Error('hauled nowhere');
  if (!Number.isInteger(guard.segments) || guard.segments < 0) throw new Error('an odd guard');
  if (fires.some(({ x, y }) => !finite(x) || !finite(y))) throw new Error('a fire is nowhere');
  const { doubles, hands } = player.strange;
  const inside = ({ x, y }: { x: number; y: number }): boolean =>
    x >= -arena.width && x <= 2 * arena.width && y >= -arena.height && y <= 2 * arena.height;
  if (![...sinks, ...doubles, ...Object.values(hands)].every(inside)) {
    throw new Error('what a strange part made is nowhere');
  }
}

/** All of a world that the next step goes by, in one line. */
export function stateOf(world: World): string {
  const { tick, rng, phantomRng, player, enemies, playerBullets, enemyBullets, sinks } = world;
  const bullets = [playerBullets, enemyBullets].map(({ count, x, y, vx, vy, damage, orbit }) =>
    [x, y, vx, vy, damage, orbit].map((column) => [...column.subarray(0, count)]),
  );
  const foes = enemies.map(({ id, x, y, harm, facing, age }) => [id, x, y, harm, facing, age]);
  return JSON.stringify([tick, rng.state, phantomRng.state, player, foes, bullets, sinks]);
}

/** Whether nothing is in the air that a save would leave out. */
export const isEmpty = ({ playerBullets, shells, echoes, sinks, fires, decoys }: World): boolean =>
  playerBullets.count + shells.length + echoes.length + sinks.length === 0 &&
  fires.length + decoys.length === 0;
