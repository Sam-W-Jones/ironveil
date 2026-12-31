import type { Point } from '../data/schemas';
import { isDown } from './armour';
import { keepCircleInRect } from './collision';
import type { MechStats } from './build';
import { armMount } from './mounts';
import type { Player } from './player';
import { clearRun } from './sight';
import { GEAR_SLOTS, type GearSlot } from './slots';
import type { GunSettings } from './weapon';
import type { World } from './world';

/**
 * Drones with more to them (Phase 12: an arm's `auto.count` and `auto.sent`).
 * A pair has a second drone on the other side of the mech, with a target of its
 * own. One that is sent out is not at the mech at all: it flies toward where
 * you aim, no farther from you than its leash, and shoots from there.
 */

/** A drone that is not on the mech's shoulder, to draw. */
export interface LooseDrone {
  readonly slot: GearSlot;
  readonly x: number;
  readonly y: number;
}

/** How big round a drone is, for keeping it out of walls. */
const DRONE_RADIUS = 6;

/**
 * Where drone `k` of an arm is: 0 is the first, which stays at the mount
 * unless it was sent out, and 1 is the second of a pair, across from it. That
 * one hovers clear of the mech, and nearer to it beside a wall, where it could
 * see nothing.
 */
export function droneMount(
  { player, arena, tuning }: World,
  slot: GearSlot,
  settings: GunSettings,
  k: number,
): Point {
  const mount = armMount(player, slot, tuning.arms);
  if (k === 0) return settings.auto?.sent ? (player.weapon.guns[slot].post ?? mount) : mount;
  // Across the mech, on the side the first is not: one on the centre line goes to the right.
  const way = player.aim + (slot === 'rightArm' ? -Math.PI / 2 : Math.PI / 2);
  const out = clearRun(player, way, DRONE_RADIUS, tuning.drones.pairSide, arena);
  return { x: player.x + out * Math.cos(way), y: player.y + out * Math.sin(way) };
}

/** Has every drone that is sent out back at its mount, as when a door has moved you. */
export function gatherDrones({ player, tuning }: World): void {
  for (const slot of GEAR_SLOTS) {
    const gun = player.weapon.guns[slot];
    if (gun.post) gun.post = armMount(player, slot, tuning.arms);
  }
}

/** Flies every drone that is sent out one step toward where you aim, or home to its mount when you have none or fall. */
export function flyDrones(world: World, aimAt: Point | null, stats: MechStats): void {
  const { player, arena, tuning } = world;
  for (const slot of GEAR_SLOTS) {
    const sent = stats.guns[slot]?.auto?.sent;
    const gun = player.weapon.guns[slot];
    if (!sent) {
      gun.post = null;
      continue;
    }
    const home = armMount(player, slot, tuning.arms);
    gun.post ??= { x: home.x, y: home.y };
    const goal = isDown(player.armour) || !aimAt ? home : leashed(player, aimAt, sent.leash);
    const keep = { x: goal.x, y: goal.y };
    keepCircleInRect(keep, DRONE_RADIUS, arena.floor);
    const dx = keep.x - gun.post.x;
    const dy = keep.y - gun.post.y;
    const far = Math.hypot(dx, dy);
    const go = Math.min(far, tuning.drones.speed);
    if (far > 0) {
      gun.post.x += (dx / far) * go;
      gun.post.y += (dy / far) * go;
    }
  }
}

/** The point nearest `to` that is within `leash` of the mech. */
function leashed(player: Player, to: Point, leash: number): Point {
  const dx = to.x - player.x;
  const dy = to.y - player.y;
  const far = Math.hypot(dx, dy);
  return far <= leash ? to : { x: player.x + (dx / far) * leash, y: player.y + (dy / far) * leash };
}

/** The drones to draw as shapes of their own: the second of each pair, and each drone sent out. */
export function looseDrones(world: World, stats: MechStats): LooseDrone[] {
  const { player } = world;
  const found: LooseDrone[] = [];
  for (const slot of GEAR_SLOTS) {
    const settings = stats.guns[slot];
    if (!settings?.auto) continue;
    if (settings.auto.sent) {
      const at = player.weapon.guns[slot].post;
      if (at) found.push({ slot, x: at.x, y: at.y });
    }
    if (settings.auto.count > 1) {
      found.push({ slot, ...droneMount(world, slot, settings, 1) });
    }
  }
  return found;
}
