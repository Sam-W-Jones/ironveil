import type { PartDef, Rect } from '../data/schemas';
import { offlineSlots, repairAll } from './armour';
import { fittedParts, mechStats } from './build';
import { lootOf, pays, pickFrom } from './loot';
import { STREAM, streamRng } from './rng';
import type { Run } from './runState';
import { placeOffer } from './salvage';
import type { World } from './world';

/**
 * The salvage bay (plan, Phase 3, decision 8): a room with no fight. Its
 * bench repairs every part and pip, once. Three parts lie on its stands, and
 * fitting one takes the others away (see fitSalvage in refit.ts).
 */

/**
 * Sets out the bay's three parts, the first time you enter it: each for a
 * different kind of slot, by the odds in loot.json, and none of them on your
 * mech. They come from a generator of their own, so for the same mech they
 * depend on the run's seed and sector alone.
 */
export function setOutOffers(world: World, run: Run): void {
  const { bay } = world.room;
  if (!bay) return;
  const { content, tuning, player } = world;
  const { build, armour } = player;
  const { luck } = mechStats(build, content, tuning, armour.offline);
  const rng = streamRng(run.seed, STREAM.offers, run.sector);
  const fitted = fittedParts(build, content.parts);
  const kinds = new Set<PartDef['slot']>();
  const suits = (part: PartDef) => !kinds.has(part.slot) && !fitted.includes(part);
  const offers: string[] = [];
  for (let i = 0; i < bay.stands.length; i++) {
    if (!pays(lootOf(world, run).bay, luck, rng)) continue;
    const id = pickFrom(world, run, 'bay', luck, { suits, rng });
    const part = id === null ? undefined : content.parts.get(id);
    if (!part) continue;
    kinds.add(part.slot);
    placeOffer(world.floor, part.id, bay.stands[offers.length]);
    offers.push(part.id);
  }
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
