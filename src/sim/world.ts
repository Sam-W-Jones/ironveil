import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import { buildArena, type Arena } from './arena';
import { createBulletStore, stepBullets, type BulletStore } from './bullets';
import { buildBulletGrid, createBulletGrid, type BulletGrid } from './grid';
import { MAX_ENEMY_BULLETS, MAX_PLAYER_BULLETS } from './limits';
import { startPattern, stepEmitter } from './patterns';
import { createPlayer, isInvulnerable, stepPlayer, type Player, type PlayerInput } from './player';
import { Rng } from './rng';
import { topUpStress } from './stress';
import { PLAYER_PATTERN_ID, pullTrigger } from './weapon';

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
  readonly enemyBullets: BulletStore;
  readonly playerBullets: BulletStore;
  /** The enemy bullets sorted by place, as of the end of the last step. */
  enemyGrid: BulletGrid;
  /** How many enemy bullets stress mode keeps flying; 0 when it is off. */
  readonly stress: number;
}

export interface WorldOptions {
  readonly seed: number;
  readonly tuning: Tuning;
  readonly content: Content;
  /** See stress.ts. Off when left out. */
  readonly stress?: number;
}

export function createWorld({ seed, tuning, content, stress = 0 }: WorldOptions): World {
  const arena = buildArena(content.room);
  return {
    tick: 0,
    rng: new Rng(seed),
    tuning,
    content,
    arena,
    player: createPlayer(content.room.playerStart),
    enemyBullets: createBulletStore(MAX_ENEMY_BULLETS),
    playerBullets: createBulletStore(MAX_PLAYER_BULLETS),
    enemyGrid: createBulletGrid(arena.width, arena.height, MAX_ENEMY_BULLETS),
    stress,
  };
}

/** Rebuilds the arena from the room's data, after the debug panel changed it. */
export function rebuildArena(world: World): void {
  world.arena = buildArena(world.content.room);
  const { width, height } = world.arena;
  const grid = world.enemyGrid;
  if (grid.cols * grid.cellSize < width || grid.rows * grid.cellSize < height) {
    world.enemyGrid = createBulletGrid(width, height, MAX_ENEMY_BULLETS);
    buildBulletGrid(world.enemyGrid, world.enemyBullets);
  }
}

/** Whether enemy bullets pass through the player: during a dash, and always in stress mode. */
export function isPlayerInvulnerable(world: World): boolean {
  return world.stress > 0 || isInvulnerable(world.player, world.tuning);
}

/**
 * Advances the world by one fixed step (see time.ts), given what the player
 * asks for during it. Enemies are added here task by task during Phase 1.
 */
export function step(world: World, input: PlayerInput): void {
  stepPlayer(world.player, input, world.arena, world.tuning);
  stepBullets(world.playerBullets, world.arena);
  stepBullets(world.enemyBullets, world.arena);
  // After the bullets move, so new ones are drawn first at the gun's tip.
  fireGun(world, input.fire);
  if (world.stress > 0) {
    topUpStress(world.enemyBullets, world.stress, world.arena, world.rng, world.tuning.stress);
  }
  buildBulletGrid(world.enemyGrid, world.enemyBullets);
  world.tick += 1;
}

/**
 * Runs the player's gun for one step: fires a shot if the trigger allows,
 * and any of its pattern's volleys that are due, from the barrel's tip.
 */
function fireGun(world: World, trigger: boolean): void {
  const { player, tuning } = world;
  const { weapon } = player;
  if (pullTrigger(weapon, trigger, tuning)) {
    const pattern = world.content.patterns.get(PLAYER_PATTERN_ID);
    // parseContent refuses content without it.
    if (!pattern) throw new Error(`no "${PLAYER_PATTERN_ID}" pattern`);
    startPattern(weapon.emitter, pattern);
  }
  const muzzle = {
    x: player.x,
    y: player.y,
    facing: player.aim,
    reach: tuning.mech.barrelLength,
    target: null,
  };
  stepEmitter(weapon.emitter, muzzle, world.playerBullets, world.arena, world.rng);
}
