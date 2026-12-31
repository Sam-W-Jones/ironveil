import type { MechStats } from './build';
import type { Enemy } from './enemy';
import { flare } from './gear';
import { barrelEnd } from './mounts';
import { hurtId } from './pair';
import { GEAR_SLOTS, type GearSlot } from './slots';
import { stepsIn } from './time';
import type { GunSettings } from './weapon';
import type { World } from './world';

/**
 * A blast for whatever the hook has brought beside you (Phase 12: what a
 * coupling sets as `greets`). The gun turns on it and fires in the next step,
 * trigger or none, at no heat, and an overheat does not stop it: see armed.ts.
 * If the hook's own blow has killed that one, as it does most small ones, it
 * fires the way that one was, at whatever stands behind.
 */

/**
 * The hook has struck what it brought together: every gun that greets is ready
 * at once. One that was `pulled` to you has been turned about by the line, so a
 * plate it has stops no more of the blast than it did of the hook.
 */
export function greet(world: World, enemy: Enemy, stats: MechStats, pulled: boolean): void {
  const { player, tuning } = world;
  const slots = GEAR_SLOTS.filter((slot) => stats.guns[slot]?.greets);
  if (slots.length === 0) return;
  const way = Math.atan2(enemy.y - player.y, enemy.x - player.x);
  // Far off, as a barrel at your side pointed at a place so near would fire across you.
  const x = player.x + Math.cos(way) * tuning.view.width;
  const y = player.y + Math.sin(way) * tuning.view.width;
  const left = Math.ceil(stepsIn(tuning.together.greetMs));
  player.gear.greet = { id: hurtId(enemy), x, y, left };
  if (pulled) enemy.facing = way;
  for (const slot of slots) player.weapon.guns[slot].reload = 0;
}

/** It has fired, so it is done with it. */
export function greeted(world: World, slot: GearSlot, gun: GunSettings): void {
  const { player, tuning } = world;
  if (!player.gear.greet || !gun.greets) return;
  player.gear.greet = null;
  const { shotAngle } = player.weapon.guns[slot];
  flare(world, 'greet', barrelEnd(player, slot, gun, shotAngle, tuning.arms), 0, shotAngle);
}
