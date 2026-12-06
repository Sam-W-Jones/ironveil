import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import { buildArena, type Arena } from './arena';
import { createPlayer, stepPlayer, type Player, type PlayerInput } from './player';
import { Rng } from './rng';

/**
 * The whole state of one run. Everything the game draws is read from here,
 * and only step() changes it. Tuning and content are passed in rather than
 * imported, so tests can use their own values and the debug panel can change
 * the live ones without affecting any other world.
 */
export interface World {
  /** Steps taken since the world was made. */
  tick: number;
  readonly rng: Rng;
  readonly tuning: Tuning;
  readonly content: Content;
  arena: Arena;
  readonly player: Player;
}

export interface WorldOptions {
  readonly seed: number;
  readonly tuning: Tuning;
  readonly content: Content;
}

export function createWorld({ seed, tuning, content }: WorldOptions): World {
  return {
    tick: 0,
    rng: new Rng(seed),
    tuning,
    content,
    arena: buildArena(content.room),
    player: createPlayer(content.room.playerStart),
  };
}

/** Rebuilds the arena from the room's data, after the debug panel changed it. */
export function rebuildArena(world: World): void {
  world.arena = buildArena(world.content.room);
}

/**
 * Advances the world by one fixed step (see time.ts), given what the player
 * asks for during it. Bullets and enemies are added here task by task during
 * Phase 1.
 */
export function step(world: World, input: PlayerInput): void {
  stepPlayer(world.player, input, world.arena, world.tuning.player);
  world.tick += 1;
}
