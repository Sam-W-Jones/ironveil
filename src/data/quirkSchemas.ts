import * as z from 'zod';

/**
 * What a core or a pair of legs may do besides its numbers (Phase 12: the
 * upgrades of cores and legs). Each is a field of a part's `quirk`, and what a
 * part with one does is in src/sim/quirks.ts. Offline, a part does none of it.
 */

/** A blow at the mech's own place: it clears enemy bullets, hurts and throws back. */
const BlastSchema = z.strictObject({
  /** Pixels from the mech's centre. */
  radius: z.number().positive(),
  /** 0 hurts nothing. */
  damage: z.int().min(0),
  /** How far it throws them. */
  shove: z.number().min(0),
});

/** What a core may do. */
export const CoreQuirkSchema = z.strictObject({
  /** Overheating bursts, then locks the arms as it always did. */
  overheatBurst: BlastSchema.optional(),
  /** At full heat the arms hit this much harder, and in proportion below: 0.8 is 80% more. */
  heatDamage: z.number().positive().optional(),
  /** Reaching the limit does not lock the arms: they fire at this share of their rate while it lasts. */
  redline: z.number().gt(0).lt(1).optional(),
  /** A dash throws off heat as a spray, behind you. It does nothing under `minShare` of the heat. */
  dashSpray: z
    .strictObject({
      patternId: z.string().min(1),
      /** The share of the loose heat it throws off. */
      shed: z.number().gt(0).max(1),
      minShare: z.number().min(0).max(1),
    })
    .optional(),
  /**
   * Letting go of the trigger over this share of the heat takes it all off, and
   * the next volley of each arm is three. Then it waits before it will again.
   */
  snap: z
    .strictObject({
      above: z.number().gt(0).lt(1),
      cooldownMs: z.number().min(0),
      /** How far apart the three volleys are at least, so that they can be told apart. */
      gapMs: z.number().positive(),
    })
    .optional(),
  /** While the heat is under `below` of its capacity, enemy bullets within `radius` fly at `pace` of their speed. */
  stillAir: z
    .strictObject({
      below: z.number().gt(0).max(1),
      radius: z.number().positive(),
      pace: z.number().gt(0).lt(1),
    })
    .optional(),
  /** Losing a pip throws its plate outward, as a volley of this pattern. */
  shedPlate: z.strictObject({ patternId: z.string().min(1) }).optional(),
  /** So many kills without being hit put back a pip. */
  rebuild: z.strictObject({ kills: z.int().min(1) }).optional(),
  /** A kill gives back every dash. */
  killDashes: z.boolean().optional(),
  /** Each near miss makes the arms hit this much harder, up to `most` of them, until something hits you. */
  wager: z.strictObject({ perMiss: z.number().positive(), most: z.int().min(1) }).optional(),
});
export type CoreQuirk = z.infer<typeof CoreQuirkSchema>;

/** What a pair of legs may do besides the dash, whose own abilities are in dashSchemas.ts. */
export const LegsQuirkSchema = z.strictObject({
  /** Standing still for `settleMs` makes the arms fire this many times as fast, until you move. */
  planted: z.strictObject({ settleMs: z.number().min(0), rate: z.number().gt(1) }).optional(),
  /** Every volley is fired behind you too. */
  turntable: z.boolean().optional(),
  /** Enemies this small or smaller, under the mech, are ground down and cannot hurt it by touch. */
  grinder: z
    .strictObject({
      maxRadius: z.number().positive(),
      damage: z.int().min(1),
      everyMs: z.number().positive(),
    })
    .optional(),
});
export type LegsQuirk = z.infer<typeof LegsQuirkSchema>;
