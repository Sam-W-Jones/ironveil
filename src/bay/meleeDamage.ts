import type { MeleeDefs } from '../data/meleeSchemas';

/** What the bay counts of a melee arm's own numbers. */

type Arm = MeleeDefs & { readonly fireRate: number };

/**
 * The damage one of Phase 12's melee arms does to one enemy a second, once it is
 * at its hardest, or null for any other arm. A hook counts the time its line takes
 * over the whole of its range.
 */
export function meleeDps({ fireRate, ...arm }: Arm): number | null {
  const { ball, saw, pile, hook, maul } = arm;
  if (ball) return fireRate * ball.weights * ball.fullDamage;
  if (saw) return fireRate * saw.damage * saw.times;
  if (pile) return fireRate * pile.damage;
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
