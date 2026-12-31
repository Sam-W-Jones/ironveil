import type { CoreQuirk, LegsQuirk } from '../data/quirkSchemas';
import type { Offline, PartOf } from './build';

/**
 * What the core and legs do besides their numbers (Phase 12: a part's `quirk`),
 * as one set. A core's and a pair of legs' never share a name. Offline, a part
 * does none of it. The abilities themselves are in heatQuirks.ts, hitQuirks.ts,
 * skate.ts, smoke.ts and standQuirks.ts.
 */
export type Quirks = CoreQuirk & LegsQuirk;

export const NO_QUIRKS: Quirks = {};

export const quirksOf = (core: PartOf<'core'>, legs: PartOf<'legs'>, offline: Offline): Quirks => ({
  ...(!offline.core && core.quirk),
  ...(!offline.legs && legs.quirk),
});
