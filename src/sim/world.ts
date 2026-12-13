import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import { buildArena, type Arena } from './arena';
import { fireArms } from './arms';
import { isDown, isResetDue, stepArmour, takeHit } from './armour';
import { DEFAULT_BUILD_ID, mechStats, type Build, type MechStats } from './build';
import { createBulletStore, removeBullet, stepBullets, type BulletStore } from './bullets';
import { isActive, stepEnemies, takePlayerFire, type Enemy, type EnemyContext } from './enemies';
import { buildBulletGrid, createBulletGrid, type BulletGrid } from './grid';
import { findHit, moversMeet } from './hits';
import { MAX_ENEMY_BULLETS, MAX_PLAYER_BULLETS } from './limits';
import { createPlayer, isInvulnerable, stepPlayer, type Player, type PlayerInput } from './player';
import { Rng } from './rng';
import { clearSpawner, createSpawner, stepSpawner, type Spawner } from './spawning';
import { topUpStress } from './stress';
import { clearBullets, stepPulse } from './pulse';
import { openRefit, stepRefit, type Refit } from './refit';
import { clearFloor, createFloor, dropPart, randomPartId, rollDrop, type Floor } from './salvage';
import { createTally, type Tally } from './tally';
import { dropCharges } from './weapon';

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
  /** The build the mech starts with, and gets back whenever the room resets. */
  readonly startBuild: Build;
  readonly enemyBullets: BulletStore;
  readonly playerBullets: BulletStore;
  /** Alive or warming up, oldest first. */
  readonly enemies: Enemy[];
  readonly spawner: Spawner;
  /** The enemy bullets sorted by place, as of the end of the last step. */
  enemyGrid: BulletGrid;
  /** How many enemy bullets stress mode keeps flying; 0 when it is off. Enemies only come from the panel's button then. */
  readonly stress: number;
  /** The debug panel's toggle: while on, enemy bullets and bodies pass through the player. */
  invulnerable: boolean;
  /** Scratch space for searching the grid, as long as the enemy store. */
  readonly found: Int32Array;
  /** Counts of shots, hits and kills so far, for the sound. */
  readonly tally: Tally;
  /** Parts on the floor: see salvage.ts. */
  readonly floor: Floor;
  /** The refit screen, while it is open: the game waits. See refit.ts. */
  refit: Refit | null;
  /** Scratch space for the enemies killed in a step. */
  readonly dead: Enemy[];
}

export interface WorldOptions {
  readonly seed: number;
  readonly tuning: Tuning;
  readonly content: Content;
  /** See stress.ts. Off when left out. */
  readonly stress?: number;
  /** The debug toggle's starting state: on in stress mode, off otherwise. */
  readonly invulnerable?: boolean;
  /** The build to start with. The content's default build when left out. */
  readonly build?: Build;
}

export function createWorld({
  seed,
  tuning,
  content,
  stress = 0,
  invulnerable = stress > 0,
  build,
}: WorldOptions): World {
  const arena = buildArena(content.room);
  const startBuild = { ...(build ?? defaultBuild(content)) };
  return {
    tick: 0,
    rng: new Rng(seed),
    tuning,
    content,
    arena,
    player: createPlayer(content.room.playerStart, startBuild),
    startBuild,
    enemyBullets: createBulletStore(MAX_ENEMY_BULLETS),
    playerBullets: createBulletStore(MAX_PLAYER_BULLETS),
    enemies: [],
    spawner: createSpawner(),
    enemyGrid: createBulletGrid(arena.width, arena.height, MAX_ENEMY_BULLETS),
    stress,
    invulnerable,
    found: new Int32Array(MAX_ENEMY_BULLETS),
    tally: createTally(),
    floor: createFloor(),
    refit: null,
    dead: [],
  };
}

/** The content's default build. parseContent makes sure it exists. */
function defaultBuild(content: Content): Build {
  const def = content.builds.get(DEFAULT_BUILD_ID);
  if (!def) throw new Error(`no "${DEFAULT_BUILD_ID}" build`);
  return def.slots;
}

/** The mech's numbers now, from its parts, which of them are offline, and the tuning. */
export function statsOf(world: World): MechStats {
  const { build, armour } = world.player;
  return mechStats(build, world.content, world.tuning, armour.offline);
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
 * start with the starting build, no bullets, no salvage and no enemies,
 * which arrive again respawnMs later. The tuning, the content, the debug
 * toggle, the step count and the random generator carry on, so a whole
 * session still replays from its seed and inputs.
 */
export function resetRoom(world: World): void {
  rebuildArena(world);
  world.player = createPlayer(world.content.room.playerStart, world.startBuild);
  world.enemyBullets.count = 0;
  world.playerBullets.count = 0;
  world.enemies.length = 0;
  clearFloor(world.floor);
  world.refit = null;
  clearSpawner(world.spawner);
  buildBulletGrid(world.enemyGrid, world.enemyBullets);
}

/** Whether enemy bullets pass through the player: by the debug toggle, or the mech's own state. */
export function isPlayerInvulnerable(world: World, stats = statsOf(world)): boolean {
  return world.invulnerable || isInvulnerable(world.player, stats);
}

/**
 * Advances the world by one fixed step (see time.ts), given what the player
 * asks for during it. While the refit screen is open, only the screen runs.
 */
export function step(world: World, input: PlayerInput): void {
  if (world.refit) {
    stepRefit(world, world.refit, input);
    world.tick += 1;
    return;
  }
  stepArmour(world.player.armour);
  if (isResetDue(world.player.armour, statsOf(world).armour)) resetRoom(world);
  const { player } = world;
  const stats = statsOf(world);
  // A mech that is down stays where it is and holds its fire. A charge it
  // was holding is lost, not fired.
  const down = isDown(player.armour);
  if (down) {
    player.prevX = player.x;
    player.prevY = player.y;
    dropCharges(player.weapon);
  } else {
    stepPlayer(player, input, world.arena, stats);
  }
  stepBullets(world.playerBullets, world.arena);
  stepBullets(world.enemyBullets, world.arena);
  // After the bullets move, so new ones are drawn first at the barrels' tips.
  world.tally.shots += fireArms(
    world,
    input.fire && !down,
    input.aimAt,
    stats,
    world.tally.armShots,
  );
  const context = enemyContext(world);
  const { tally } = world;
  tally.enemyVolleys += stepEnemies(world.enemies, world.enemyBullets, context);
  const { dead, floor, content, rng } = world;
  dead.length = 0;
  const { hits, kills } = takePlayerFire(
    world.enemies,
    world.playerBullets,
    world.tuning.enemies,
    dead,
  );
  tally.enemyHits += hits;
  tally.kills += kills;
  const salvage = world.tuning.salvage;
  for (const enemy of dead) rollDrop(floor, enemy, content, salvage, rng);
  for (; floor.requests > 0; floor.requests--) {
    dropPart(floor, randomPartId(content, rng), player, false, salvage);
  }
  stepSpawner(world.spawner, world.enemies, context, world.stress === 0);
  if (world.stress > 0) {
    topUpStress(world.enemyBullets, world.stress, world.arena, world.rng, world.tuning.stress);
  }
  // Last before the hits, so a pulse clears even the bullets fired this step.
  if (stepPulse(player.pulse, input.ability && !down, stats.pulse) && stats.pulse) {
    clearBullets(world.enemyBullets, player.x, player.y, stats.pulse.radius);
    tally.pulses += 1;
  }
  buildBulletGrid(world.enemyGrid, world.enemyBullets);
  takeHits(world, stats);
  // E on a part opens the refit screen once this step is over, unless the
  // mech went down.
  if (input.interact && !isDown(player.armour)) openRefit(world);
  world.tick += 1;
}

/** What the enemies read from the world this step. */
function enemyContext(world: World): EnemyContext {
  return {
    arena: world.arena,
    content: world.content,
    rng: world.rng,
    settings: world.tuning.enemies,
    target: world.player,
  };
}

/**
 * Lets one thing hit the player, if the player can be hit: an enemy bullet
 * that met the hitbox, at the cockpit, anywhere along its path this step, or
 * failing that an active enemy whose body met it. The hit takes pips or a
 * part (see armour.ts), and a bullet is used up. Others at the same moment do
 * nothing, since the hit makes the mech unhittable for a while.
 */
function takeHits(world: World, stats: MechStats): void {
  if (isPlayerInvulnerable(world, stats)) return;
  const { player, enemyBullets, tuning } = world;
  const radius = stats.player.hitboxRadius;
  const hit = findHit(world.enemyGrid, enemyBullets, player, radius, world.found);
  if (hit >= 0) {
    hurt(world, enemyBullets.damage[hit], stats);
    removeBullet(enemyBullets, hit);
    // The removal moved a bullet, so the grid no longer matches the store.
    buildBulletGrid(world.enemyGrid, enemyBullets);
    return;
  }
  const body = world.enemies.find(
    (enemy) =>
      enemy.def.contactDamage > 0 &&
      isActive(enemy, tuning.enemies) &&
      moversMeet(player, enemy, radius + enemy.def.radius),
  );
  if (!body) return;
  hurt(world, body.def.contactDamage, stats);
}

/** One hit on the player: it takes pips or a part (see armour.ts), and the tally counts it. */
function hurt(world: World, damage: number, stats: MechStats): void {
  const { player, tally } = world;
  takeHit(player.armour, damage, stats.armour, player.build, world.rng);
  tally.playerHits += 1;
  if (player.armour.lastLost !== null) tally.partsLost += 1;
}
