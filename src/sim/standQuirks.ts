import { isTarget } from './enemy';
import { showRing } from './blast';
import { harm } from './enemyHits';
import { hitScale } from './hitScale';
import type { MechStats } from './build';
import type { Enemy } from './enemy';
import type { Player } from './player';
import type { Quirks } from './quirks';
import { stepsIn } from './time';
import type { World } from './world';

/**
 * What legs do while the mech stands, or drives: fire faster for standing
 * still, and grind small enemies under the tracks (Phase 12: the upgrades of
 * the legs). Each is a field of the legs' `quirk`.
 */

/** Counts the steps the mech has stood still: any move, a kick or a dash too, starts it again. */
export function stepStill({ player }: World): void {
  const moved = Math.hypot(player.x - player.prevX, player.y - player.prevY) > 1e-6;
  player.frame.still = moved ? 0 : player.frame.still + 1;
}

/** How many times as fast the arms fire for standing still: 1 when it has just moved. */
export function plantedRate({ frame }: Player, { planted }: Quirks): number {
  if (!planted) return 1;
  const settle = Math.max(1, stepsIn(planted.settleMs));
  return 1 + (planted.rate - 1) * Math.min(1, frame.still / settle);
}

/** Whether tracks are over this enemy: it is small enough, on the ground, and under the mech's body. */
export function isUnderTracks(player: Player, stats: MechStats, enemy: Enemy): boolean {
  const { grinder } = stats.quirks;
  if (!grinder || enemy.def.flies || enemy.def.radius > grinder.maxRadius) return false;
  const reach = stats.player.bodyRadius + enemy.def.radius;
  return Math.hypot(enemy.x - player.x, enemy.y - player.y) < reach;
}

/** Hurts what is under the tracks, now and then. Returns how many enemies it hurt. */
export function grind(world: World, stats: MechStats): number {
  const { grinder } = stats.quirks;
  const { player, enemies, tuning, tick } = world;
  if (!grinder || tick % Math.max(1, Math.round(stepsIn(grinder.everyMs))) !== 0) return 0;
  let hits = 0;
  for (const enemy of enemies) {
    if (!isTarget(enemy, tuning.enemies) || !isUnderTracks(player, stats, enemy)) continue;
    harm(enemy, grinder.damage * hitScale(player, stats), false, enemies);
    showRing(world, enemy, enemy.def.radius);
    hits += 1;
  }
  return hits;
}
