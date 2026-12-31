import type { Build } from './build';
import { isBroken } from './crates';
import type { Player } from './player';
import { rebuildArena } from './room';
import { Rng } from './rng';
import type { Run } from './runState';
import type { Floor } from './salvage';
import type { Tally } from './tally';
import { roomOf } from './turn';
import { createWorld, type World, type WorldOptions } from './world';

/**
 * A run in progress as plain data, so it can be saved and picked up again
 * (plan, Phase 5). It is only ever taken while the world is calm: on
 * entering a room, or once a fight is won. So it needs no bullets, shells or
 * enemies, and a run left mid-fight starts that fight again. Shots of your
 * own in the air at the time are gone, and so is what your dashes have left
 * behind them.
 */
export interface RunSnapshot {
  readonly tick: number;
  /** The random generator's state. */
  readonly rng: number;
  /** The state of the one phantoms are drawn from. */
  readonly phantomRng: number;
  readonly run: Omit<Run, 'loot'>;
  /** The state of the generator its loot is drawn from. */
  readonly loot: number;
  readonly player: Player;
  /** The build it began with, to begin the same run again. */
  readonly startBuild: Build;
  readonly floor: Floor;
  /** The id the next enemy gets. */
  readonly nextEnemy: number;
  readonly tally: Tally;
}

/**
 * Whether the run is between fights, with nothing alive, no screen open and
 * nothing in the air that could hurt you: the time to look something up.
 * Your own shots do not count, or it would never be safe for one who keeps
 * firing.
 */
export function isSafe({ run, refit, enemies, enemyBullets, shells }: World): boolean {
  return (
    run !== null &&
    run.ended === null &&
    run.transition === null &&
    run.fall === null &&
    run.phase !== 'fighting' &&
    refit === null &&
    enemies.length === 0 &&
    enemyBullets.count === 0 &&
    shells.every(({ side }) => side === 'player')
  );
}

/**
 * Whether the run can be saved now: it is safe, and nothing of yours is in
 * the air that would still change it. With nothing to hit, your shots make no
 * difference, but where a crate stands they may yet break it, and a save
 * keeps no shots.
 */
export function isCalm(world: World): boolean {
  const { crates, playerBullets, shells, echoes, sinks, field } = world;
  if (!isSafe(world)) return false;
  // What a part has put in the room is not saved, so it has to be over. Its flares change nothing.
  if (field.wards.length + field.beams.length > 0) return false;
  return (
    crates.every(isBroken) ||
    [playerBullets.count, shells.length, echoes.length, sinks.length].every((n) => n === 0)
  );
}

/** The run as it stands, or null when it is not calm. It is a copy: what happens next does not change it. */
export function takeSnapshot(world: World): RunSnapshot | null {
  const { tick, rng, phantomRng, run, player, startBuild, floor, spawner, tally } = world;
  if (!run || !isCalm(world)) return null;
  const { nextId: nextEnemy } = spawner;
  const { loot, ...rest } = run;
  const generators = { rng: rng.state, phantomRng: phantomRng.state, loot: loot.state };
  const mech = { player, startBuild };
  return structuredClone({ tick, ...generators, run: rest, ...mech, floor, nextEnemy, tally });
}

/**
 * Makes a world that carries on from `snapshot`. The snapshot must be of this
 * version of the game, with this content: see src/save. It is copied, so it
 * can be used again.
 */
export function resumeRun(
  options: Omit<WorldOptions, 'seed' | 'mode' | 'stress' | 'build' | 'buildId' | 'level'>,
  snapshot: RunSnapshot,
): World {
  const saved = structuredClone(snapshot);
  const { tick, rng, phantomRng, loot, run, player, startBuild, floor, nextEnemy, tally } = saved;
  const { seed, level, buildId } = run;
  const started = { seed, level, buildId, mode: 'run', build: startBuild } as const;
  const world = createWorld({ ...options, ...started });
  const mapRoom = run.map.rooms[run.roomId];
  if (!mapRoom) throw new Error('the saved run is in a room that is not in the game');
  world.tick = tick;
  world.rng.state = rng;
  world.phantomRng.state = phantomRng;
  world.run = { ...run, loot: rngAt(loot) };
  world.player = player;
  world.room = roomOf(options.content, mapRoom);
  world.spawner.nextId = nextEnemy;
  world.floor.items.splice(0, Infinity, ...floor.items);
  world.floor.nextId = floor.nextId;
  world.floor.heaps.splice(0, Infinity, ...floor.heaps);
  world.floor.assayed = floor.assayed;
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
