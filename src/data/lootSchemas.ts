import * as z from 'zod';
import { TierSchema } from './partBase';

/**
 * The shape of loot.json: for each sector, what each source of parts pays.
 * schemas.ts passes these on. How a part is picked is in src/sim/loot.ts.
 */

/** Everything that pays parts in a run. */
export const LOOT_SOURCES = ['enemy', 'clear', 'elite', 'boss', 'bay'] as const;
export type LootSource = (typeof LOOT_SOURCES)[number];

const TiersSchema = z.record(TierSchema, z.number().min(0));
const hasTier = ({ tiers }: { tiers: Record<string, number> }): boolean =>
  Object.values(tiers).some((weight) => weight > 0);
const NEEDS_TIER = { path: ['tiers'], message: 'at least one tier needs a weight above 0' };

/** What a source that always pays pays: only its tiers, since there is no chance to roll. */
export const LootTiersSchema = z
  .strictObject({
    /** How likely each tier is, against the others: they need not add up to anything. */
    tiers: TiersSchema,
    /** The tier of the first part it pays, whatever the odds. */
    first: TierSchema.optional(),
  })
  .refine(hasTier, NEEDS_TIER);
export type LootTiers = z.infer<typeof LootTiersSchema>;

/** What one source pays in one sector. */
export const LootOddsSchema = z
  .strictObject({
    /** The chance that it pays, each time it is asked. */
    chance: z.number().min(0).max(1),
    /** How likely each tier is, against the others: they need not add up to anything. */
    tiers: TiersSchema,
    /** The tier of the first part it pays, whatever the odds. For a boss, which pays several at once. */
    first: TierSchema.optional(),
  })
  .refine(hasTier, NEEDS_TIER);
export type LootOdds = z.infer<typeof LootOddsSchema>;

/** One sector's loot. The file has one for every sector. */
export const LootDefSchema = z.strictObject({
  /** The sector's id, from sectors.json. */
  id: z.string().min(1),
  /** An ordinary enemy you kill. */
  enemy: LootOddsSchema,
  /** The tiers a plain fight's prize pays its parts from. It always pays, so there is no chance. */
  clear: LootTiersSchema,
  /** An elite you kill. Winning an elite room pays two parts from these tiers, for certain. */
  elite: LootOddsSchema,
  /** Each of the parts a boss drops: runTuning.ts says how many. */
  boss: LootOddsSchema,
  /** Each of the stands in a salvage bay. */
  bay: LootOddsSchema,
});
export type LootDef = z.infer<typeof LootDefSchema>;
