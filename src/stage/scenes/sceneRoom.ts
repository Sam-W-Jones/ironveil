import type { Actor, StanceKind } from '../../data/sceneSchemas';
import type { Rect } from '../../data/schemas';
import type { DoorZone } from '../../sim/doors';
import { depthOf, roomYOf, type Space } from '../space';

/** The room a scene is played in, as far as it has to fit there. */

/** What the scene has to fit into. Lengths are in room pixels. */
export interface Place {
  readonly space: Space;
  /** Room pixels to one model unit. */
  readonly unit: number;
  readonly floor: Rect;
  readonly cover: readonly Rect[];
  /** The strips of floor before its doors, and which walls those are in. */
  readonly doors: readonly Pick<DoorZone, 'side' | 'rect'>[];
  /** The mark: where the simulation has the mech, and the way it faces there, as a model's turn. */
  readonly x: number;
  readonly y: number;
  readonly yaw: number;
  /** Where each actor has its place, and how far it reaches from its middle, in model units. One that has none is at the mark. */
  readonly homes: Readonly<
    Partial<Record<Actor, { readonly x: number; readonly y: number; readonly wide?: number }>>
  >;
  /** Which hands have a gun in them. */
  readonly holds: Readonly<Record<'left' | 'right', boolean>>;
  /** Which have a blade or a shield, that no fist can be made round. */
  readonly full?: Readonly<Record<'left' | 'right', boolean>>;
  readonly stance: StanceKind;
  /** Whether what it holds is so long, or so tall, that some shots stand back for it. */
  readonly long?: boolean;
}

/** Cover is no higher than this, in model units: a camera that sees over it sees all there is behind. */
export const COVER_TOP = 7;

/** How far something `half` wide on either side can go from the mark the way of `yaw`, up to `most` model units. */
export function clear(place: Place, yaw: number, most: number, half: number): number {
  const step = 0.5;
  for (let far = 0; far <= most; far += step) {
    const at = spotOf(place, yaw, far, 0);
    if (blocked(place, at.x, at.y, half * place.unit)) return Math.max(0, far - step);
  }
  return most;
}

/** The room point `ahead` and `side` model units from the mark, along `yaw`. */
export function spotOf(
  { x, y, unit, space }: Place,
  yaw: number,
  ahead: number,
  side: number,
): { x: number; y: number } {
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const dx = (sin * ahead + cos * side) * unit;
  const dz = (cos * ahead - sin * side) * unit;
  return { x: x + dx, y: roomYOf(space, depthOf(space, y) + dz) };
}

/** Whether something round, `gap` pixels to its edge, is in a wall or on cover at (x, y). */
export function blocked({ floor, cover }: Place, x: number, y: number, gap: number): boolean {
  if (x < floor.x + gap || x > floor.x + floor.w - gap) return true;
  if (y < floor.y + gap || y > floor.y + floor.h - gap) return true;
  return within(cover, x, y, gap);
}

/** Whether a point is less than `gap` from any of these. */
export const within = (rects: readonly Rect[], x: number, y: number, gap: number): boolean =>
  rects.some(
    (block) =>
      x > block.x - gap &&
      x < block.x + block.w + gap &&
      y > block.y - gap &&
      y < block.y + block.h + gap,
  );
