import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { RoomDef, ThreatRules } from '../data/schemas';
import { buildArena, type Arena } from './arena';
import { guard, strike } from './abilities';
import { fireArms } from './arms';
import { isDown, isResetDue, stepArmour } from './armour';
import { lastBurst, stepBallistics } from './ballistics';
import { DEFAULT_BUILD_ID, mechStats, type Build, type MechStats } from './build';
import { createBulletStore, type BulletStore } from './bullets';
import { stepBossPhases } from './bossPhases';
import { stepEnemies, takePlayerFire, type Enemy, type EnemyContext } from './enemies';
import { createFlow, type Flow } from './flow';
import { ageCrates, cratesOf, settleCrates, type Crate } from './crates';
import { ageImpacts, type Impact } from './impacts';
import { stepEchoes, type Echo } from './echoes';
import { stepGrazes, type Graze } from './graze';
import { shedHeat } from './heat';
import { buildBulletGrid, createBulletGrid, type BulletGrid } from './grid';
import { MAX_ENEMY_BULLETS, MAX_PLAYER_BULLETS } from './limits';
import { lootKill } from './loot';
import { createPlayer, isInvulnerable, stepPlayer, type Player, type PlayerInput } from './player';
import { phantomsOf } from './phantoms';
import { takeHeat, takeHits } from './playerHits';
import { Rng, STREAM, streamRng } from './rng';
import { emptyRoom, rebuildArena } from './room';
import { ageFall, beginFall, clearEnemyFire } from './bossFall';
import { beginRun, endRun, stepExits, stepFight, stepPause } from './run';
import type { Run } from './runState';
import type { Shell } from './shells';
import { shieldPace } from './shield';
import { createSpawner, stepSpawner, type Spawner } from './spawning';
import { topUpStress } from './stress';
import { openRefit, stepRefit, type Refit } from './refit';
import { clearFloor, createFloor, dropPart, randomPartId, rollDrop, type Floor } from './salvage';
import { createTally, type Tally } from './tally';
import { rulesAt } from './threat';
import { dropCharges } from './weapon';

export { rebuildArena } from './room';

/**
 * The whole state of one run, or of the sandbox. Everything the game draws is
 * read from here, and only step() changes it, apart from the debug panel's
 * toggle. Tuning and content are passed in rather than imported, so tests can
 * use their own values and the debug panel can change the live ones without
 * affecting any other world.
 */
export interface World {
  /** Steps taken since the world was made. A room reset does not restart it. */
  tick: number;
  readonly rng: Rng;
  /** Only phantoms draw from this one, so that a fight is otherwise the same with exposure or without. */
  readonly phantomRng: Rng;
  readonly tuning: Tuning;
  readonly content: Content;
  /** The room the mech is in: the sandbox's own, or the current room's template in a run. */
  room: RoomDef;
  arena: Arena;
  /** The run, or null in the sandbox: see runState.ts. */
  run: Run | null;
  /** The rules of the threat level the run is played at: see threat.ts. */
  readonly threat: ThreatRules;
  /** Replaced with a fresh mech when the sandbox resets. A run keeps the same one throughout. */
  player: Player;
  /** The build the mech starts with, and gets back whenever the sandbox resets. */
  readonly startBuild: Build;
  readonly enemyBullets: BulletStore;
  readonly playerBullets: BulletStore;
  /** Lobbed shells of both sides in the air, oldest first: see shells.ts. */
  readonly shells: Shell[];
  /** Volleys of yours waiting to be fired again, oldest first: see echoes.ts. */
  readonly echoes: Echo[];
  /** The latest near misses, oldest first: see graze.ts. */
  readonly grazes: Graze[];
  /** The crates of this room, broken ones too: see crates.ts. */
  crates: Crate[];
  /** Where shots have just struck something solid, oldest first: see impacts.ts. */
  readonly impacts: Impact[];
  /** Alive or warming up, oldest first. */
  readonly enemies: Enemy[];
  readonly spawner: Spawner;
  /** The enemies' way round cover to you: see flow.ts. */
  readonly flow: Flow;
  /** The enemy bullets sorted by place, as of the end of the last step. */
  enemyGrid: BulletGrid;
  /** How many enemy bullets stress mode keeps flying; 0 when it is off. Enemies only come from the panel's button then. */
  readonly stress: number;
  /** The debug panel's toggle: while on, enemy bullets and bodies pass through the player, and heat costs no armour. */
  invulnerable: boolean;
  /** Scratch space for searching the grid, as long as the enemy store. */
  readonly found: Int32Array;
  /** Counts of shots, hits, kills and the like so far, for the sound and the stage. */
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
  /**
   * A run of sectors and rooms, or the sandbox: one room, room.json, where
   * enemies keep coming. The sandbox when left out.
   */
  readonly mode?: 'run' | 'sandbox';
  /** See stress.ts. Off when left out. It is for the sandbox. */
  readonly stress?: number;
  /** The debug toggle's starting state: on in stress mode, off otherwise. */
  readonly invulnerable?: boolean;
  /** The build to start with. The content's default build when left out. */
  readonly build?: Build;
  /** Which of builds.json that is, for the record. Left out for one that is none of them. */
  readonly buildId?: string | null;
  /** The threat level a run is played at. 0, with no rule added, when left out. */
  readonly level?: number;
}

export function createWorld({
  seed,
  tuning,
  content,
  mode = 'sandbox',
  stress = 0,
  invulnerable = stress > 0,
  build,
  buildId = null,
  level = 0,
}: WorldOptions): World {
  const arena = buildArena(content.room);
  const startBuild = { ...(build ?? defaultBuild(content)) };
  const world: World = {
    tick: 0,
    rng: new Rng(seed),
    phantomRng: streamRng(seed, STREAM.phantoms, 0),
    tuning,
    content,
    room: content.room,
    arena,
    run: null,
    threat: rulesAt(content.threats, level),
    player: createPlayer(content.room.playerStart, startBuild),
    startBuild,
    enemyBullets: createBulletStore(MAX_ENEMY_BULLETS, content.patterns),
    playerBullets: createBulletStore(MAX_PLAYER_BULLETS, content.patterns),
    shells: [],
    echoes: [],
    grazes: [],
    crates: cratesOf(arena, []),
    impacts: [],
    enemies: [],
    spawner: createSpawner(),
    flow: createFlow(),
    enemyGrid: createBulletGrid(arena.width, arena.height, MAX_ENEMY_BULLETS),
    stress,
    invulnerable,
    found: new Int32Array(MAX_ENEMY_BULLETS),
    tally: createTally(),
    floor: createFloor(),
    refit: null,
    dead: [],
  };
  if (mode === 'run') beginRun(world, { seed, level, buildId });
  return world;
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

/**
 * Starts the sandbox's room again: the room rebuilt from its data, a fresh
 * mech at its start with the starting build, no bullets, no salvage and no
 * enemies, which arrive again respawnMs later. The tuning, the content, the
 * debug toggle, the step count and the random generator carry on, so a whole
 * session still replays from its seed and inputs. A run is never reset: going
 * down ends it.
 */
export function resetRoom(world: World): void {
  rebuildArena(world);
  emptyRoom(world);
  world.player = createPlayer(world.room.playerStart, world.startBuild);
  clearFloor(world.floor);
  world.refit = null;
}

/** Whether enemy bullets pass through the player: by the debug toggle, or the mech's own state. */
export function isPlayerInvulnerable(world: World, stats = statsOf(world)): boolean {
  return world.invulnerable || isInvulnerable(world.player, stats);
}

/**
 * Advances the world by one fixed step (see time.ts), given what the player
 * asks for during it. While the refit screen is open, only the screen runs,
 * and between a run's rooms and after its end nothing does.
 */
export function step(world: World, input: PlayerInput): void {
  if (world.refit) {
    stepRefit(world, world.refit, input);
    world.tick += 1;
    return;
  }
  const { run } = world;
  if (run && stepPause(world, run)) {
    world.tick += 1;
    return;
  }
  if (run) ageFall(run);
  stepArmour(world.player.armour);
  if (isResetDue(world.player.armour, statsOf(world).armour)) {
    if (run) {
      endRun(world, run, 'lost');
      world.tick += 1;
      return;
    }
    resetRoom(world);
  }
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
    stepPlayer(player, input, world.arena, stats, shieldPace(player.weapon, stats.guns));
    if (player.dash.age === 0) world.tally.dashes += 1;
  }
  stepBallistics(world, stats);
  // After the bullets move, so new ones are drawn first at the barrels' tips.
  stepEchoes(world);
  world.tally.shots += fireArms(
    world,
    input.fire && !down,
    input.aimAt,
    stats,
    world.tally.armShots,
  );
  const context = enemyContext(world, stats);
  const { tally } = world;
  // The assist and the threat both change it, but a shell or a stillness does not.
  world.enemyBullets.pace = world.tuning.enemies.bulletSpeed * world.threat.bulletSpeed;
  tally.enemyVolleys += stepEnemies(world.enemies, world.enemyBullets, context);
  // What a charge broke is open to everything after it in this step.
  settleCrates(world);
  strike(world, input.ability, !down, stats);
  const { dead, floor, content, rng } = world;
  const { salvage, enemies: rules } = world.tuning;
  dead.length = 0;
  const { hits, kills, plateHits } = takePlayerFire(
    world.enemies,
    world.playerBullets,
    rules,
    dead,
    tally.killsOf,
  );
  tally.enemyHits += hits;
  tally.plateHits += plateHits;
  tally.kills += kills;
  if (kills > 0 && !down) shedHeat(player.weapon.heat, stats.heatPerKill * kills, stats.heat);
  let fell = false;
  for (const enemy of dead) {
    lastBurst(world, enemy, stats);
    // One called in leaves nothing, or its caller could be farmed for parts.
    if (enemy.owner !== null) continue;
    if (!run) rollDrop(floor, enemy, content, salvage, rng, stats.luck);
    else if (enemy.def.rank === 'boss') {
      beginFall(world, run, enemy, stats);
      fell = true;
    } else lootKill(world, run, enemy, stats);
  }
  // After every last burst, so that nothing is left that could hurt you.
  if (fell) clearEnemyFire(world);
  stepBossPhases(world);
  for (; floor.requests > 0; floor.requests--) {
    dropPart(floor, randomPartId(content, rng), player, false, salvage);
  }
  stepSpawner(world.spawner, world.enemies, context, world.stress === 0 && !run);
  if (run) {
    run.stats.kills += kills;
    stepFight(world, run, context, stats);
  }
  if (world.stress > 0) {
    topUpStress(world.enemyBullets, world.stress, world.arena, world.rng, world.tuning.stress);
  }
  guard(world, input.ability, !down, stats);
  takeHeat(world, stats);
  buildBulletGrid(world.enemyGrid, world.enemyBullets);
  const open = !run?.fall && !down && !isPlayerInvulnerable(world, stats);
  const struck = open && takeHits(world, stats);
  stepGrazes(world, stats, open && !struck);
  // Whatever was fired against a crate this step has hurt it before the step ends.
  settleCrates(world);
  ageCrates(world);
  ageImpacts(world);
  // Once this step is over, a run's doors, lift and bench work, and E on a
  // part opens the refit bay, unless the mech went down.
  if (run) stepExits(world, run, input);
  else if (input.interact && !isDown(player.armour)) openRefit(world);
  world.tick += 1;
}

/** What the enemies read from the world this step. */
export function enemyContext(world: World, stats = statsOf(world)): EnemyContext {
  return {
    arena: world.arena,
    crates: world.crates,
    content: world.content,
    rng: world.rng,
    settings: world.tuning.enemies,
    target: world.player,
    sky: { shells: world.shells, side: 'enemy' },
    flow: world.flow,
    enemies: world.enemies,
    spawner: world.spawner,
    tally: world.tally,
    threat: world.threat,
    eliteTraits: Math.max(
      world.threat.eliteTraits,
      world.run ? world.content.sectors[world.run.sector].eliteTraits : 1,
    ),
    phantoms: phantomsOf(world, stats.exposure),
  };
}
