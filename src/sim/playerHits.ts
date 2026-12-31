import { isDown, pipsLeft, takeBurn, takeHit } from './armour';
import { takeOnBacks } from './backs';
import { shellOnPlayer } from './ballistics';
import type { MechStats } from './build';
import { endBullet, makerOf } from './bullets';
import { wasRammed } from './dashRam';
import { afterHit } from './hitQuirks';
import { isUnderTracks } from './standQuirks';
import { contactOf, isActive } from './enemy';
import { buildBulletGrid } from './grid';
import { wasRunInto } from './drift';
import { findHit, moversMeet, type Mover } from './hits';
import { takeOnGuard } from './guard';
import { weighDown } from './pile';
import { takeOnDouble } from './relief';
import { answerHit } from './riposte';
import type { HitCause } from './runState';
import { isStaggered } from './stagger';
import type { World } from './world';

/**
 * What can hit you in a step. The world asks only while you can be hit.
 *
 * One thing at most does: an enemy bullet that met the hitbox, at the
 * cockpit, anywhere along its path this step, or failing that a shell landing
 * on it, or an active enemy whose body met it. The hit takes pips or a part
 * (see armour.ts), and a bullet is used up. Others at the same moment do
 * nothing, since the hit makes the mech unhittable for a while. Returns
 * whether anything met you, even if an aegis took it whole.
 */
export function takeHits(world: World, stats: MechStats): boolean {
  // What would hit you hits a mech of yours across the room as well: see doubles.ts.
  const met =
    hitAt(world, stats, world.player) ||
    world.player.strange.doubles.some((double) => hitAt(world, stats, double));
  // The bullet has gone, and what an aegis does about it may have cleared others.
  if (met) buildBulletGrid(world.enemyGrid, world.enemyBullets);
  return met;
}

/** The same for one place you can be hit at: your own, or a double's. */
function hitAt(world: World, stats: MechStats, at: Mover): boolean {
  const { player, enemyBullets, tuning } = world;
  const radius = stats.player.hitboxRadius;
  const hit = findHit(world.enemyGrid, enemyBullets, at, radius, world.found);
  if (hit >= 0) {
    const damage = enemyBullets.damage[hit];
    const enemyId = makerOf(enemyBullets, hit);
    // First, as what the hit sets off may move every bullet to another place in the store.
    endBullet(enemyBullets, hit, true);
    hurt(world, damage, stats, { kind: 'bullet', enemyId });
    return true;
  }
  const shell = shellOnPlayer(world, radius, at);
  if (shell) {
    hurt(world, shell.damage, stats, { kind: 'shell', enemyId: shell.maker });
    return true;
  }
  const body = world.enemies.find(
    (enemy) =>
      contactOf(enemy) > 0 &&
      isActive(enemy, tuning.enemies) &&
      !isStaggered(enemy) &&
      !wasRammed(player.dash, stats.dash, enemy) &&
      !wasRunInto(player, enemy) &&
      !isUnderTracks(player, stats, enemy) &&
      moversMeet(at, enemy, radius + enemy.def.radius),
  );
  if (body) hurt(world, contactOf(body), stats, { kind: 'body', enemyId: body.def.id });
  return body !== undefined;
}

/**
 * Takes what the step's heat costs a mech whose core never overheats: a pip,
 * or a part once the pips are gone (see takeBurn). No aegis and no dash stops
 * it, since nothing hit you, but the debug toggle does. It comes before the
 * step's hits, so the pip a hit takes next is one fewer.
 */
export function takeHeat(world: World, stats: MechStats): void {
  const { player, tally, run } = world;
  const { heat } = player.weapon;
  if (!heat.burns) return;
  heat.burns = false;
  // Nothing can hurt you while a boss comes apart.
  if (world.invulnerable || isDown(player.armour) || run?.fall) return;
  takeBurn(player.armour, stats.armour, player.build, world.rng);
  tally.burns += 1;
  if (run) {
    run.stats.damageTaken += 1;
    run.stats.lastHit = { kind: 'heat', enemyId: null };
  }
  if (player.armour.lastLost !== null) tally.partsLost += 1;
}

/**
 * One hit on the player: a raised aegis takes it whole, or your mech across the
 * room while it stands in for you, or a segment of guard does, or else it takes pips or a part (see armour.ts). The tally counts it
 * either way.
 */
function hurt(world: World, damage: number, stats: MechStats, cause: HitCause): void {
  const { player, tally } = world;
  const shielded = takeOnBacks(player.backs, stats.backs);
  if (shielded !== null) {
    tally.aegisBroken += 1;
    answerHit(world, shielded, stats, cause.enemyId);
    return;
  }
  if (takeOnDouble(world, stats)) return;
  weighDown(world, stats);
  if (takeOnGuard(player.guard)) {
    tally.guardBroken += 1;
    return;
  }
  const pips = pipsLeft(player.armour, stats.armour);
  takeHit(player.armour, damage, stats.armour, player.build, world.rng);
  tally.playerHits += 1;
  afterHit(world, stats, pips);
  if (world.run) {
    world.run.stats.damageTaken += damage;
    world.run.stats.lastHit = cause;
  }
  if (player.armour.lastLost !== null) tally.partsLost += 1;
}
