import * as z from 'zod';
import { TierSchema } from './partBase';

/**
 * The shape of mods.json (Phase 10): modifiers that parseContent makes whole
 * parts from. A modified part is an ordinary part in every way, so the
 * simulation reads it like any other. src/data/mods.ts does the making.
 */

/** The numbers a modifier may change, each on the kind of part that has it. */
export const MOD_STATS = [
  /** An arm: the heat each shot adds. */
  'heatPerShot',
  /** Any part but legs: what it weighs. */
  'weight',
  /** Any part but a core: the power it draws. */
  'powerDraw',
  /** Any part: its standing heat. */
  'heatLoad',
  /** A gun: bullets a volley. `row`, `pace` and `heat` say how that goes with the rest of the gun. */
  'bullets',
  /** A gun: enemies each bullet goes through. */
  'pierce',
  /** A gun: degrees a second its bullets turn toward enemies. */
  'homing',
  /** A gun: how fast its bullets fly. */
  'bulletSpeed',
  /** A back part with a recharge: how long it takes. */
  'recharge',
  /** Legs: how long a dash charge takes to come back. */
  'dashRecharge',
  /** Legs: dashes held ready. */
  'dashCharges',
  /** A core: armour pips. */
  'pips',
] as const;
export type ModStat = (typeof MOD_STATS)[number];

/** One change: a number added, or a number multiplied by. */
export const ModEffectSchema = z
  .strictObject({
    stat: z.enum(MOD_STATS),
    add: z.number().optional(),
    mul: z.number().positive().optional(),
    /**
     * For `bullets` only: when the bullets would fly over one another, they
     * go side by side in a row this wide, in pixels, all the same way.
     */
    row: z.number().positive().optional(),
    /**
     * For `bullets` only: the bullets a second the gun fires come to this many
     * times what they were. The fire rate (the damage of an arm that fires beams) is set to
     * suit, so that a gun with more bullets a volley fires its volleys less often.
     */
    pace: z.number().positive().optional(),
    /** For `bullets` only: the heat a second the gun adds comes to this many times what it was. */
    heat: z.number().positive().optional(),
    /** Parts with nothing for this to change are passed over, where otherwise that is an error. */
    optional: z.boolean().default(false),
  })
  .refine((effect) => (effect.add === undefined) !== (effect.mul === undefined), {
    message: 'an effect has one of add and mul',
  })
  .refine(
    (effect) =>
      effect.stat === 'bullets' ||
      (effect.row === undefined && effect.pace === undefined && effect.heat === undefined),
    { path: ['stat'], message: 'only bullets have a row, a pace and a heat' },
  );
export type ModEffect = z.infer<typeof ModEffectSchema>;

/** What a part needs to have for the modifier to mean anything on it. */
export const ModNeedsSchema = z.enum([
  /** A gun: an arm that fires a pattern. */
  'gun',
  /** An arm that adds heat when it fires. */
  'heat',
  /** A back part with a recharge. */
  'recharge',
]);

/** The tiers that may have a modifier: civil parts are plain, and Veil-touched parts are as they are. */
const ModTierSchema = TierSchema.extract(['military', 'prototype']);

export const ModDefSchema = z.strictObject({
  /** One lower-case word: it ends the id of every part made with it. */
  id: z.string().regex(/^[a-z]+$/),
  /** One word that goes before the part's name. */
  name: z.string().regex(/^[A-Z][a-z]+$/),
  /** What it does, in a short line the bay and the codex show. Its numbers must be true of the effects. */
  line: z.string().min(1),
  /** The kinds of part it is made for. */
  slots: z.array(z.enum(['core', 'legs', 'arm', 'head', 'back'])).min(1),
  needs: ModNeedsSchema.optional(),
  /** The tiers it is made for. */
  tiers: z.array(ModTierSchema).min(1).default(['military', 'prototype']),
  effects: z.array(ModEffectSchema).min(1),
  /** Parts it is not made for, though they suit it, and why. */
  skip: z.array(z.strictObject({ part: z.string().min(1), why: z.string().min(1) })).default([]),
});
export type ModDef = z.infer<typeof ModDefSchema>;
