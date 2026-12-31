import type { MechStats } from './build';
import type { Point } from '../data/schemas';
import { quarryOf } from './decoys';
import { setMaker, stepBullets, type BulletStore } from './bullets';
import { fireBurst, fireBursts } from './bursts';
import { drawBurst, drawEnds } from './collapse';
import { hurtCrate, settleCrates, smashNear } from './crates';
import { isTarget, type Enemy } from './enemy';
import { hurtNear } from './enemyHits';
import { nearestTo } from './gear';
import { endFixed } from './guide';
import { stillAir } from './heatQuirks';
import { noteImpact } from './impacts';
import { phantomsOf } from './phantoms';
import { airPace } from './sidePace';
import { isLanding, stepShells, type Shell, type Sky } from './shells';
import { dangerClose, noteRound } from './struck';
import { headAs } from './worn';
import type { World } from './world';

/**
 * Everything both sides have in the air, for one step: the bullets fly and
 * home, those that ended since the last step burst, and the shells come
 * down. A landing shell hurts enemies here. One that lands on you is dealt
 * with among the step's other hits, in world.ts. A stillness slows what the
 * enemies have in the air, as does a core that holds the room, and your exposure doubles some of its bursts.
 */
export function stepBallistics(world: World, stats: MechStats): void {
  const { playerBullets, enemyBullets, shells, enemies, player, tuning, tally, rng } = world;
  const foes = enemies.filter((enemy) => isTarget(enemy, tuning.enemies));
  // A bullet that turns goes for what its maker aims at.
  const you = [quarryOf(world)];
  const pace = airPace(player, stats);
  const phantoms = phantomsOf(world, stats.exposure);
  const yourSky: Sky = { shells, side: 'player' };
  // One enemy under your aim, for a tracker that is fixed on it.
  const fixed = headAs(stats, 'tracker')?.fixes
    ? nearestTo(foes, player.gear.aimAt ?? player)
    : null;
  if (fixed) endFixed(world);
  stepBullets(playerBullets, world.arena, fixed ? [fixed] : foes, 1, (store, i, at) => {
    noteImpact(world, 'player', store, i);
    hurtWith(world, store, i, at, store.damage[i]);
  });
  const air = stillAir(world, stats) ?? undefined;
  stepBullets(
    enemyBullets,
    world.arena,
    you,
    pace,
    (store, i, at) => {
      noteImpact(world, 'enemy', store, i);
      hurtWith(world, store, i, at, store.damage[i] * tuning.crates.pipDamage);
    },
    air,
  );
  // Before the bursts, so they fly through what has just broken.
  settleCrates(world);
  drawEnds(world);
  fireBursts(playerBullets, foes, world.arena, rng, null, yourSky);
  fireBursts(enemyBullets, you, world.arena, rng, phantoms);
  stepShells(shells, pace);
  for (const shell of shells) {
    if (!isLanding(shell)) continue;
    const { side, x1, y1, damage, burst, maker, hard } = shell;
    const yours = side === 'player';
    tally.shellLandings += 1;
    // Whichever side fired it, a shell breaks every crate in its circle.
    smashNear(world.crates, x1, y1, shell.radius);
    settleCrates(world);
    const { arena } = world;
    if (yours) {
      const hits = hurtNear(foes, x1, y1, shell.radius, damage, shell.pierces);
      tally.enemyHits += hits;
      if (hits > 0) noteRound(world, stats, maker, foes, { x: x1, y: y1 }, shell.radius);
      dangerClose(world, stats, null, { x: x1, y: y1 });
    }
    if (burst === null) continue;
    const heading = Math.atan2(y1 - shell.y0, x1 - shell.x0);
    if (yours) {
      // What bursts from it is its arm's as well.
      setMaker(playerBullets, maker);
      const sky: Sky = { ...yourSky, maker };
      const drawn = { id: burst, heading, hard: hard ?? 1, maker: playerBullets.maker };
      if (!drawBurst(world, { x: x1, y: y1 }, drawn)) {
        fireBurst(playerBullets, burst, x1, y1, heading, foes, arena, rng, null, sky, hard);
      }
      setMaker(playerBullets, null);
    } else {
      setMaker(enemyBullets, maker);
      fireBurst(enemyBullets, burst, x1, y1, heading, you, arena, rng, phantoms);
      setMaker(enemyBullets, null);
    }
  }
}

/**
 * What bullet i, stopped at `at`, does to a crate. A phantom and a hollow
 * bullet are never stopped by one, so they never get here.
 */
function hurtWith(world: World, store: BulletStore, i: number, at: Point, amount: number): void {
  if (store.hollow[i] === 1 || store.phantom[i] > 0) return;
  hurtCrate(world, at.x, at.y, store.radius[i], amount);
}

/** Fires what a volatile elite, or one with such a trait among two, leaves where it dies. */
export function lastBurst(
  world: World,
  { def, traits, x, y, facing }: Enemy,
  { exposure }: MechStats,
): void {
  const bursts = traits.flatMap(({ burst }) => burst ?? []);
  if (bursts.length === 0) return;
  const { enemyBullets, player, arena, rng } = world;
  const phantoms = phantomsOf(world, exposure);
  // What a volatile elite leaves is its own.
  setMaker(enemyBullets, def.id);
  for (const burst of bursts) {
    fireBurst(enemyBullets, burst, x, y, facing, [player], arena, rng, phantoms);
  }
  setMaker(enemyBullets, null);
}

/** An enemy shell landing on you, or `at` a mech of yours, in this step, or undefined. `radius` is your hitbox's. */
export function shellOnPlayer(
  { shells, player }: World,
  radius: number,
  at: Point = player,
): Shell | undefined {
  return shells.find(
    (shell) =>
      shell.side === 'enemy' &&
      shell.damage > 0 &&
      isLanding(shell) &&
      Math.hypot(shell.x1 - at.x, shell.y1 - at.y) < shell.radius + radius,
  );
}
