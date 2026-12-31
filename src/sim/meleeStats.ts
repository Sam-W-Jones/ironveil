import type { MeleeDefs } from '../data/meleeSchemas';

/** Whether an arm, from its data or its settings, strikes by itself: a blade, one of Phase 12's, or a hand that does it from afar. */
export const isMelee = (
  arm: MeleeDefs & { readonly sweep?: unknown; readonly hand?: unknown },
): boolean =>
  (arm.sweep ?? arm.hand ?? arm.ball ?? arm.saw ?? arm.pile ?? arm.hook ?? arm.maul) !== undefined;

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
      pile: { ...pile, throws: 0, slamDamage: 0, through: false, perHit: undefined },
    }),
    ...(hook && { hook: { ...hook, damage: 1, sling: undefined, tether: undefined } }),
    ...(maul && {
      maul: { ...maul, damage: 1, shove: 0, again: undefined, frail: undefined },
    }),
  };
}
