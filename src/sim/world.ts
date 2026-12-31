import type { Content } from '../data/content';
import { buildArena } from './arena';
import { guard, strike } from './abilities';
import { fireArms } from './arms';
import { isDown, isResetDue, stepArmour } from './armour';
import { lastBurst, stepBallistics } from './ballistics';
import { DEFAULT_BUILD_ID, mechStats, type Build, type MechStats } from './build';
import { createBulletStore } from './bullets';
import { stepBossPhases } from './bossPhases';
import { stepEnemies, takePlayerFire, type EnemyContext } from './enemies';
import { createFlow } from './flow';
import { ageCrates, cratesOf, settleCrates } from './crates';
import { ageBlows } from './blows';
import { isHauled, stepHaul } from './haul';
import { ageImpacts } from './impacts';
import { ramCrates } from './dashRam';
import { ageBlasts } from './blast';
import { ageDecoys, leaveDecoy, quarryOf } from './decoys';
import { eatBullets } from './eat';
import { stepEchoes } from './echoes';
import { lightFire } from './fires';
import { stepGrazes } from './graze';
import { buildBulletGrid, createBulletGrid } from './grid';
import { MAX_ENEMY_BULLETS, MAX_PLAYER_BULLETS } from './limits';
import { stepKick } from './kick';
import { lootKill } from './loot';
import { afterKills } from './onKill';
import { burstOnOverheat, snapHeat, sprayOnDash } from './heatQuirks';
import { ageSmoke, leaveSmoke } from './smoke';
import { paySkate } from './skate';
import { stepStill } from './standQuirks';
import { createPlayer, isInvulnerable, stepPlayer, type PlayerInput } from './player';
import { phantomsOf } from './phantoms';
import { takeHeat, takeHits } from './playerHits';
import { Rng, STREAM, streamRng } from './rng';
import { emptyRoom, rebuildArena } from './room';
import { ageFall, beginFall, clearEnemyFire } from './bossFall';
import { beginRun, endRun, stepExits, stepFight, stepPause } from './run';
import { rampPace } from './ramp';
import { shieldPace } from './shield';
import { heatPaced, stepSidePace } from './sidePace';
import { createSpawner, stepSpawner } from './spawning';
import { guardStrange, moveStrange, strikeStrange } from './strangeSteps';
import { topUpStress } from './stress';
import { openRefit, stepRefit } from './refit';
import { clearFloor, createFloor, dropPart, randomPartId, rollDrop } from './salvage';
import { createTally } from './tally';
import { rulesAt } from './threat';
import { stepsIn } from './time';
import { dropCharges } from './weapon';
import type { World, WorldOptions } from './worldState';

export { rebuildArena } from './room';
export type { World, WorldOptions } from './worldState';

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
    fires: [],
    decoys: [],
    sinks: [],
    smoke: [],
    blasts: [],
    grazes: [],
    crates: cratesOf(arena, []),
    impacts: [],
    blows: [],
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
    ramCrates(world, stats);
    const { weapon } = player;
    const slowed = Math.min(shieldPace(weapon, stats.guns), rampPace(weapon, stats.guns));
    // Its legs do nothing while something carries it.
    const pace = isHauled(player.haul) ? 0 : slowed;
    stepPlayer(player, input, world.arena, stats, pace);
    stepHaul(world, stats);
    stepKick(world, stats);
    if (player.dash.age === 0) world.tally.dashes += 1;
    stepStill(world);
    paySkate(world, stats);
    lightFire(world, stats);
    leaveDecoy(world, stats);
    leaveSmoke(world, stats);
    sprayOnDash(world, stats);
  }
  const act = stepSidePace(world, stats);
  moveStrange(world, stats, input, !down);
  stepBallistics(world, stats);
  // After the bullets move, so new ones are drawn first at the barrels' tips.
  stepEchoes(world);
  snapHeat(world, stats, input.fire && !down);
  world.tally.shots += fireArms(
    world,
    input.fire && !down,
    input.aimAt,
    stats.held ? { ...stats, heat: heatPaced(player, stats) } : stats,
    world.tally.armShots,
  );
  world.tally.enemyHits += burstOnOverheat(world, stats);
  const context = enemyContext(world, stats);
  const { tally } = world;
  // The assist and the threat both change it, but a shell or a stillness does not.
  world.enemyBullets.pace = world.tuning.enemies.bulletSpeed * world.threat.bulletSpeed;
  tally.enemyVolleys += stepEnemies(world.enemies, world.enemyBullets, context, act);
  // What a charge broke is open to everything after it in this step.
  settleCrates(world);
  strike(world, input.ability, !down, input.aimAt, stats);
  strikeStrange(world, stats, input, !down);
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
  if (!down) afterKills(world, stats, kills);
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
  // What arrives does so away from you, whatever the others are after.
  const arrivals = context.target !== player ? { ...context, target: player } : context;
  stepSpawner(world.spawner, world.enemies, arrivals, world.stress === 0 && !run);
  if (run) {
    run.stats.kills += kills;
    stepFight(world, run, arrivals, stats);
  }
  if (world.stress > 0) {
    topUpStress(world.enemyBullets, world.stress, world.arena, world.rng, world.tuning.stress);
  }
  tally.eaten += eatBullets(world);
  guard(world, input.ability, !down, stats);
  guardStrange(world, stats, input, !down);
  takeHeat(world, stats);
  buildBulletGrid(world.enemyGrid, world.enemyBullets);
  const open = !run?.fall && !down && !isPlayerInvulnerable(world, stats);
  const struck = open && takeHits(world, stats);
  stepGrazes(world, stats, open && !struck);
  // Whatever was fired against a crate this step has hurt it before the step ends.
  settleCrates(world);
  ageCrates(world);
  ageImpacts(world);
  ageBlows(world);
  ageDecoys(world);
  ageSmoke(world);
  ageBlasts(world, stepsIn(world.tuning.gear.landMs));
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
    shove: world.tuning.shove,
    target: quarryOf(world),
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
