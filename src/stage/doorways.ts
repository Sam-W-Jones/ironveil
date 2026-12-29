import type { Rect } from '../data/schemas';
import type { Arena } from '../sim/arena';
import type { Side } from '../sim/map';

/**
 * Doors do not cut the walls in the simulation, since nothing ever leaves
 * the floor. They do in the picture: here is where.
 */

/** The hole in the wall that a door stands in: as long as its strip of floor, right through the wall. */
export function doorwayOf({ floor, width, height }: Arena, side: Side, zone: Rect): Rect {
  switch (side) {
    case 'north':
      return { x: zone.x, y: 0, w: zone.w, h: floor.y };
    case 'south':
      return { x: zone.x, y: floor.y + floor.h, w: zone.w, h: height - floor.y - floor.h };
    case 'west':
      return { x: 0, y: zone.y, w: floor.x, h: zone.h };
    case 'east':
      return { x: floor.x + floor.w, y: zone.y, w: width - floor.x - floor.w, h: zone.h };
  }
}

/** Whether a door in this wall runs along x. */
export const runsAlongX = (side: Side): boolean => side === 'north' || side === 'south';

/** What is left of a wall once every hole that crosses it is cut out. */
export function cutWall(wall: Rect, holes: readonly Rect[]): Rect[] {
  let pieces = [wall];
  for (const hole of holes) {
    pieces = pieces.flatMap((piece) => {
      const x0 = Math.max(piece.x, hole.x);
      const x1 = Math.min(piece.x + piece.w, hole.x + hole.w);
      const y0 = Math.max(piece.y, hole.y);
      const y1 = Math.min(piece.y + piece.h, hole.y + hole.h);
      if (x0 >= x1 || y0 >= y1) return [piece];
      const right = piece.x + piece.w;
      const foot = piece.y + piece.h;
      return piece.w >= piece.h
        ? [
            { ...piece, w: x0 - piece.x },
            { ...piece, x: x1, w: right - x1 },
          ].filter(({ w }) => w > 0)
        : [
            { ...piece, h: y0 - piece.y },
            { ...piece, y: y1, h: foot - y1 },
          ].filter(({ h }) => h > 0);
    });
  }
  return pieces;
}
