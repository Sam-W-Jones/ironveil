import * as z from 'zod';

/**
 * What only a coupling sets on an arm (Phase 12): a part and another that do
 * something together that neither says it does. couplings.json sets them, and
 * no part in parts.json has any.
 */

const px = z.number().positive();

/** On any arm that has what each needs. */
export const pairedArm = {
  /**
   * For a sweep: a charged arm's charge goes into it, in place of that arm's
   * shot. It does the shot's damage as well as its own, over `reach` times its
   * reach, and a full charge leaves it as this pattern.
   */
  edge: z.strictObject({ patternId: z.string().min(1), reach: z.number().min(1) }).optional(),
  /** For an arm that lobs: its shells land on what your drone shoots at. */
  calledIn: z.boolean().optional(),
  /** Where its beam crosses another like it, they do this many times their damage. */
  crosses: z.strictObject({ times: z.number().min(1), radius: px }).optional(),
  /** For an arm that spins up: venting your heat brings it to full speed at once. */
  spinsOnVent: z.boolean().optional(),
  /** For an arm with an echo: the echo comes from every place you have dashed from in this long. */
  echoesFromMs: px.optional(),
};

/** On a shield. */
export const pairedShield = {
  /** A strike of another arm with the shield up throws it, as this pattern. It comes back. */
  throws: z.strictObject({ patternId: z.string().min(1) }).optional(),
};
