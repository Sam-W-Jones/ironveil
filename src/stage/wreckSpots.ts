import type { Point } from '../data/schemas';
import type { World } from '../sim/world';

/** How far pieces keep from the walls and cover, and from where a part of the boss's lands, in pixels. */
const WALL_GAP = 16;
const PART_GAP = 26;

/**
 * Moves a spot where a piece would lie off the parts that a boss of this
 * `radius` leaves where it stood, the lift, cover and the walls, so that the
 * wreck never hides what you want or lies where you cannot tell it from cover.
 */
export function clearSpot(spot: Point, { x, y }: Point, radius: number, world: World): Point {
  const { arena, room, tuning } = world;
  const { bossDrops, liftRadius } = tuning.run;
  const rounds = Array.from({ length: bossDrops }, (_, i) => {
    const angle = (2 * Math.PI * i) / bossDrops;
    return { x: x + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius, gap: PART_GAP };
  });
  if (room.lift) rounds.push({ ...room.lift, gap: liftRadius });
  const clear = { x: spot.x, y: spot.y };
  // What moves it off one thing can move it onto another.
  for (let i = 0; i < 3; i++) {
    for (const round of rounds) {
      const [dx, dy] = [clear.x - round.x, clear.y - round.y];
      const off = Math.hypot(dx, dy);
      if (off >= round.gap) continue;
      clear.x = round.x + (off > 0 ? dx / off : 0) * round.gap;
      clear.y = round.y + (off > 0 ? dy / off : 1) * round.gap;
    }
    for (const block of arena.cover) {
      const [left, right] = [block.x - WALL_GAP, block.x + block.w + WALL_GAP];
      const [top, bottom] = [block.y - WALL_GAP, block.y + block.h + WALL_GAP];
      if (clear.x <= left || clear.x >= right || clear.y <= top || clear.y >= bottom) continue;
      const ways = [clear.x - left, right - clear.x, clear.y - top, bottom - clear.y];
      const least = ways.indexOf(Math.min(...ways));
      if (least < 2) clear.x = least === 0 ? left : right;
      else clear.y = least === 2 ? top : bottom;
    }
    clear.x = Math.min(arena.width - WALL_GAP, Math.max(WALL_GAP, clear.x));
    clear.y = Math.min(arena.height - WALL_GAP, Math.max(WALL_GAP, clear.y));
  }
  return clear;
}
