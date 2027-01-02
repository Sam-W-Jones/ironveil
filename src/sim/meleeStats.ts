import type { MeleeDefs } from '../data/meleeSchemas';
import type { GunSettings } from './gunSettings';

/** Whether an arm, from its data or its settings, strikes by itself: a blade, one of Phase 12's, or a hand that does it from afar. */
export const isMelee = (
  arm: MeleeDefs & { readonly sweep?: unknown; readonly hand?: unknown },
): boolean =>
  (arm.sweep ?? arm.hand ?? arm.ball ?? arm.saw ?? arm.pile ?? arm.hook ?? arm.maul) !== undefined;

/** An arm strikes at what is this far inside its reach: an enemy only just touched is worth waiting for. */
const EDGE = 8;

/**
 * How near an enemy has to be for a melee arm to strike at it by itself, or null
 * for one that stays on your trigger: a saw and a hook carry you along, so when
 * they do is yours to say. A hand of its own reaches everywhere, and strikes at
 * what is within `far`.
 */
export function strikesWithin(
  { sweep, ball, pile, maul, hand }: GunSettings,
  far: number,
): number | null {
  if (sweep) return sweep.radius - EDGE;
  if (ball) return ball.far + ball.radius - EDGE;
  if (pile) return pile.reach - EDGE;
  if (maul) return maul.range;
  return hand ? far : null;
}

/**
 * What is left of a melee arm that is offline: it swings, bites, strikes or
 * pulls as it did, for next to no damage, and has lost everything its upgrades gave it.
 * It throws and clears nothing.
 */
export function weakMelee({ ball, saw, pile, hook, maul }: MeleeDefs): MeleeDefs {
  return {
    ...(ball && {
      ball: {
        ...{ ...ball, damage: 1, fullDamage: 1, thrownDamage: 1 },
        ...{ weights: 1, breaks: false, burst: undefined },
      },
    }),
    ...(saw && {
      saw: { ...saw, damage: saw.damage / 2, times: 1, keepMs: undefined, wards: undefined },
    }),
    ...(pile && {
      pile: {
        ...{ ...pile, damage: 1, throws: 0, slamDamage: 0 },
        ...{ through: false, perHit: undefined },
      },
    }),
    ...(hook && { hook: { ...hook, damage: 1, sling: undefined, tether: undefined } }),
    ...(maul && {
      maul: { ...maul, damage: 1, shove: 0, again: undefined, frail: undefined },
    }),
  };
}
