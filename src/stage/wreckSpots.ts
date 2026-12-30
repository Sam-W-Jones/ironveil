import type { Point } from '../data/schemas';
import type { World } from '../sim/world';

/** How far pieces keep from the walls and cover, in pixels. */
const WALL_GAP = 16;
/** Their edges keep out of the ring round each part that the boss leaves. This is the largest a piece counts as, or the heart of a boss would lie nowhere near where it fell. */
const MOST_REACH = 26;
/** The search for a clear spot: how far apart the rings of it are, how many spots on each, and how far it goes. */
const STEP = 6;
const TRIES = 16;
const FURTHEST = 240;

/**
 * The nearest spot to `goal` where a piece that reaches `reach` can lie off
 * the parts that a boss of this `radius` leaves where it stood, the lift,
 * cover and the walls: so a wreck never hides what you want, and none of it
 * looks like cover. Of two as near, it takes the one further from the boss.
 */
export function clearSpot(
  goal: Point,
  reach: number,
  boss: Point,
  radius: number,
  { arena, room, tuning }: World,
): Point {
  const { bossDrops, liftRadius } = tuning.run;
  const { ringRadius, looseRing } = tuning.salvage;
  const size = Math.min(MOST_REACH, reach);
  const rounds = Array.from({ length: bossDrops }, (_, i) => {
    const angle = (2 * Math.PI * i) / bossDrops;
    const at = { x: boss.x + Math.cos(angle) * radius, y: boss.y + Math.sin(angle) * radius };
    return { ...at, gap: ringRadius * looseRing + size };
  });
  if (room.lift) rounds.push({ ...room.lift, gap: liftRadius });
  const isClear = ({ x, y }: Point): boolean =>
    x >= WALL_GAP &&
    y >= WALL_GAP &&
    x <= arena.width - WALL_GAP &&
    y <= arena.height - WALL_GAP &&
    rounds.every((round) => Math.hypot(x - round.x, y - round.y) >= round.gap) &&
    arena.cover.every(
      (block) =>
        x <= block.x - WALL_GAP ||
        y <= block.y - WALL_GAP ||
        x >= block.x + block.w + WALL_GAP ||
        y >= block.y + block.h + WALL_GAP,
    );
  if (isClear(goal)) return goal;
  const out = Math.atan2(goal.y - boss.y, goal.x - boss.x);
  for (let away = STEP; away <= FURTHEST; away += STEP) {
    for (let i = 0; i < TRIES; i++) {
      // Outward first, then to either side in turn.
      const angle = out + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * 2 * Math.PI) / TRIES;
      const spot = { x: goal.x + Math.cos(angle) * away, y: goal.y + Math.sin(angle) * away };
      if (isClear(spot)) return spot;
    }
  }
  return goal;
}
