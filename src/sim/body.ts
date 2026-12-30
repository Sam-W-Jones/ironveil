import type { Rect } from '../data/schemas';
import type { Arena } from './arena';
import {
  isCircleInRect,
  keepCircleInRect,
  overlapDepth,
  overlaps,
  pushCircleOutOfRect,
  TOUCH_TOLERANCE,
  type Position,
} from './collision';
import { MAX_MOVE_PER_PASS } from './limits';

/**
 * Round bodies moving through the room: the player's mech and the enemies.
 * They slide along walls and cover and never pass through them.
 */

/**
 * Settling pushes the body out of one block at a time and gives up after this
 * many pushes. A body with room to fit settles in two or three. One that is
 * still pushing is being squeezed into a gap narrower than itself.
 */
const MAX_PUSHES = 16;

/**
 * Moves a round body by (dx, dy), sliding along walls and cover. Long moves
 * go in short passes, so the body can never jump into or through a block, and
 * it stops short of any gap it does not fit through.
 */
export function moveBody(
  pos: Position,
  dx: number,
  dy: number,
  radius: number,
  arena: Arena,
): void {
  // A pass shorter than the radius cannot carry the centre into a block the
  // body was clear of, so every push sends it back the way it came. Half the
  // radius leaves a margin. MAX_MOVE_PER_PASS, half the thinnest block,
  // covers a body with no radius.
  const perPass = radius > 0 ? Math.min(MAX_MOVE_PER_PASS, radius / 2) : MAX_MOVE_PER_PASS;
  const passes = Math.max(1, Math.ceil(Math.hypot(dx, dy) / perPass));
  let fitted = bodyFits(pos, radius, arena);
  for (let i = 0; i < passes; i++) {
    const fromX = pos.x;
    const fromY = pos.y;
    pos.x += dx / passes;
    pos.y += dy / passes;
    const settled = settleBody(pos, radius, arena);
    if (fitted && !settled) {
      // There is no room for the body where this pass was taking it, such as
      // between two blocks closer together than its width. It stays put.
      pos.x = fromX;
      pos.y = fromY;
      return;
    }
    fitted = settled;
  }
}

/** Whether the body is on the floor and clear of all cover. */
export function bodyFits(pos: Position, radius: number, arena: Arena): boolean {
  return (
    isCircleInRect(pos, radius, arena.floor) &&
    !arena.cover.some((block) => overlaps(pos, radius, block))
  );
}

/**
 * Keeps the body on the floor and pushes it out of cover, deepest block
 * first, until it fits. Deepest first means a flat face made of two touching
 * blocks pushes like one face. This also runs when the body stands still, so
 * a block moved onto it in the debug panel, or a room made smaller, pushes it
 * clear. Fliers use it to find the open floor beside cover, too. Returns
 * whether the body fits.
 */
export function settleBody(pos: Position, radius: number, arena: Arena): boolean {
  for (let push = 0; push < MAX_PUSHES; push++) {
    keepCircleInRect(pos, radius, arena.floor);
    let deepest: Rect | null = null;
    let depth = TOUCH_TOLERANCE;
    for (const block of arena.cover) {
      const blockDepth = overlapDepth(pos, radius, block);
      if (blockDepth > depth) {
        deepest = block;
        depth = blockDepth;
      }
    }
    if (!deepest) return true;
    if (depth >= radius) leaveBlock(pos, radius, deepest, arena);
    else pushCircleOutOfRect(pos, radius, deepest);
  }
  keepCircleInRect(pos, radius, arena.floor);
  return bodyFits(pos, radius, arena);
}

/**
 * Moves a body whose centre is inside a block out of the nearest side where it
 * fits. Only a debug-panel edit can put it there, such as a block moved onto
 * it beside a wall. If no side has room, it takes the nearest side on the
 * floor, and failing that the nearest side.
 */
function leaveBlock(pos: Position, radius: number, block: Rect, arena: Arena): void {
  const exits: [Position, Position, Position, Position] = [
    { x: block.x - radius, y: pos.y },
    { x: block.x + block.w + radius, y: pos.y },
    { x: pos.x, y: block.y - radius },
    { x: pos.x, y: block.y + block.h + radius },
  ];
  const away = (exit: Position): number => Math.abs(exit.x - pos.x) + Math.abs(exit.y - pos.y);
  exits.sort((a, b) => away(a) - away(b));
  const exit =
    exits.find((place) => bodyFits(place, radius, arena)) ??
    exits.find((place) => isCircleInRect(place, radius, arena.floor)) ??
    exits[0];
  pos.x = exit.x;
  pos.y = exit.y;
}
