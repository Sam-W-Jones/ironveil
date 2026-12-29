import type { Rect } from '../data/schemas';
import { offlineSlots, repairAll } from './armour';
import { SLOT_NAMES } from './build';
import { STREAM, streamRng } from './rng';
import type { Run } from './runState';
import { placeOffer, randomParts } from './salvage';
import type { World } from './world';

/**
 * The salvage bay (plan, Phase 3, decision 8): a room with no fight. Its
 * bench repairs every part and pip, once. Three parts lie on its stands, and
 * fitting one takes the others away (see fitSalvage in refit.ts).
 */

/**
 * Sets out the bay's three parts, the first time you enter it: different
 * parts, none of them on your mech. They come from a generator of their own,
 * so for the same mech they depend on the run's seed and sector alone.
 */
export function setOutOffers(world: World, run: Run): void {
  const { bay } = world.room;
  if (!bay) return;
  const { build } = world.player;
  const fitted = SLOT_NAMES.map((slot) => build[slot]);
  const rng = streamRng(run.seed, STREAM.offers, run.sector);
  const offers = randomParts(world.content, rng, bay.stands.length, (id) => !fitted.includes(id));
  offers.forEach((partId, i) => placeOffer(world.floor, partId, bay.stands[i]));
  run.rooms[run.roomId].offers = offers;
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
  if (armour.lost === 0 && offlineSlots(armour).length === 0) return Infinity;
  return distanceTo(arena.bench, player.x, player.y);
}

/** Repairs every part and pip, and uses the bench up. */
export function useBench(world: World, run: Run): void {
  repairAll(world.player.armour);
  run.rooms[run.roomId].benchUsed = true;
  world.tally.repairs += 1;
}

function distanceTo(block: Rect, x: number, y: number): number {
  const dx = Math.max(block.x - x, 0, x - block.x - block.w);
  const dy = Math.max(block.y - y, 0, y - block.y - block.h);
  return Math.hypot(dx, dy);
}
