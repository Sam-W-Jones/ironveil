import { moveBody } from './body';
import type { MechStats } from './build';
import { dashShare } from './dash';
import { addShove, takeShove } from './shove';
import type { World } from './world';

/**
 * The kick of an arm (Phase 12: its `kick`): each shot throws the mech back
 * from the way it was fired, or for one below 0 forward. Walls and cover stop
 * it as they stop a walk, and an offline arm has none.
 */

/** Adds the kick of a shot fired at `angle`. */
export function kickBack({ player }: World, angle: number, px: number): void {
  if (px !== 0) addShove(player.kick, angle + Math.PI, px);
}

/** Moves the mech by one step of the kicks it has taken. */
export function stepKick({ player, arena, tuning }: World, stats: MechStats): void {
  // Part way through cover it would be pushed out of it, so the kick waits.
  if (player.dash.reach !== null && dashShare(player.dash, stats.dash) > 0) return;
  const way = takeShove(player.kick, tuning.shove.share);
  if (way) moveBody(player, way.x, way.y, stats.player.bodyRadius, arena);
}
