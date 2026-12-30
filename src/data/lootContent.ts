import * as z from 'zod';
import { ContentError, indexById } from './checks';
import {
  LOOT_SOURCES,
  LootDefSchema,
  type LootDef,
  type PartDef,
  type SectorDef,
  type Tier,
} from './schemas';

/** Checks loot.json: every sector has its loot, and every tier it may pay has a part to pay with. */
export function parseLoot(
  file: unknown,
  sectors: readonly SectorDef[],
  parts: ReadonlyMap<string, PartDef>,
): ReadonlyMap<string, LootDef> {
  const loot = indexById('loot.json', z.array(LootDefSchema), file);
  for (const { id } of sectors) {
    if (!loot.has(id)) throw new ContentError(`loot.json: no loot for sector "${id}"`);
  }
  const filled = new Set([...parts.values()].map(({ tier }) => tier));
  for (const def of loot.values()) {
    if (!sectors.some(({ id }) => id === def.id)) {
      throw new ContentError(`loot.json: loot for unknown sector "${def.id}"`);
    }
    for (const source of LOOT_SOURCES) {
      const { tiers, first } = def[source];
      const paid = (Object.keys(tiers) as Tier[]).filter((tier) => tiers[tier] > 0);
      if (first) paid.push(first);
      const empty = paid.find((tier) => !filled.has(tier));
      if (empty) {
        throw new ContentError(
          `loot.json: ${def.id}.${source} pays "${empty}" parts, but there are none`,
        );
      }
    }
  }
  return loot;
}
