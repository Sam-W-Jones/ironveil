import { ContentError } from './checks';
import type { PartDef, PatternDef } from './schemas';

/**
 * Checks the patterns a core names in its `quirk`: each must be there, and be
 * one volley that does not lob, since nothing but the part fires it and there
 * is no emitter to carry on a pattern from one step to the next.
 */
export function checkQuirks(
  parts: ReadonlyMap<string, PartDef>,
  patterns: ReadonlyMap<string, PatternDef>,
): void {
  for (const part of parts.values()) {
    if (part.slot !== 'core' || !part.quirk) continue;
    const { dashSpray, shedPlate } = part.quirk;
    for (const id of [dashSpray?.patternId, shedPlate?.patternId]) {
      if (id === undefined) continue;
      const pattern = patterns.get(id);
      if (!pattern) throw new ContentError(`parts.json: ${part.id} uses unknown pattern "${id}"`);
      if (pattern.volleys !== 1 || pattern.lob) {
        throw new ContentError(
          `parts.json: ${part.id} fires "${id}", which must be one plain volley`,
        );
      }
    }
  }
}
