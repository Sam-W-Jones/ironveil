import type { MechStats } from '../../src/sim/build';
import { ballShare } from '../../src/sim/ball';
import { isMelee } from '../../src/sim/meleeStats';
import { isRushGrace } from '../../src/sim/rush';
import { GEAR_SLOTS } from '../../src/sim/slots';
import { chargeShare, type GunSettings } from '../../src/sim/weapon';
import type { World } from '../../src/sim/world';

/** How the pilot fights up close: how near it goes, when it lets go of what it has drawn back, and when it rushes. */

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
 * the edge of what it goes for. What is drawn back is let go at full, once the
 * enemy is in reach.
 */
export function meleeTrigger(world: World, stats: MechStats, gap: number): boolean {
  const { guns } = world.player.weapon;
  for (const slot of GEAR_SLOTS) {
    const arm = stats.guns[slot];
    if (!arm) continue;
    if (arm.pile && gap <= arm.pile.reach - 4 && chargeShare(guns[slot], arm) >= 0.95) return false;
    if (arm.ball && !guns[slot].ball.thrown) {
      // Wound up and out of reach of the swing: it throws.
      const far = gap > arm.ball.far + 10 && gap < arm.ball.throwRange - 20;
      if (far && ballShare(guns[slot].ball, arm.ball) >= 0.9) return false;
    }
  }
  const long = Math.max(...meleeArms(stats).map(reachOf));
  const slow = meleeArms(stats).some(({ ball, pile, hook }) => ball ?? pile ?? hook);
  return gap < long + (slow ? 120 : 14);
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
