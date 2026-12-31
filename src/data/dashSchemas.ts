import * as z from 'zod';
import { MAX_SPRINGS } from '../sim/limits';

/**
 * What a dash may do besides carry you, added in Phase 12: fields of a pair of
 * legs' `dash`, in partSchemas.ts. Offline legs do none of it.
 */
export const dashAbilities = {
  /** It ends in a blow, wherever that is: it clears the enemy bullets near you, and hurts and throws back the enemies. */
  land: z
    .strictObject({
      /** How far from the mech's centre it reaches, in pixels. */
      radius: z.number().positive(),
      /** 0 hurts nothing. */
      damage: z.int().min(0),
      /** How far it throws them. A boss, and what never leaves its place, stays. */
      shove: z.number().min(0),
    })
    .optional(),
  /** It hurts each enemy the mech goes through, once. */
  ram: z
    .strictObject({
      damage: z.int().min(1),
      /** How many charges a dash that strikes anything wins back. */
      charges: z.int().min(0).default(0),
      /** Crates in the way break rather than stop it. */
      breaks: z.boolean().default(false),
    })
    .optional(),
  /** It leaves something behind: floor that burns enemies, or a mech of light that they aim at in your place. */
  leaves: z
    .discriminatedUnion('what', [
      z.strictObject({
        what: z.literal('fire'),
        /** Half the width of what burns, in pixels. */
        radius: z.number().positive(),
        ms: z.number().positive(),
        /** What each enemy in it loses each time... */
        damage: z.int().min(1),
        /** ...and how often. */
        everyMs: z.number().positive(),
      }),
      z.strictObject({ what: z.literal('decoy'), ms: z.number().positive() }),
      z.strictObject({
        what: z.literal('smoke'),
        /** The cloud, centred half way along the dash, so that both ends are in it. */
        radius: z.number().positive(),
        ms: z.number().positive(),
      }),
    ])
    .optional(),
  /** One dash marks where it began, and the next goes back there, through anything. See fold.ts. */
  folds: z.literal(true).optional(),
  /** How many times it springs off a wall or cover it runs into, as a new dash, which wins its charge back. */
  springs: z.int().min(1).max(MAX_SPRINGS).optional(),
  /** The share of the usual recharge that a charge won back by a spring or a ram takes. At once when left out. */
  backShare: z.number().positive().max(1).optional(),
  /**
   * The dash goes to where you aim, no farther than its distance and no nearer
   * than `least`, over cover: it needs `slips`. Give it an `invulnMs` as long as
   * its duration, and it is a jump that nothing reaches.
   */
  aimed: z.strictObject({ least: z.number().min(0) }).optional(),
  /** Holding dash as one ends keeps it going, at this share of its speed, and it costs this much heat a second. */
  skate: z
    .strictObject({ heatPerSecond: z.number().positive(), speedShare: z.number().positive() })
    .optional(),
};
