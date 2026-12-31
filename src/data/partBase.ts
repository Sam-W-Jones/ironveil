import * as z from 'zod';
import { DRESS_IDS } from './modelIds';

/** What parts of every kind have. partSchemas.ts says where each kind is. */

/** Where a part comes from (design: four tiers), from the lowest up. Veil-touched parts are the last. */
export const TierSchema = z.enum(['civil', 'military', 'prototype', 'veil']);
export type Tier = z.infer<typeof TierSchema>;

/** The most exposure one part may add. */
const MAX_EXPOSURE = 4;

/** What every part has, whatever its slot (the handover's PartDef). */
export const partBase = {
  id: z.string().min(1),
  name: z.string().min(1),
  tier: TierSchema,
  /** One plain line on what the part does, for the refit screen, and nothing on why. */
  description: z.string().min(1),
  /** Standing heat: the heat never cools below every fitted part's load added up. */
  heatLoad: z.number().min(0),
  /**
   * Added in Phase 5: how much the part adds to the build's exposure, which
   * mixes phantoms into enemy fire (see src/sim/phantoms.ts). Every part of
   * the veil tier adds some, and no other part does.
   */
  exposure: z.int().min(0).max(MAX_EXPOSURE).default(0),
  /**
   * Added in Phase 12: a part of the veil tier that changes what kind of
   * machine you are. `strangeShare` in src/config/partTuning.ts says how much
   * rarer it is than the rest of the tier.
   */
  strange: z.boolean().optional(),
  /** Added in Phase 12: what a report on it says, in the codex once the part has been fitted. A plain observation, with no reason given. */
  note: z.string().min(1).optional(),
  /**
   * Added in Phase 10: the modifier a part was made with, from mods.json, and
   * the plain part it was made from. In Phase 12: the upgrade, from
   * src/data/upgrades. Only the making sets them: no part in parts.json has any.
   */
  mod: z.string().min(1).optional(),
  upgrade: z.string().min(1).optional(),
  base: z.string().min(1).optional(),
};

/** Power a part other than the core draws. The core supplies it: see budget.ts. */
export const powerDraw = z.number().min(0);
/** What a part above the legs weighs. The legs carry it. */
export const weight = z.number().min(0);
/** What a part wears over its frame, if anything: see src/models/dress.ts. */
export const dress = z.enum(DRESS_IDS).optional();
