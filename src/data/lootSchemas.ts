import * as z from 'zod';
import { TierSchema } from './partBase';

/**
 * The shape of loot.json: for each sector, what each source of parts pays.
 * schemas.ts passes these on. How a part is picked is in src/sim/loot.ts.
 */

/** Everything that pays parts in a run. */
export const LOOT_SOURCES = ['enemy', 'clear', 'elite', 'boss', 'bay'] as const;
export type LootSource = (typeof LOOT_SOURCES)[number];

/** What one source pays in one sector. */
export const LootOddsSchema = z
  .strictObject({
    /** The chance that it pays, each time it is asked. */
    chance: z.number().min(0).max(1),
    /** How likely each tier is, against the others: they need not add up to anything. */
    tiers: z.record(TierSchema, z.number().min(0)),
    /** The tier of the first part it pays, whatever the odds. For a boss, which pays several at once. */
    first: TierSchema.optional(),
  })
  .refine(({ tiers }) => Object.values(tiers).some((weight) => weight > 0), {
    path: ['tiers'],
    message: 'at least one tier needs a weight above 0',
  });
export type LootOdds = z.infer<typeof LootOddsSchema>;

/** One sector's loot. The file has one for every sector. */
export const LootDefSchema = z.strictObject({
  /** The sector's id, from sectors.json. */
  id: z.string().min(1),
  /** An ordinary enemy you kill. */
  enemy: LootOddsSchema,
  /** An ordinary fight you win. */
  clear: LootOddsSchema,
  /** An elite you kill. Winning an elite room pays from these odds too, for certain. */
  elite: LootOddsSchema,
  /** Each of the parts a boss drops: runTuning.ts says how many. */
  boss: LootOddsSchema,
  /** Each of the stands in a salvage bay. */
  bay: LootOddsSchema,
});
export type LootDef = z.infer<typeof LootDefSchema>;
