import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import { buildArena, type Arena } from './arena';
import { isDown, isResetDue, stepArmour, takeHit } from './armour';
import { createBulletStore, removeBullet, stepBullets, type BulletStore } from './bullets';
import { buildBulletGrid, createBulletGrid, type BulletGrid } from './grid';
import { findHit } from './hits';
import { MAX_ENEMY_BULLETS, MAX_PLAYER_BULLETS } from './limits';
import { startPattern, stepEmitter } from './patterns';
import { createPlayer, isInvulnerable, stepPlayer, type Player, type PlayerInput } from './player';
import { Rng } from './rng';
import { topUpStress } from './stress';
import { PLAYER_PATTERN_ID, pullTrigger } from './weapon';

/**
 * The whole state of one run. Everything the game draws is read from here,
 * and only step() changes it, apart from the debug panel's toggle. Tuning and
 * content are passed in rather than imported, so tests can use their own
 * values and the debug panel can change the live ones without affecting any
 * other world.
 */
export interface World {
  /** Steps taken since the world was made. A room reset does not restart it. */
  tick: number;
  readonly rng: Rng;
  readonly tuning: Tuning;
  readonly content: Content;
  arena: Arena;
  /** Replaced with a fresh mech when the room resets. */
  player: Player;
  readonly enemyBullets: BulletStore;
  readonly playerBullets: BulletStore;
  /** The enemy bullets sorted by place, as of the end of the last step. */
  enemyGrid: BulletGrid;
  /** How many enemy bullets stress mode keeps flying; 0 when it is off. */
  readonly stress: number;
  /** The debug panel's toggle: while on, enemy bullets pass through the player. */
  invulnerable: boolean;
  /** Scratch space for searching the grid, as long as the enemy store. */
  readonly found: Int32Array;
}

export interface WorldOptions {
  readonly seed: number;
  readonly tuning: Tuning;
  readonly content: Content;
  /** See stress.ts. Off when left out. */
  readonly stress?: number;
  /** The debug toggle's starting state: on in stress mode, off otherwise. */
  readonly invulnerable?: boolean;
}

export function createWorld({
  seed,
  tuning,
  content,
  stress = 0,
  invulnerable = stress > 0,
}: WorldOptions): World {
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
    invulnerable,
    found: new Int32Array(MAX_ENEMY_BULLETS),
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

/**
 * Starts the room again: the room rebuilt from its data, a fresh mech at its
 * start and no bullets. The tuning, the content, the debug toggle, the step
 * count and the random generator carry on, so a whole session still replays
 * from its seed and inputs.
 */
export function resetRoom(world: World): void {
  rebuildArena(world);
  world.player = createPlayer(world.content.room.playerStart);
  world.enemyBullets.count = 0;
  world.playerBullets.count = 0;
  buildBulletGrid(world.enemyGrid, world.enemyBullets);
}

/** Whether enemy bullets pass through the player: by the debug toggle, or the mech's own state. */
export function isPlayerInvulnerable(world: World): boolean {
  return world.invulnerable || isInvulnerable(world.player, world.tuning);
}

/**
 * Advances the world by one fixed step (see time.ts), given what the player
 * asks for during it. Enemies are added here task by task during Phase 1.
 */
export function step(world: World, input: PlayerInput): void {
  stepArmour(world.player.armour);
  if (isResetDue(world.player.armour, world.tuning.armour)) resetRoom(world);
  const { player } = world;
  // A mech that is down stays where it is and holds its fire.
  const down = isDown(player.armour);
  if (down) {
    player.prevX = player.x;
    player.prevY = player.y;
  } else {
    stepPlayer(player, input, world.arena, world.tuning);
  }
  stepBullets(world.playerBullets, world.arena);
  stepBullets(world.enemyBullets, world.arena);
  // After the bullets move, so new ones are drawn first at the gun's tip.
  fireGun(world, input.fire && !down);
  if (world.stress > 0) {
    topUpStress(world.enemyBullets, world.stress, world.arena, world.rng, world.tuning.stress);
  }
  buildBulletGrid(world.enemyGrid, world.enemyBullets);
  takeEnemyFire(world);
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

/**
 * Lets one enemy bullet hit the hitbox, at the cockpit, if the player can be
 * hit: anywhere along its path this step. It takes the bullet's damage off
 * the armour and is used up. Others passing at the same moment go through,
 * since the hit makes the mech unhittable for a while.
 */
function takeEnemyFire(world: World): void {
  if (isPlayerInvulnerable(world)) return;
  const { player, enemyBullets, tuning } = world;
  const radius = tuning.player.hitboxRadius;
  const hit = findHit(world.enemyGrid, enemyBullets, player, radius, world.found);
  if (hit < 0) return;
  takeHit(player.armour, enemyBullets.damage[hit], tuning.armour);
  removeBullet(enemyBullets, hit);
  // The removal moved a bullet, so the grid no longer matches the store.
  buildBulletGrid(world.enemyGrid, enemyBullets);
}
