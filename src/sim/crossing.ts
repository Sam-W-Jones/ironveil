import type { Point } from '../data/schemas';
import type { MechStats } from './build';
import { isTarget } from './enemy';
import { harm } from './enemyHits';
import { hitScale } from './hitScale';
import { armMount } from './mounts';
import { GEAR_SLOTS, type GearSlot } from './slots';
import { reachOf } from './armed';
import type { World } from './world';

/** Cross-cut: where two beams cross, they burn hotter than the two of them do. */

/** Steps since a shot for which its beam is still there. */
const FRESH = 7;

interface Crossing {
  readonly at: Point;
  readonly slots: readonly [GearSlot, GearSlot];
  /** Where the two beams start. */
  readonly from: readonly [Point, Point];
}

/** The two arms whose beams cross now, and where, or null. */
export function crossing(
  { player, content, tuning }: Pick<World, 'player' | 'content' | 'tuning'>,
  stats: MechStats,
): Crossing | null {
  const slots = GEAR_SLOTS.filter((slot) => {
    const since = player.weapon.guns[slot].sinceShot;
    return stats.guns[slot]?.crosses !== undefined && since !== null && since < FRESH;
  });
  if (slots.length < 2) return null;
  const [one, two] = slots;
  const [a, b] = [one, two].map((slot) => ({
    ...armMount(player, slot, tuning.arms),
    angle: player.weapon.guns[slot].shotAngle,
    reach: reachOf(stats.guns[slot]!, content),
  }));
  const [ax, ay] = [Math.cos(a.angle), Math.sin(a.angle)];
  const [bx, by] = [Math.cos(b.angle), Math.sin(b.angle)];
  const turn = ax * by - ay * bx;
  if (Math.abs(turn) < 1e-6) return null;
  const along = ((b.x - a.x) * by - (b.y - a.y) * bx) / turn;
  const across = ((b.x - a.x) * ay - (b.y - a.y) * ax) / turn;
  if (along <= 0 || across <= 0 || along > a.reach || across > b.reach) return null;
  return { at: { x: a.x + ax * along, y: a.y + ay * along }, slots: [one, two], from: [a, b] };
}

/** Burns what stands where the beams cross, with every shot of the first of them. Returns the hits. */
export function burnCrossing(world: World, stats: MechStats): number {
  const { player, enemies, tuning, content } = world;
  const cross = crossing(world, stats);
  if (!cross || player.weapon.guns[cross.slots[0]].sinceShot !== 0) return 0;
  const { crosses } = stats.guns[cross.slots[0]]!;
  const both = cross.slots.reduce(
    (sum, slot) => sum + (content.patterns.get(stats.guns[slot]!.patternId ?? '')?.damage ?? 0),
    0,
  );
  // The beams do their own damage as they pass, so this is the rest of it.
  const rest = both * (crosses!.times - 1) * hitScale(player, stats);
  let hits = 0;
  for (const enemy of enemies) {
    const gap = Math.hypot(enemy.x - cross.at.x, enemy.y - cross.at.y) - enemy.def.radius;
    if (gap >= crosses!.radius || !isTarget(enemy, tuning.enemies)) continue;
    harm(enemy, rest, false, enemies);
    hits += 1;
  }
  return hits;
}
