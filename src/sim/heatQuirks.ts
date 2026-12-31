import { blastAt, showRing } from './blast';
import type { SlowField } from './bullets';
import type { MechStats } from './build';
import { isDown } from './armour';
import { isOverheated, looseShare, shedHeat, type Heat, type HeatSettings } from './heat';
import { perSlot } from './slots';
import { sprayFrom } from './sprays';
import { stepsIn } from './time';
import type { World } from './world';

/**
 * What cores do with heat (Phase 12: the upgrades of the cores): burst when
 * they overheat, fire on at the limit, take all the heat off at once, throw it
 * off in a dash, and harden your shots by it. Each is a field of the core's
 * `quirk` and does nothing without it.
 */

/** The share of its fire rate an arm has now: less at the limit of a core that does not lock. */
export function redlineRate(heat: Heat, settings: HeatSettings, redline: number | undefined) {
  return redline !== undefined && atLimit(heat, settings) ? redline : 1;
}

/** Whether a core that fires on at the limit is at it now: the stage lights it. */
export const atLimit = (heat: Heat, { capacity }: HeatSettings): boolean =>
  heat.value >= capacity - 1e-9;

/** How many times as hard your shots hit for the heat you run: 1 cold. */
export function heatHardness({ player }: World, { heat, quirks }: MechStats): number {
  if (quirks.heatDamage === undefined) return 1;
  return 1 + quirks.heatDamage * Math.min(1, player.weapon.heat.value / heat.capacity);
}

/** The air round you where enemy bullets fly slower, while you run cool. Else null. */
export function stillAir({ player }: World, { heat, quirks }: MechStats): SlowField | null {
  const { stillAir: air } = quirks;
  const { weapon, x, y } = player;
  if (!air || isOverheated(weapon.heat) || weapon.heat.value >= air.below * heat.capacity) {
    return null;
  }
  return { x, y, radius: air.radius, pace: air.pace };
}

/** Overheating bursts, in the step it does. Run after the arms. Returns how many enemies it hurt. */
export function burstOnOverheat(world: World, { quirks }: MechStats): number {
  const { player } = world;
  if (!quirks.overheatBurst || isDown(player.armour) || player.weapon.heat.lockAge !== 0) return 0;
  return blastAt(world, player, quirks.overheatBurst);
}

/**
 * Letting go of the trigger over a share of the heat takes it all off, and the
 * next volley of each arm that fires a pattern is three. Run before the arms,
 * with whether the trigger is held now.
 */
export function snapHeat(world: World, stats: MechStats, held: boolean): void {
  const { frame, weapon } = world.player;
  const { snap } = stats.quirks;
  if (frame.sinceSnap !== null) frame.sinceSnap += 1;
  const released = frame.held && !held;
  frame.held = held;
  if (!snap || !released || weapon.heat.lockAge !== null) return;
  if (weapon.heat.value < snap.above * stats.heat.capacity) return;
  if (frame.sinceSnap !== null && frame.sinceSnap < stepsIn(snap.cooldownMs)) return;
  frame.sinceSnap = 0;
  showRing(world, world.player, world.tuning.gear.markRadius);
  shedHeat(weapon.heat, weapon.heat.value, stats.heat);
  const { guns } = stats;
  Object.assign(
    frame.triple,
    perSlot((slot) => guns[slot]?.patternId !== undefined),
  );
}

/** A dash throws off heat as a spray behind you. Run in the step a dash begins. */
export function sprayOnDash(world: World, stats: MechStats): void {
  const { player } = world;
  const { dashSpray } = stats.quirks;
  if (!dashSpray || player.dash.age !== 0 || isDown(player.armour)) return;
  const { weapon, dash } = player;
  const loose = looseShare(weapon.heat, stats.heat);
  if (loose <= 0 || loose < dashSpray.minShare) return;
  shedHeat(weapon.heat, (weapon.heat.value - stats.heat.floor) * dashSpray.shed, stats.heat);
  const own = world.content.patterns.get(dashSpray.patternId);
  // The hotter it was, the harder it hits.
  const damage = Math.max(1, Math.round((own?.damage ?? 1) * (0.5 + loose)));
  const back = Math.atan2(dash.dirY, dash.dirX) + Math.PI;
  sprayFrom(world, dashSpray.patternId, { x: player.prevX, y: player.prevY }, back, damage);
}
