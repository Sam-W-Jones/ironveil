import * as z from 'zod';

/**
 * What only a coupling sets on a part (Phase 12): it and another that do
 * something together that neither says it does. couplings.json sets them, and
 * no part in parts.json has any.
 */

const px = z.number().positive();

/** On any arm that has what each needs. */
export const pairedArm = {
  /**
   * For a sweep: a shot of the `edged` arm goes off it as this pattern, each time
   * one is ready as it begins. The wave does `times` what that shot would, and
   * the sweep that throws it reaches `reach` times as far.
   */
  edge: z
    .strictObject({
      patternId: z.string().min(1),
      reach: z.number().min(1),
      times: z.number().positive(),
    })
    .optional(),
  /** For a gun: its shots go off the edge of your blade. */
  edged: z.boolean().optional(),
  /** For an arm that lobs: its shells land on what your drone shoots at. */
  calledIn: z.boolean().optional(),
  /** Where its beam crosses another like it, they do this many times their damage. */
  crosses: z.strictObject({ times: z.number().min(1), radius: px }).optional(),
  /** For an arm that spins up: venting your heat brings it to full speed at once. */
  spinsOnVent: z.boolean().optional(),
  /** For an arm with an echo: the echo comes from every place you have dashed from in this long. */
  echoesFromMs: px.optional(),
  /** It fires at whatever your hook has brought beside you, by itself, at once and for no heat. */
  greets: z.boolean().optional(),
  /** All that your head has taken in leaves with its next shot, over this wide an arc. */
  gathers: z.strictObject({ spreadDeg: z.number().positive().max(360) }).optional(),
};

/** On a swung weight. */
export const pairedBall = {
  /**
   * Your own speed goes into it, and stays there for a while: at `fullSpeed`, in
   * pixels a second, it swings and strikes this many times as fast and as hard.
   * Letting it go throws you after it, this far at most.
   */
  carries: z
    .strictObject({
      fullSpeed: px,
      harder: z.number().min(1),
      quicker: z.number().min(1),
      fadeMs: px,
      lunge: z.number().min(0),
    })
    .optional(),
};

/** On a pile driver. */
export const pairedPile = {
  /** Walls, cover and plates do not stop its blow. */
  hollow: z.boolean().optional(),
};

/** On a maul. */
export const pairedMaul = {
  /** What it staggers is frozen for so long, and the next hit on it does this much more and ends that. */
  frost: z.strictObject({ ms: px, shatters: z.int().min(1) }).optional(),
};

/** On an arm that throws a point that draws things in. */
export const pairedSink = {
  /** Your bursts in its reach are held too, this many of them, and go off so many times when it lets go. */
  bursts: z.strictObject({ holds: z.int().min(1), times: z.int().min(1) }).optional(),
};

/** On a back part that changes places. */
export const pairedExchange = {
  /** It changes you over with your own mech across the room, which takes the next hit within this long. */
  relief: z.strictObject({ coverMs: px }).optional(),
};

/** On a shield. */
export const pairedShield = {
  /** A strike of another arm with the shield up throws it, as this pattern. It comes back. */
  throws: z.strictObject({ patternId: z.string().min(1) }).optional(),
};
