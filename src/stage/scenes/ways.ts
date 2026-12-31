import type { Actor, SceneDef } from '../../data/sceneSchemas';
import type { Point, Rect } from '../../data/schemas';
import type { Side } from '../../sim/map';
import { turnBetween } from '../footwork';
import { depthOf } from '../space';
import type { Before, Blocking } from './blocking';
import { clear, spotOf, within, type Place } from './sceneRoom';

/** Which way a scene runs in a room, and how much of its way there is room for. */

const RADIANS = Math.PI / 180;
/** How wide the way a mech slides along must be, on either side of its middle, in model units. */
export const SHOULDERS = 4;
/** How far the middle of a mech is from the wall it has its feet on, with its legs folded. */
const FOLDED = 4.6;
/** How far a boss that has no room behind it may come on from its place, and how far off you it stays, in model units. */
const ONWARD = 13;
const SHORT = 11;
/** One that begins lower than this could strike something. */
const LOW = 11;
/** Farther than any wall is. */
const FARTHEST = 400;
/** What a wall with a door in the way counts for: less than any fault. */
const WORSE = 0.3;
/** The wall behind a scene that runs along `yaw`, for each quarter of a turn. */
const BEHIND: readonly Side[] = ['north', 'west', 'south', 'east'];

/** One way a scene might run. */
export interface Way {
  /** As a model's own turn. */
  readonly forward: number;
  /** How far off the wall it goes by is, in model units, and how far to the scene's left it meets that. */
  readonly wall: number;
  readonly aside: number;
  /** What there is against it: 0 where it is as the scene would have it. */
  readonly worse: number;
}

/** Who a scene is about: a landing is about your mech, and the rest about the boss. */
export const leadOf = ({ kind }: SceneDef): Actor => (kind === 'landing' ? 'mech' : 'boss');

/** How far one reaches from its middle, in model units. */
export const bodyOf = ({ homes }: Place, who: Actor): number => homes[who]?.wide ?? SHOULDERS;

/** Whether a scene goes by one of the room's walls. */
export const byWall = ({ forward }: SceneDef): boolean => forward === 'wall' || forward === 'door';

/** What one try has to settle. */
export interface Try {
  readonly mirrored: boolean;
  /** How far it goes to one side of its usual way, from -1 to 1. */
  readonly swing: number;
  /** Which wall it takes, the best of them being 0, and whether the first two of those change places. */
  readonly nth: number;
  readonly swapped: boolean;
}

/** The way for one try. */
export function wayOf(scene: SceneDef, place: Place, { mirrored, swing, nth, swapped }: Try): Way {
  const { forward, vary } = scene;
  if (forward === 'wall' || forward === 'door') {
    const ways = BEHIND.map((_, i) => wallWay(scene, place, mirrored, i));
    const turned = (way: Way): number => Math.abs(turnBetween(place.yaw, way.forward));
    ways.sort((a, b) => a.worse - b.worse || turned(a) - turned(b) || a.wall - b.wall);
    const [best, next, ...rest] = ways;
    const kept = swapped && best && next?.worse === best.worse ? [next, best, ...rest] : ways;
    return kept[nth % 4] ?? { forward: place.yaw, wall: 1, aside: 0, worse: 0 };
  }
  const sign = mirrored ? -1 : 1;
  const yaw =
    typeof forward === 'number' ? place.yaw + sign * forward * RADIANS : between(place, forward);
  return { forward: yaw + swing * vary.forward * RADIANS, wall: 0, aside: 0, worse: 0 };
}

/**
 * The way straight off one wall. A mech meets that where there is something
 * to kick, a little to one side of a door, and a boss had better be against
 * one without.
 */
function wallWay(scene: SceneDef, place: Place, mirrored: boolean, i: number): Way {
  const forward = (i * Math.PI) / 2;
  const door = place.doors.find(({ side }) => side === BEHIND[i])?.rect;
  const lead = leadOf(scene);
  const wall = wallBehind(place, forward, lead);
  if (!door) return { forward, wall, aside: 0, worse: 0 };
  if (lead === 'boss') return { forward, wall, aside: 0, worse: WORSE };
  const { side } = towards(place, forward, middleOf(door));
  const half = Math.max(door.w, door.h) / 2 / place.unit + SHOULDERS;
  if (Math.abs(side) >= half) return { forward, wall, aside: 0, worse: 0 };
  return { forward, wall, aside: side + (mirrored ? -half : half), worse: WORSE };
}

/** How far one may go back until it stands against the wall there, in model units. */
const wallBehind = (place: Place, forward: number, who: Actor): number =>
  Math.max(
    1,
    clear(place, forward + Math.PI, FARTHEST, 0.5) - (who === 'mech' ? FOLDED : bodyOf(place, who)),
  );

const middleOf = ({ x, y, w, h }: Rect): Point => ({ x: x + w / 2, y: y + h / 2 });

/**
 * Where a boss stands across a door until the scene cuts to its own place, or
 * null where there is none for it, or your mech is still too near to it: it
 * then waits against the wall it goes by.
 */
export function beforeOf(scene: SceneDef, place: Place): Before | null {
  if (scene.forward !== 'door') return null;
  const until = scene.cast.boss?.path.find(({ ease }) => ease === 'jump')?.at ?? 1;
  const wide = bodyOf(place, 'boss');
  for (const { side, rect } of place.doors) {
    const forward = (BEHIND.indexOf(side) * Math.PI) / 2;
    const door = towards(place, forward, middleOf(rect));
    // The strip of floor before a door is not all of it: it has its back to the wall itself.
    const deep = Math.min(rect.w, rect.h) / 2 / place.unit;
    const reach = -door.ahead + deep - wide;
    const at = spotOf(place, forward, -reach, door.side);
    if (isFree(place, at, wide)) return { until, forward, reach, aside: door.side };
  }
  return null;
}

/** Whether a boss `wide` to its edge could stand there, clear of cover and of you. */
function isFree(place: Place, at: Point, wide: number): boolean {
  const { mech } = place.homes;
  const near = mech ? Math.hypot(mech.x - at.x, mech.y - at.y) / place.unit : Infinity;
  if (near < wide + bodyOf(place, 'mech') + 1) return false;
  return !within(place.cover, at.x, at.y, (wide - 1) * place.unit);
}

/** The way a scene runs at a time of it. */
export function wayAt(blocking: Blocking, time: number): Blocking {
  const { before } = blocking;
  return before && time < before.until ? { ...blocking, ...before } : blocking;
}

/** The way from the mark to your mech, or from the second of a pair to the mark. */
function between({ homes, x, y, yaw, space }: Place, who: 'mech' | 'second'): number {
  const other = homes[who];
  if (!other || Math.hypot(other.x - x, other.y - y) < 1) return yaw;
  const [dx, dz] = [other.x - x, depthOf(space, other.y) - depthOf(space, y)];
  return who === 'mech' ? Math.atan2(dx, dz) : Math.atan2(-dx, -dz);
}

/** Where a point of the room is from the mark, by the directions of `forward`, in model units. */
export function towards(
  { x, y, unit, space }: Place,
  forward: number,
  to: Point,
): { ahead: number; side: number } {
  const dx = (to.x - x) / unit;
  const dz = (depthOf(space, to.y) - depthOf(space, y)) / unit;
  const [sin, cos] = [Math.sin(forward), Math.cos(forward)];
  return { ahead: sin * dx + cos * dz, side: cos * dx - sin * dz };
}

/** Where an actor's place is from the mark, by the scene's own directions, in model units. */
export const homeOf = (
  place: Place,
  { forward }: Pick<Blocking, 'forward'>,
  who: Actor,
): { ahead: number; side: number } => towards(place, forward, place.homes[who] ?? place);

/** How far back the one a scene is about begins, near the floor, where it could strike something. */
const backOf = (scene: SceneDef): number =>
  Math.max(
    0,
    ...(scene.cast[leadOf(scene)]?.path ?? [])
      .filter(({ up }) => up < LOW)
      .map(({ ahead }) => -ahead),
  );

/**
 * How a scene's way ahead is counted. Your mech has all of its way, or
 * another is found, but a boss may have been fought up to a wall. An end then
 * begins there, and comes toward you by what it lacks, and never up to you.
 */
export function roomOf(
  scene: SceneDef,
  place: Place,
  { forward, wall, aside }: Way,
): Pick<Blocking, 'reach' | 'onward' | 'aside'> {
  if (byWall(scene)) return { reach: wall, onward: 0, aside };
  const back = backOf(scene);
  if (leadOf(scene) === 'mech' || back === 0) return { reach: 1, onward: 0, aside };
  const wide = bodyOf(place, 'boss');
  const run = clear(place, forward + Math.PI, back, wide) / back;
  if (scene.kind !== 'end' || scene.forward !== 'mech') return { reach: run, onward: 0, aside };
  const { ahead, side } = homeOf(place, { forward }, 'mech');
  const free = Math.min(Math.hypot(ahead, side) - wide - SHORT, clear(place, forward, back, wide));
  const onward = Math.max(0, Math.min((1 - run) * back, ONWARD, free));
  return { reach: run + onward / back, onward, aside };
}

/** Where a boss or a mech is on the scene's way ahead, from its place, in model units. */
export const goneOf = (
  { reach, onward }: Pick<Blocking, 'reach' | 'onward'>,
  ahead: number,
): number => ahead * reach + onward;

/** How far to the scene's left that is, for one that meets the wall to one side of its place. */
export const asideOf = (
  { aside, mirrored }: Pick<Blocking, 'aside' | 'mirrored'>,
  ahead: number,
): number => (mirrored ? aside : -aside) * ahead || 0;

/** How badly the way itself fits the room: 0 is well. */
export function wayFaults(scene: SceneDef, place: Place, tried: Blocking): number {
  const lead = leadOf(scene);
  if (byWall(scene)) {
    // A mech has to have something under its feet there.
    if (lead === 'mech') return atDoor(place, tried) ? 2 : 0;
    const at = spotOf(place, tried.forward, -tried.reach, tried.aside);
    return tried.before || isFree(place, at, bodyOf(place, lead)) ? 0 : 3;
  }
  if (lead === 'boss') return tried.reach < 0.9 ? 3 * (1 - tried.reach) : 0;
  const back = backOf(scene);
  const lack = back - clear(place, tried.forward + Math.PI, back, SHOULDERS);
  return lack > 0.5 ? 2 + lack : 0;
}

/** Whether a mech that kicks off a wall would have its feet in a doorway. */
export function atDoor(place: Place, { forward, reach, aside }: Blocking): boolean {
  const { x, y } = spotOf(place, forward, -reach - FOLDED, aside);
  const gap = (SHOULDERS - 1) * place.unit;
  return within(
    place.doors.map(({ rect }) => rect),
    x,
    y,
    gap,
  );
}
