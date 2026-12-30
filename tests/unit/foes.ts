import type { AttackDef, Point, Rect } from '../../src/data/schemas';
import type { Build } from '../../src/sim/build';
import { createEnemy, healthOf, type Enemy, type EnemyWarning } from '../../src/sim/enemies';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { rebuildArena } from '../../src/sim/room';
import { step, type World } from '../../src/sim/world';
import { makeWorld } from './worlds';

/** Shared by the tests of enemies: a plain room, and enemies put in it by hand. */

interface RoomOptions {
  readonly seed?: number;
  readonly cover?: Rect[];
  /** Where you stand. The middle when left out. */
  readonly you?: Point;
}

/**
 * A room of 1200 × 900 with 24 px walls and the given cover, no enemies, and
 * you in it, whom nothing can hurt. Enemies put in it act at once.
 */
export function openRoom({ seed = 1, cover = [], you }: RoomOptions = {}): World {
  const world = makeWorld(seed, 0);
  Object.assign(world.room, { width: 1200, height: 900, wallThickness: 24, cover });
  rebuildArena(world);
  world.tuning.enemies.warmupMs = 0;
  world.tuning.enemies.bossWarmupMs = 0;
  world.invulnerable = true;
  Object.assign(world.player, you ?? { x: 600, y: 450 });
  Object.assign(world.player, { prevX: world.player.x, prevY: world.player.y });
  return world;
}

/** The same room with you at its left, in the starting build but for these parts. */
export function roomWith(parts: Partial<Build>, cover: Rect[] = []): World {
  const world = openRoom({ cover, you: { x: 200, y: 450 } });
  Object.assign(world.player.build, parts);
  return world;
}

/** Puts an enemy in the room, facing you, its first attack due at once unless `idle` is given. */
export function put(
  world: World,
  id: string,
  at: Point,
  { trait, idle = 1e6 }: { trait?: string; idle?: number } = {},
): Enemy {
  const { player, content, enemies, spawner, rng } = world;
  const facing = Math.atan2(player.y - at.y, player.x - at.x);
  const def = content.enemies.get(id)!;
  const chosen = trait === undefined ? null : content.elites.get(trait)!;
  const enemy = createEnemy(spawner.nextId, def, at, facing, rng, {
    traits: chosen ? [chosen] : [],
  });
  spawner.nextId += 1;
  enemy.idle = idle;
  enemies.push(enemy);
  return enemy;
}

/** Steps the world, calling `each` with the number of steps so far. */
export function play(
  world: World,
  steps: number,
  each: (n: number) => void = () => {},
  input: PlayerInput = NO_INPUT,
): void {
  for (let n = 1; n <= steps; n++) {
    step(world, input);
    each(n);
  }
}

/** Kills an enemy as your shots would, in the coming step. */
export const kill = (enemy: Enemy): void => {
  enemy.harm = healthOf(enemy);
};

export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** The difference between two angles, from -π to π. */
export const between = (a: number, b: number): number =>
  Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** What an attack's warning showed, and when it came. */
export interface Seen {
  /** The step the warning first showed in. */
  readonly from: number;
  /** The step it was gone, and the attack came. */
  readonly to: number;
  readonly last: EnemyWarning;
}

/** Plays on, and returns each warning an enemy showed from its start to its end. */
export function warningsOf(world: World, enemy: Enemy, steps: number, each?: () => void): Seen[] {
  const seen: Seen[] = [];
  let from = 0;
  let last: EnemyWarning | null = null;
  play(world, steps, (n) => {
    each?.();
    if (enemy.warning) {
      if (!last) from = n;
      last = { ...enemy.warning };
    } else if (last) {
      seen.push({ from, to: n, last });
      last = null;
    }
  });
  return seen;
}

/** Enemy bullets fired in the last step: only those have not moved yet. */
export function fresh({ enemyBullets: b }: World): number[] {
  return Array.from({ length: b.count }, (_, i) => i).filter(
    (i) => b.x[i] === b.prevX[i] && b.y[i] === b.prevY[i],
  );
}

/** Makes a foe with these attacks alone, which stands where it is. */
export function shooter(world: World, attacks: Partial<AttackDef>[], x = 200, y = 450): Enemy {
  const enemy = put(world, 'husk', { x, y });
  const base = { cooldownMs: 1000, windupMs: 0, lockMs: 0, minRange: 0, needsSight: false };
  const fire = { kind: 'fire', patternId: 'husk-ring', origin: 'self', spreadDeg: 0 };
  Object.assign(enemy.def, {
    move: { kind: 'stand' },
    attacks: attacks.map((attack) => ({
      ...base,
      ...fire,
      still: false,
      warning: 'glow',
      ...attack,
    })),
  });
  enemy.last = attacks.length - 1;
  return enemy;
}
