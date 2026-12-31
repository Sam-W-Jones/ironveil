import type { Rect } from '../../data/schemas';
import type { Actor, LookDef, SceneDef } from '../../data/sceneSchemas';
import { isHome } from '../../data/sceneContent';
import { turnBetween } from '../footwork';
import { depthOf } from '../space';
import { homeOf, shotsFor } from './besideShot';
import { blocked, clear, COVER_TOP, spotOf, within, type Place } from './sceneRoom';
import { createPathPoint, PATH_NUMBERS, sample } from './track';

export type { Place };

/**
 * Where a scene stands in a room, for one showing of it: the way it runs,
 * which side is which, and how far the camera has gone round. It is chosen
 * among a few tries, so that nothing goes through a crate and no crate
 * stands before the camera. Pure: the same numbers in give the same showing.
 */
export interface Blocking {
  /** Whether left and right are swapped. */
  readonly mirrored: boolean;
  /** The way the scene's forward points, about the vertical, as a model's own turn. */
  readonly forward: number;
  /** Added to where every shot stands, in degrees. */
  readonly round: number;
  /** What one of the scene's way ahead is, in model units: all of the way to the nearest wall for a scene that goes by one, and for any other 1, or less where a boss has no room to come from so far. */
  readonly reach: number;
  /** How far beyond its own place a boss without that room comes, to have some way to go, in model units. */
  readonly onward: number;
  /** How long this showing takes, against the scene's usual. */
  readonly pace: number;
}

/** How many ways a scene is tried before the best of them is taken. */
const TRIES = 40;
/** How much farther round the camera may go with each try that fails, in degrees. */
const WIDER = 2;
/** What each degree of that counts for with a boss, against a fault of a whole shot: a crate at the edge is better than another picture. */
const STRAY = 0.05;
/** What each block that has to be left out counts for: the room is best shown as it is. */
const LEFT_OUT = 1;
const RADIANS = Math.PI / 180;
/** How wide the way a mech slides along must be, on either side of its middle, in model units. */
const SHOULDERS = 4;
/** How far the middle of a mech is from the wall it has its feet on, with its legs folded. */
const FOLDED = 4.6;
/** How far a boss that has no room behind it may come on from its place, and how far off you it stays, in model units. */
const ONWARD = 13;
const SHORT = 11;
/** How far off the walls and the crates a camera stays, in model units. */
const LENS_GAP = 1.5;
/** At how many moments of a shot it is looked at whether something is in its way. */
const LOOKS = 24;
/** How high up the other one in a shot has to be seen from. */
const CHEST = 4;
/** A camera less than this high would look along the top of a crate beside it. */
const CAMERA_TOP = 11;

const point = createPathPoint();

/** `left` counts the blocks of cover a showing would have to leave out of its picture: one that need not is better. */
export function blockingOf(
  scene: SceneDef,
  place: Place,
  random: () => number,
  left: (tried: Blocking) => number = () => 0,
): Blocking {
  const pace = 1 + (random() * 2 - 1) * scene.vary.pace;
  const free = freeHand(scene, place);
  const first = random() < 0.5;
  let best: Blocking | null = null;
  let least = Infinity;
  // From the wall behind it if it can, and now and then from one beside it.
  const from = random() < 0.65 ? 0 : 1;
  for (let i = 0; i < TRIES; i++) {
    const swing = random() * 2 - 1;
    const round = (random() * 2 - 1) * (scene.vary.round + i * WIDER);
    // The hand that works is the one with no gun in it. Where that says nothing, either will do.
    const mirrored = free === null ? scene.vary.mirror && first !== i % 2 > 0 : free !== scene.hand;
    const way = wayOf(scene, place, mirrored, swing, from + Math.floor(i / 8));
    const { forward } = way;
    const tried = { mirrored, forward, round, ...roomOf(scene, place, way), pace };
    const fault = faults(scene, place, tried);
    const strayed = Math.max(0, Math.abs(round) - scene.vary.round);
    let cost = fault + (leadOf(scene) === 'boss' ? STRAY * strayed : 0);
    if (cost < least) cost += LEFT_OUT * left(tried);
    if (cost < least) [best, least] = [tried, cost];
    if (cost === 0) break;
  }
  return best ?? { mirrored: false, forward: place.yaw, round: 0, reach: 1, onward: 0, pace };
}

/** The one hand with no gun in it, or null if both or neither is free, or the scene does not care. */
function freeHand({ hand }: SceneDef, { holds }: Place): 'left' | 'right' | null {
  if (!hand || holds.left === holds.right) return null;
  return holds.left ? 'right' : 'left';
}

function wayOf(
  scene: SceneDef,
  place: Place,
  mirrored: boolean,
  swing: number,
  nth: number,
): { forward: number; wall: number } {
  const { forward, vary } = scene;
  if (forward !== 'wall') {
    const sign = mirrored ? -1 : 1;
    const yaw =
      typeof forward === 'number' ? place.yaw + sign * forward * RADIANS : between(place, forward);
    return { forward: yaw + swing * vary.forward * RADIANS, wall: 0 };
  }
  const walls = [0, 1, 2, 3].map((side) => {
    const yaw = (side * Math.PI) / 2;
    const gap = leadOf(scene) === 'mech' ? FOLDED : bodyOf(place, 'boss');
    return { forward: yaw, wall: Math.max(1, clear(place, yaw + Math.PI, 200, 0.5) - gap) };
  });
  const turned = (yaw: number): number => Math.abs(turnBetween(place.yaw, yaw));
  walls.sort((a, b) => turned(a.forward) - turned(b.forward) || a.wall - b.wall);
  return walls[nth % 4] ?? { forward: place.yaw, wall: 0 };
}

/** Who a scene is about: a landing is about your mech, and the rest about the boss. */
const leadOf = ({ kind }: SceneDef): Actor => (kind === 'landing' ? 'mech' : 'boss');

/** How far one reaches from its middle, in model units. */
const bodyOf = ({ homes }: Place, who: Actor): number => homes[who]?.wide ?? SHOULDERS;

/** The way from the mark to your mech, or from the second of a pair to the mark. */
function between({ homes, x, y, yaw, space }: Place, who: 'mech' | 'second'): number {
  const other = homes[who];
  if (!other || Math.hypot(other.x - x, other.y - y) < 1) return yaw;
  const [dx, dz] = [other.x - x, depthOf(space, other.y) - depthOf(space, y)];
  return who === 'mech' ? Math.atan2(dx, dz) : Math.atan2(-dx, -dz);
}

/** How far back the one a scene is about begins, near the floor, where it could strike something. */
const backOf = (scene: SceneDef): number =>
  Math.max(
    0,
    ...(scene.cast[leadOf(scene)]?.path ?? [])
      .filter(({ up }) => up < CAMERA_TOP)
      .map(({ ahead }) => -ahead),
  );

/**
 * How a scene's way ahead is counted. Your mech has all of its way, or
 * another is found, but a boss may have been fought up to a wall. An end then
 * begins there, and comes toward you by what it lacks, and never up to you.
 */
function roomOf(
  scene: SceneDef,
  place: Place,
  { forward, wall }: { forward: number; wall: number },
): Pick<Blocking, 'reach' | 'onward'> {
  if (scene.forward === 'wall') return { reach: wall, onward: 0 };
  const back = backOf(scene);
  if (leadOf(scene) === 'mech' || back === 0) return { reach: 1, onward: 0 };
  const wide = bodyOf(place, 'boss');
  const run = clear(place, forward + Math.PI, back, wide) / back;
  if (scene.kind !== 'end' || scene.forward !== 'mech') return { reach: run, onward: 0 };
  const { ahead, side } = homeOf(place, { forward }, 'mech');
  const free = Math.min(Math.hypot(ahead, side) - wide - SHORT, clear(place, forward, back, wide));
  const onward = Math.max(0, Math.min((1 - run) * back, ONWARD, free));
  return { reach: run + onward / back, onward };
}

/** Where a boss or a mech is on the scene's way ahead, from its place, in model units. */
export const goneOf = ({ reach, onward }: Blocking, ahead: number): number =>
  ahead * reach + onward;

/** How badly a showing fits the room: 0 is well. */
export function faults(scene: SceneDef, place: Place, tried: Blocking): number {
  let sum = 0;
  const free = scene.forward !== 'wall';
  if (free && leadOf(scene) === 'boss') {
    if (tried.reach < 0.9) sum += 3 * (1 - tried.reach);
  } else if (free) {
    const back = backOf(scene);
    const lack = back - clear(place, tried.forward + Math.PI, back, SHOULDERS);
    if (lack > 0.5) sum += 2 + lack;
  }
  const shots = shotsFor(scene, place, tried);
  shots.forEach((shot, i) => {
    if (isHome(shot)) return;
    const long = (shots[i + 1]?.at ?? 1) - shot.at;
    const path = scene.cast[shot.who]?.path ?? [];
    const home = homeOf(place, tried, shot.who);
    const others = bodiesBut(place, scene, shot.who, shot.beside);
    for (let k = 0; k <= LOOKS; k++) {
      const share = k / LOOKS;
      const { ahead, side, up, joined } = sample(path, PATH_NUMBERS, shot.at + long * share, point);
      const sign = tried.mirrored ? -1 : 1;
      const feet = {
        ahead: goneOf(tried, ahead) - home.ahead * joined,
        side: side - sign * home.side * joined,
        up,
      };
      const look = midway(shot.from, shot.to, share);
      const seen = (at: typeof feet): boolean =>
        sees(place, tried, home, look, shot.follow, at, others);
      if (!seen(feet)) sum += 1 / LOOKS;
      if (shot.beside) {
        const other = homeOf(place, tried, shot.beside);
        const [ahead, side] = [other.ahead - home.ahead, other.side - home.side];
        if (!seen({ ahead, side: side * sign, up: CHEST })) sum += 0.5 / LOOKS;
        // Nor may a crate fill the picture between the two of them.
        const [across, , along] = look.look;
        if (!seen({ ahead: along, side: across, up: CHEST })) sum += 0.5 / LOOKS;
      }
    }
  });
  return sum;
}

/** How a shot looks part of the way through it. */
function midway(from: LookDef, to: Partial<LookDef> | undefined, share: number): LookDef {
  const end = { ...from, ...to };
  const mix = (a: number, b: number): number => a + (b - a) * share;
  return {
    round: mix(from.round, end.round),
    over: mix(from.over, end.over),
    frame: mix(from.frame, end.frame),
    lens: mix(from.lens, end.lens),
    look: [0, 1, 2].map((i) => mix(from.look[i] ?? 0, end.look[i] ?? 0)) as LookDef['look'],
    tilt: 0,
  };
}

/** Everyone the scene leaves where the fight has them: a camera must not look through them at anyone else. */
const bodiesBut = (
  { homes, unit }: Place,
  { cast }: SceneDef,
  ...seen: readonly (Actor | undefined)[]
): Rect[] =>
  Object.entries(homes).flatMap(([each, { x, y, wide }]) => {
    if (seen.includes(each as Actor) || each in cast || !wide) return [];
    // The gap that is kept round everything is not added to a body as well.
    const half = Math.max(1, (wide - LENS_GAP) * unit);
    return [{ x: x - half, y: y - half, w: half * 2, h: half * 2 }];
  });

/**
 * Whether a camera stands inside the room, with nothing between it and an
 * actor, whose feet are at `feet` from its `home`: a crate that hides those
 * would fill the foot of the picture. It goes along with `follow` of that.
 */
function sees(
  place: Place,
  tried: Blocking,
  home: { ahead: number; side: number },
  look: LookDef,
  follow: number,
  feet: { ahead: number; side: number; up: number },
  bodies: readonly Rect[],
): boolean {
  const eye = eyeOf(look, tried);
  const sign = tried.mirrored ? -1 : 1;
  const from = {
    ahead: eye.ahead + feet.ahead * follow,
    side: eye.side + sign * feet.side * follow,
    up: eye.up + feet.up * follow,
  };
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    // The last of the way is the mech itself.
    const share = (i / steps) * 0.85;
    const up = from.up + (feet.up + 1 - from.up) * share;
    if (up > (i === 0 ? CAMERA_TOP : COVER_TOP)) continue;
    const ahead = from.ahead + (feet.ahead - from.ahead) * share;
    const side = from.side + (sign * feet.side - from.side) * share;
    const at = spotOf(place, tried.forward, home.ahead + ahead, home.side + side);
    const gap = LENS_GAP * place.unit;
    if (blocked(place, at.x, at.y, gap)) return false;
    if (within(bodies, at.x, at.y, gap)) return false;
  }
  return true;
}

/** Where a camera stands, by the scene's own directions, in model units from the place of who it looks at. */
export function eyeOf(
  { round, over, frame, lens, look }: LookDef,
  { mirrored, round: more }: Pick<Blocking, 'mirrored' | 'round'>,
): { ahead: number; side: number; up: number } {
  const far = frame / 2 / Math.tan((lens * RADIANS) / 2);
  const sign = mirrored ? -1 : 1;
  const [turn, rise] = [(sign * round + more) * RADIANS, over * RADIANS];
  return {
    ahead: look[2] + Math.cos(turn) * Math.cos(rise) * far,
    side: look[0] * sign + Math.sin(turn) * Math.cos(rise) * far,
    up: look[1] + Math.sin(rise) * far,
  };
}
