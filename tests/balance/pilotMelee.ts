import type { MechStats } from '../../src/sim/build';
import { isMelee } from '../../src/sim/meleeStats';
import { isRushGrace } from '../../src/sim/rush';
import { GEAR_SLOTS } from '../../src/sim/slots';
import type { GunSettings } from '../../src/sim/weapon';
import type { World } from '../../src/sim/world';

/** How the pilot fights up close: how near it goes, when it holds the trigger, and when it rushes. */

/** How far from its centre an arm strikes, to the edge of what it hits. */
function reachOf({ sweep, ball, saw, pile, hook, maul }: GunSettings): number {
  if (sweep) return sweep.radius;
  if (ball) return ball.far;
  if (maul) return maul.range + maul.radius / 2;
  return saw?.reach ?? pile?.reach ?? (hook ? hook.range * 0.7 : 0);
}

/** Those that strike from the mech itself. A hand of its own goes to what it strikes, so it asks for no range. */
const meleeArms = (stats: MechStats): GunSettings[] =>
  GEAR_SLOTS.map((slot) => stats.guns[slot]).filter(
    (gun) => gun !== null && isMelee(gun) && !gun.hand,
  ) as GunSettings[];

/** The range a mech with melee arms likes, or null for one without: near enough for the shortest of them. */
export function meleeRange(stats: MechStats): { lo: number; hi: number } | null {
  const reaches = meleeArms(stats).map(reachOf);
  if (reaches.length === 0) return null;
  return { lo: 44, hi: Math.min(...reaches) + 4 };
}

/**
 * Whether to hold the trigger with `gap` pixels between the mech's centre and
 * the edge of what it goes for. A weight is swung from farther off, as it flies.
 */
export function meleeTrigger(stats: MechStats, gap: number): boolean {
  return meleeArms(stats).some((arm) => {
    if (arm.ball) return gap < arm.ball.throwRange - 20;
    return gap < reachOf(arm) + (arm.hook ? 120 : 14);
  });
}

/** Whether to press Q for a rush: at anything out of reach, or into its safety as a hit comes. */
export function rushWanted(world: World, stats: MechStats, bad: boolean): boolean {
  const { player, enemies } = world;
  return GEAR_SLOTS.some((slot) => {
    const { rush } = player.backs[slot];
    if (rush.ready === null || isRushGrace(rush, stats.backs[slot].rush)) return false;
    const near = Math.min(
      ...enemies.map((e) => Math.hypot(e.x - player.x, e.y - player.y) - e.def.radius),
    );
    return bad || near > 110;
  });
}
