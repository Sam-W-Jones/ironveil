import { blastAt, showRing } from './blast';
import type { SlowField } from './bullets';
import type { MechStats } from './build';
import { isDown } from './armour';
import { isOverheated, looseShare, shedHeat, type Heat, type HeatSettings } from './heat';
import { GEAR_SLOTS } from './slots';
import { sprayFrom } from './sprays';
import type { GunSettings } from './weapon';
import type { World } from './world';

/**
 * What cores do with heat (Phase 12: the upgrades of the cores): burst when
 * they overheat, fire on at the limit, pay for cooling right down, and throw
 * heat off in a dash. Each is a field of the core's `quirk` and does nothing
 * without it. How it hardens your hits is in hitScale.ts.
 */

/** The share of its fire rate an arm has now: less at the limit of a core that does not lock. */
export function redlineRate(heat: Heat, settings: HeatSettings, redline: number | undefined) {
  return redline !== undefined && atLimit(heat, settings) ? redline : 1;
}

/** Whether a core that fires on at the limit is at it now: the stage lights it. */
export const atLimit = (heat: Heat, { capacity }: HeatSettings): boolean =>
  heat.value >= capacity - 1e-9;

/** The air round you where enemy bullets fly slower, while you run cool. Else null. */
export function stillAir({ player }: World, { heat, quirks }: MechStats): SlowField | null {
  const { stillAir: air } = quirks;
  const { weapon, x, y } = player;
  if (!air || isOverheated(weapon.heat) || weapon.heat.value >= air.below * heat.capacity) {
    return null;
  }
  return { x, y, radius: air.radius, pace: air.pace };
}

/**
 * Overheating bursts, whatever the heat came from. Run after the arms: a shot
 * bursts in its own step, and what heats the mech later in a step, as a saw's
 * bite does, in the next. Returns how many enemies it hurt.
 */
export function burstOnOverheat(world: World, stats: MechStats): number {
  const { player } = world;
  const { quirks } = stats;
  const { heat } = player.weapon;
  const { locks } = heat;
  heat.locks = false;
  if (!locks || !quirks.overheatBurst || isDown(player.armour)) return 0;
  return blastAt(world, player, quirks.overheatBurst, stats);
}

/** Whether an arm can fire a volley of three. One that marks has a volley for each mark, and no pattern to repeat. */
const repeats = (gun: GunSettings | null): boolean => gun?.patternId !== undefined && !gun.paint;

/**
 * A core that has run hot and then cools right down owes each arm that fires a
 * pattern a volley of three. Whatever takes the heat off will do, but not an
 * overheat: that is what easing off is there to beat. Run before the arms.
 */
export function snapHeat(world: World, stats: MechStats): void {
  const { frame, weapon } = world.player;
  const { heat, guns, quirks } = stats;
  const { snap } = quirks;
  if (!snap) {
    // Another core pays nothing for what this one was owed.
    frame.hot = false;
    for (const slot of GEAR_SLOTS) frame.triple[slot] = false;
    return;
  }
  const { value } = weapon.heat;
  if (isOverheated(weapon.heat)) frame.hot = false;
  else if (value > heat.floor && value >= snap.above * heat.capacity) frame.hot = true;
  if (!frame.hot || value > heat.floor + 1e-9) return;
  frame.hot = false;
  for (const slot of GEAR_SLOTS) frame.triple[slot] = repeats(guns[slot]);
  // With nothing but blades there is no volley to tell of.
  if (GEAR_SLOTS.some((slot) => frame.triple[slot]))
    showRing(world, world.player, world.tuning.gear.markRadius);
}

/**
 * How far a core that has run hot has cooled toward its volleys of three, from
 * 0 to 1, and 1 while any arm still owes one. Null when there is nothing to show,
 * as with no arm that could fire one.
 */
export function snapShare({ player }: World, { guns, heat, quirks }: MechStats): number | null {
  const { snap } = quirks;
  if (!snap) return null;
  if (GEAR_SLOTS.some((slot) => player.frame.triple[slot])) return 1;
  if (!player.frame.hot || !GEAR_SLOTS.some((slot) => repeats(guns[slot]))) return null;
  const from = Math.max(heat.floor + 1, snap.above * heat.capacity);
  return Math.min(1, Math.max(0, (from - player.weapon.heat.value) / (from - heat.floor)));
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
  const from = { x: player.prevX, y: player.prevY };
  sprayFrom(world, dashSpray.patternId, from, back, stats, damage);
}
