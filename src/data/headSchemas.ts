import * as z from 'zod';

/**
 * What the heads of Phase 12 have, and what the upgrades of the older ones add
 * to them. partSchemas.ts puts each together with what every head has.
 */

const ms = z.number().positive();
const px = z.number().positive();
/** Something a head does or does not do. */
const does = z.boolean().default(false);

/** Fields only an upgrade sets, for each of the older heads. */
export const headUpgrades = {
  scanner: {
    /** An enemy whose next shot shows takes this many times the damage. */
    weakSpot: z.number().min(1).optional(),
    /**
     * An enemy that loses this share of its health while its next shot shows
     * never fires it. A boss has so much more of it that it has a share of its own.
     */
    jams: z
      .strictObject({
        share: z.number().positive().max(1),
        bossShare: z.number().positive().max(1),
      })
      .optional(),
  },
  tracker: {
    /** Your bullets all follow the one enemy nearest to where you aim. */
    fixes: does,
    /** A bullet that has hit nothing turns round once, where it would have ended. */
    returns: does,
  },
  prospector: {
    /** The first part stripped in each room pays this many times its scrap. */
    assay: z.number().min(1).optional(),
    /** One kill in so many leaves this much scrap where it fell. */
    graves: z.strictObject({ every: z.int().min(1), scrap: z.int().min(1) }).optional(),
  },
  coolant: {
    /** Each kill stops the enemies this near it, for this long. Never a boss. */
    freeze: z.strictObject({ radius: px, ms }).optional(),
    /** After a kill, firing adds no heat for this long. */
    coldMs: ms.optional(),
  },
};

/** The heads that work with a kind of arm. */
export const familyHeads = {
  /** Beam arms aim themselves, while you hold the trigger. */
  laser: {
    behaviour: z.literal('laser'),
    /** How far they look for an enemy. None looks farther than it shoots. */
    range: px,
    /** Whoever is about to fire is picked before whoever is nearest. */
    coldRead: does,
    /** Each beam arm has a target of its own, while there are enough of them. */
    twoMinds: does,
  },
  /** Missiles and shells go for the last enemy another arm has hit. */
  director: {
    behaviour: z.literal('director'),
    /** How long an enemy stays marked after it was last hit. */
    markMs: ms,
    /** How far a missile may turn toward it, in degrees a second. */
    homing: z.number().positive(),
    /** A marked enemy's end passes the mark to whatever is nearest to it. */
    relay: does,
    /** What bursts within `within` of you clears the enemy bullets within `radius` of itself. */
    clears: z.strictObject({ within: px, radius: px }).optional(),
  },
  /** Melee arms strike by themselves. */
  near: {
    behaviour: z.literal('near'),
    /** Enemies this close to you show through cover. */
    seesPx: px,
    /** They strike at enemy bullets too. */
    reflex: does,
    /** What a strike has hit, your other arms aim at for this long, and fire. */
    followMs: ms.optional(),
  },
  /** The hotter you run, the larger your shots. */
  pyrometer: {
    behaviour: z.literal('pyrometer'),
    /** From the coolest to the hottest: the share of the heat bar each begins at, and what a shot then is. */
    steps: z
      .array(
        z.strictObject({
          at: z.number().min(0).max(1),
          /** How many times as large its bullets are, and how many times the damage they do. */
          size: z.number().min(1),
          damage: z.number().min(1),
          /** How many more enemies they go through. */
          pierce: z.int().min(0),
        }),
      )
      .min(1),
    /** A kill at the last step gives back a dash. */
    whiteHeat: does,
    /** Cooling right down, from this share or more, lets the heat out as a ring. */
    bloom: z
      .strictObject({ from: z.number().min(0).max(1), radius: px, damage: z.int().min(1) })
      .optional(),
  },
};
