import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Rect } from '../data/schemas';
import { ModelRandom } from '../models/random';
import type { Tuning } from '../config/tuning';
import { BLOCK_SCALE } from './blocks';
import type { CratePiece } from './crateForms';
import { depthOf, roomYOf, type Space } from './space';

/** One piece's way from where it broke off to where it lies. All of it goes by the time since, so it can be drawn in any order. */
export interface Flight {
  /** The way its middle goes, in kit units about the middle of the crate's foot. */
  readonly start: Vector3;
  readonly rest: Vector3;
  /** The turn that leaves it lying flat, and how it lay before. */
  readonly axis: Vector3;
  readonly angle: number;
  readonly before: Matrix4;
  /** How long it flies, in seconds, and how high it hops as it lands. */
  readonly seconds: number;
  readonly hop: number;
}

/** What a crate's pieces must land clear of: the floor's edge, and all that stands on it. */
export interface Ground {
  readonly floor: Rect;
  readonly solid: readonly Rect[];
}

/** The last of a flight is a hop and a slide: how long it takes, in seconds, and its share of the way. */
const HOP_TIME = 0.22;
const HOP_SHARE = 0.16;
/** How far from anything solid the middle of a long piece must stay, in pixels, so that little of it is under a block. */
const WIDE = 22;
/** How closely the way out is searched for something solid, in pixels. */
const SEARCH = 4;
const TAU = Math.PI * 2;

/** How long after breaking the last piece lies still. */
export const settledBy = (flights: readonly (Flight | null)[]): number =>
  Math.max(0, ...flights.map((flight) => (flight ? flight.seconds + HOP_TIME : 0)));

const middle = new Vector3();
const turned = new Quaternion();
const spin = new Matrix4();
const back = new Matrix4();

/** How far something `gap` across can go from (x, y) the way of `angle`, up to `most`, before it meets anything solid. */
export function roomFor(
  x: number,
  y: number,
  angle: number,
  most: number,
  gap: number,
  { floor, solid }: Ground,
): number {
  let clear = 0;
  for (let far = 0; far <= most; far += SEARCH) {
    const [px, py] = [x + Math.cos(angle) * far, y + Math.sin(angle) * far];
    const inside =
      px > floor.x + gap &&
      py > floor.y + gap &&
      px < floor.x + floor.w - gap &&
      py < floor.y + floor.h - gap;
    const meets = solid.some(
      (block) =>
        px > block.x - gap &&
        py > block.y - gap &&
        px < block.x + block.w + gap &&
        py < block.y + block.h + gap,
    );
    if (!inside || meets) break;
    clear = far;
  }
  return clear;
}

/** Works out how each piece of a crate flies when it breaks, from how its last step of damage had them. */
export function flightsOf(
  pieces: readonly CratePiece[],
  rect: Rect,
  seed: number,
  look: Tuning['crateLook'],
  space: Space,
  ground: Ground,
): (Flight | null)[] {
  const random = new ModelRandom(seed);
  random.next();
  const [cx, cy] = [rect.x + rect.w / 2, rect.y + rect.h / 2];
  const gravity = look.gravity / BLOCK_SCALE;
  return pieces.map((piece): Flight | null => {
    if (piece.inside) return null;
    const before = piece.poses[piece.poses.length - 1] ?? piece.poses[1] ?? new Matrix4();
    const start = piece.centre.clone().applyMatrix4(before);
    const half = piece.half.toArray();
    const [out, up] = [Math.hypot(start.x, start.z), start.y];
    const way =
      (out > 0.05 ? Math.atan2(start.z, start.x) : random.next() * TAU) +
      (random.next() - 0.5) * 1.5;
    // It lies on its broadest side, very nearly flat, turned any way.
    const thin = half.indexOf(Math.min(...half));
    middle.set(0, 0, 0).setComponent(thin, 1).transformDirection(before);
    if (middle.y < 0) middle.negate();
    const lie = new Vector3(
      (random.next() - 0.5) * 0.08,
      1,
      (random.next() - 0.5) * 0.08,
    ).normalize();
    turned.setFromUnitVectors(middle, lie);
    turned.premultiply(new Quaternion().setFromAxisAngle(lie, (random.next() - 0.5) * 2.4));
    const sin = Math.sqrt(Math.max(0, 1 - turned.w * turned.w));
    const axis =
      sin > 1e-3
        ? new Vector3(turned.x, turned.y, turned.z).divideScalar(sin)
        : new Vector3(0, 1, 0);
    const reach = Math.max(...half) * BLOCK_SCALE;
    const throwPx = look.throwPx * (0.35 + 0.65 * random.next());
    // Near the crate's own middle there is always room: nothing else can stand there.
    const [ox, oy] = [start.x * BLOCK_SCALE * 0.5, roomYOf(space, start.z * BLOCK_SCALE * 0.5)];
    const far = roomFor(cx + ox, cy + oy, way, throwPx, Math.min(reach, WIDE), ground);
    const rest = new Vector3(
      (ox + Math.cos(way) * far) / BLOCK_SCALE,
      half[thin] + 0.02 + random.next() * 0.02,
      depthOf(space, oy + Math.sin(way) * far) / BLOCK_SCALE,
    );
    const lift = (look.liftPx * (0.4 + 0.6 * random.next())) / BLOCK_SCALE;
    // Up by `lift`, then down to the floor.
    const seconds =
      Math.sqrt((2 * lift) / gravity) +
      Math.sqrt((2 * (lift + Math.max(0, up - rest.y))) / gravity);
    const tumble = half[thin] < 0.05 && random.next() > 0.6 ? TAU : 0;
    return {
      start,
      rest,
      axis,
      angle: 2 * Math.acos(Math.min(1, turned.w)) + tumble,
      before,
      seconds,
      hop: 0.04 + 0.1 * random.next(),
    };
  });
}

/** Where a piece is `t` seconds after its crate broke, about the middle of the crate's foot. */
export function flown(
  { start, rest, axis, angle, before, seconds, hop }: Flight,
  t: number,
  gravityPx: number,
  out: Matrix4,
): Matrix4 {
  const landed = t >= seconds;
  const u = landed ? Math.min(1, (t - seconds) / HOP_TIME) : 0;
  const gone = landed ? 1 - HOP_SHARE * (1 - u) ** 2 : ((1 - HOP_SHARE) * t) / seconds;
  middle.lerpVectors(start, rest, gone);
  if (landed) middle.y = rest.y + hop * 4 * u * (1 - u);
  else {
    const gravity = gravityPx / BLOCK_SCALE;
    const lift = (rest.y - start.y) / seconds + (gravity * seconds) / 2;
    middle.y = start.y + lift * t - (gravity * t * t) / 2;
  }
  return out
    .makeTranslation(middle.x, middle.y, middle.z)
    .multiply(spin.makeRotationAxis(axis, angle * gone))
    .multiply(back.makeTranslation(-start.x, -start.y, -start.z))
    .multiply(before);
}
