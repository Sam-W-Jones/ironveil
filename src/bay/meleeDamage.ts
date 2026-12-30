import type { MeleeDefs } from '../data/meleeSchemas';

/** What the bay counts of a melee arm's own numbers. */

type Arm = MeleeDefs & {
  readonly fireRate: number;
  readonly charge?: { readonly fullMs: number; readonly fullDamage: number } | null;
};

/**
 * The damage one of Phase 12's melee arms does to one enemy a second, once it is
 * at its hardest, or null for any other arm. A driver counts full blows one after
 * another, and a hook the time its line takes over the whole of its range.
 */
export function meleeDps({ fireRate, charge, ...arm }: Arm): number | null {
  const { ball, saw, pile, hook, maul } = arm;
  if (ball) return fireRate * ball.weights * ball.fullDamage;
  if (saw) return fireRate * saw.damage * saw.times;
  // It is drawn back only once it has come to rest.
  if (pile) return charge ? charge.fullDamage / (charge.fullMs / 1000 + 1 / fireRate) : 0;
  if (hook) return hook.damage / (hook.range / hook.speed + hook.range / hook.pull + 1 / fireRate);
  if (maul) return fireRate * maul.damage;
  return null;
}

/** How far from the mech's centre one reaches, or undefined for any other arm. */
export const meleeReach = ({ ball, saw, pile, hook, maul }: MeleeDefs): number | undefined => {
  if (ball) return ball.far + ball.radius;
  if (maul) return maul.range + maul.radius;
  return saw?.reach ?? pile?.reach ?? hook?.range;
};
