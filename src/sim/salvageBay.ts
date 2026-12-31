import { plainId } from './madeParts';
import type { PartDef, Point, Rect } from '../data/schemas';
import { offlineSlots, repairAll } from './armour';
import { fittedParts, mechStats } from './build';
import { lootOf, pays, pickFrom } from './loot';
import { STREAM, streamRng, type Rng } from './rng';
import type { Run } from './runState';
import { placeOffer } from './salvage';
import { goesWithAny } from './together';
import type { World } from './world';

/**
 * The salvage bay (plan, Phase 3, decision 8): a room with no fight. Its
 * bench repairs every part and pip, once. Three parts lie on its stands, and
 * fitting one takes the others away (see fitSalvage in refit.ts).
 */

/** Where and how a set of offers is laid out: see layOffers. */
export interface OfferRules {
  /** Whose odds the parts come from. */
  readonly source: 'bay' | 'elite';
  readonly rng: Rng;
  /** How many places there are for an offer. */
  readonly places: number;
  /** Where the next offer goes, from 0. */
  readonly spot: (n: number) => Point;
  /** Whether each offer is certain. Otherwise the source's chance is rolled for each place. */
  readonly sure: boolean;
}

/**
 * Lays out parts to choose between, as a salvage bay's stands do: each for a
 * different kind of slot, by the source's odds, and none of them on your
 * mech, though a part you wear may be offered with a modifier it has not got.
 * No two are of the same plain part. Fitting one takes the others away (see
 * fitSalvage in refit.ts). The room remembers which. They come from the generator in `rules`, so for the
 * same mech they depend on the run's seed and sector alone.
 */
export function layOffers(world: World, run: Run, rules: OfferRules): void {
  const { content, tuning, player } = world;
  const { build, armour } = player;
  const { luck } = mechStats(build, content, tuning, armour.offline);
  const { source, rng, places, spot, sure } = rules;
  const worn = fittedParts(build, content.parts);
  const fitted = new Set(worn.map(({ id }) => id));
  // One of the places leans toward what goes with your build, and the seed says which.
  const leaning = (run.seed + run.sector) % Math.max(1, places);
  const toward = (part: PartDef): number =>
    goesWithAny(part, worn, content) ? tuning.together.lean : 1;
  const kinds = new Set<PartDef['slot']>();
  const offers: string[] = [];
  for (let i = 0; i < places; i++) {
    if (!sure && !pays(lootOf(world, run)[source], luck, rng)) continue;
    const bases = new Set(offers.map((offer) => plainId(content.parts.get(offer)!)));
    const suits = (part: PartDef) => !kinds.has(part.slot) && !bases.has(part.id);
    const leans = i === leaning ? toward : undefined;
    // A part you wear may come with a modifier it has not got. If all else fails, it may not come at all.
    const id =
      pickFrom(world, run, source, luck, { suits, leans, rng, avoid: fitted }) ??
      pickFrom(world, run, source, luck, {
        suits: (part) => suits(part) && !fitted.has(part.id),
        ...{ leans, rng },
      });
    const part = id === null ? undefined : content.parts.get(id);
    if (!part) continue;
    kinds.add(part.slot);
    placeOffer(world.floor, part.id, spot(offers.length));
    offers.push(part.id);
  }
  run.rooms[run.roomId].offers = offers;
}

/** Sets out the bay's three parts on its stands, the first time you enter it. */
export function setOutOffers(world: World, run: Run): void {
  const { bay } = world.room;
  if (!bay) return;
  layOffers(world, run, {
    source: 'bay',
    rng: streamRng(run.seed, STREAM.offers, run.sector),
    places: bay.stands.length,
    spot: (n) => bay.stands[n],
    sure: false,
  });
}

/**
 * How far the mech is from a bench that can still repair it, from its centre
 * to the bench's edge. Infinity where there is none, once it has been used,
 * or while nothing needs repair, so E never wastes it.
 */
export function benchDistance(world: World, run: Run): number {
  const { arena, player } = world;
  if (!arena.bench || run.rooms[run.roomId].benchUsed) return Infinity;
  const { armour } = player;
  const pips = world.threat.benchMendsPips && armour.lost > 0;
  if (!pips && offlineSlots(armour).length === 0) return Infinity;
  return distanceTo(arena.bench, player.x, player.y);
}

/** Repairs every part, and every pip too unless the threat level forbids it, and uses the bench up. */
export function useBench(world: World, run: Run): void {
  const { armour } = world.player;
  if (world.threat.benchMendsPips) repairAll(armour);
  else {
    // Parts come back, and the pips lost stay lost.
    const { lost, lastLost } = armour;
    repairAll(armour);
    armour.lost = lost;
    armour.lastLost = lastLost;
  }
  run.rooms[run.roomId].benchUsed = true;
  world.tally.repairs += 1;
}

function distanceTo(block: Rect, x: number, y: number): number {
  const dx = Math.max(block.x - x, 0, x - block.x - block.w);
  const dy = Math.max(block.y - y, 0, y - block.y - block.h);
  return Math.hypot(dx, dy);
}
