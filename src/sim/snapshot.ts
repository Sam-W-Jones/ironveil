import type { Player } from './player';
import { rebuildArena } from './room';
import { Rng } from './rng';
import type { Run } from './runState';
import type { Floor } from './salvage';
import type { Tally } from './tally';
import { createWorld, type World, type WorldOptions } from './world';

/**
 * A run in progress as plain data, so it can be saved and picked up again
 * (plan, Phase 5). It is only ever taken while nothing is in flight: on
 * entering a room, or once a fight is won. So it needs no bullets and no
 * enemies, and a run left mid-fight starts that fight again.
 */
export interface RunSnapshot {
  readonly tick: number;
  /** The random generator's state. */
  readonly rng: number;
  readonly run: Omit<Run, 'loot'>;
  /** The state of the generator its loot is drawn from. */
  readonly loot: number;
  readonly player: Player;
  readonly floor: Floor;
  /** The id the next enemy gets. */
  readonly nextEnemy: number;
  readonly tally: Tally;
}

/** Whether nothing is moving but the mech, so that the run could be taken up again from here. */
export function isCalm({ run, refit, enemies, enemyBullets, playerBullets }: World): boolean {
  return (
    run !== null &&
    run.ended === null &&
    run.transition === null &&
    run.phase !== 'fighting' &&
    refit === null &&
    enemies.length === 0 &&
    enemyBullets.count === 0 &&
    playerBullets.count === 0
  );
}

/** The run as it stands, or null when it is not calm. It is a copy: what happens next does not change it. */
export function takeSnapshot(world: World): RunSnapshot | null {
  const { tick, rng, run, player, floor, spawner, tally } = world;
  if (!run || !isCalm(world)) return null;
  const { nextId: nextEnemy } = spawner;
  const { loot, ...rest } = run;
  const generators = { rng: rng.state, loot: loot.state };
  return structuredClone({ tick, ...generators, run: rest, player, floor, nextEnemy, tally });
}

/**
 * Makes a world that carries on from `snapshot`. The snapshot must be of this
 * version of the game, with this content: see src/save. It is copied, so it
 * can be used again.
 */
export function resumeRun(
  options: Omit<WorldOptions, 'seed' | 'mode' | 'stress'>,
  snapshot: RunSnapshot,
): World {
  const { tick, rng, loot, run, player, floor, nextEnemy, tally } = structuredClone(snapshot);
  const world = createWorld({ ...options, seed: run.seed, mode: 'run' });
  const room = options.content.rooms.get(run.map.rooms[run.roomId]?.templateId ?? '');
  if (!room) throw new Error('the saved run is in a room that is not in the game');
  world.tick = tick;
  world.rng.state = rng;
  world.run = { ...run, loot: rngAt(loot) };
  world.player = player;
  world.room = room;
  world.spawner.nextId = nextEnemy;
  world.floor.items.splice(0, Infinity, ...floor.items);
  world.floor.nextId = floor.nextId;
  Object.assign(world.tally, tally);
  rebuildArena(world);
  return world;
}

/** A generator that carries on from a state: not a seed, as a state can be negative. */
function rngAt(state: number): Rng {
  const rng = new Rng(0);
  rng.state = state;
  return rng;
}
