import type { Point } from '../data/schemas';
import type { MechStats } from './build';
import { flare } from './gear';
import { headAs } from './worn';
import { gainScrap } from './works';
import type { World } from './world';

/**
 * The prospector's two upgrades. Grave goods: one kill in so many leaves scrap
 * where it fell, and you take it by walking over it. Assay: the first part you
 * strip in each room pays more.
 */

/** Scrap on the floor. */
export interface Heap extends Point {
  readonly scrap: number;
}

/** Counts the dead of a step, and leaves a heap for each that is due one. */
export function leaveHeaps(world: World, stats: MechStats): void {
  const { player, dead, floor } = world;
  const graves = headAs(stats, 'prospector')?.graves;
  if (!graves || !world.run) return;
  for (const { x, y, owner } of dead) {
    // One called in counts for nothing, or its caller could be farmed.
    if (owner !== null) continue;
    player.gear.graves += 1;
    if (player.gear.graves < graves.every) continue;
    player.gear.graves = 0;
    floor.heaps.push({ x, y, scrap: graves.scrap });
    flare(world, 'heap', { x, y });
  }
}

/** Takes up the heaps the mech walks over. */
export function takeHeaps(world: World): void {
  const { player, floor, tuning } = world;
  const { heaps } = floor;
  for (let i = heaps.length - 1; i >= 0; i--) {
    const heap = heaps[i];
    if (Math.hypot(heap.x - player.x, heap.y - player.y) > tuning.together.heapReach) continue;
    heaps.splice(i, 1);
    gainScrap(world, heap.scrap);
    flare(world, 'pickup', heap);
  }
}

const roomName = ({ run }: World): string | null => (run ? `${run.sector}/${run.roomId}` : null);

/** How many times its scrap the next part stripped here pays. */
export function assayOf(world: World, stats: Pick<MechStats, 'headPart'>): number {
  const times = headAs(stats, 'prospector')?.assay;
  return times === undefined || world.floor.assayed === roomName(world) ? 1 : times;
}

/** Notes that this room has paid it. */
export function spendAssay(world: World): void {
  world.floor.assayed = roomName(world);
  flare(world, 'assay', world.player);
}
