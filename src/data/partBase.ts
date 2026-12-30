import * as z from 'zod';

/** What parts of every kind have. The kinds are in partSchemas.ts, but for arms, in armSchemas.ts. */

/**
 * Where a part comes from (design: four tiers). Veil-touched parts arrive in
 * Phase 5, so 'veil' is refused for now, as phantom bullets were in Phase 1.
 */
export const TierSchema = z.enum(['civil', 'military', 'prototype']);
export type Tier = z.infer<typeof TierSchema>;

/** What every part has, whatever its slot (the handover's PartDef). */
export const partBase = {
  id: z.string().min(1),
  name: z.string().min(1),
  tier: TierSchema,
  /** One plain line on what the part does, for the refit screen. No lore until Phase 5. */
  description: z.string().min(1),
  /** Standing heat: the heat never cools below every fitted part's load added up. */
  heatLoad: z.number().min(0),
};

/** Power a part other than the core draws. The core supplies it: see budget.ts. */
export const powerDraw = z.number().min(0);
/** What a part above the legs weighs. The legs carry it. */
export const weight = z.number().min(0);
