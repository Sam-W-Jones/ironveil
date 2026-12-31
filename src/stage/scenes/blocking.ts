import type { Rect } from '../../data/schemas';
import type { Actor, LookDef, SceneDef, StanceKind } from '../../data/sceneSchemas';
import { isHome } from '../../data/sceneContent';
import { turnBetween } from '../footwork';
import { depthOf, roomYOf, type Space } from '../space';
import { createPathPoint, PATH_NUMBERS, sample } from './track';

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
  /** How far it is from the mark to where a mech has its feet on the nearest wall, in model units: for a scene that goes by one. */
  readonly wall: number;
  /** How long this showing takes, against the scene's usual. */
  readonly pace: number;
}

/** What the scene has to fit into. Lengths are in room pixels. */
export interface Place {
  readonly space: Space;
  /** Room pixels to one model unit. */
  readonly unit: number;
  readonly floor: Rect;
  readonly cover: readonly Rect[];
  /** The mark: where the simulation has the mech, and the way it faces there, as a model's turn. */
  readonly x: number;
  readonly y: number;
  readonly yaw: number;
  /** Where each actor has its place. One that has none is at the mark. */
  readonly homes: Readonly<Partial<Record<Actor, { readonly x: number; readonly y: number }>>>;
  /** Which hands have a gun in them. */
  readonly holds: Readonly<Record<'left' | 'right', boolean>>;
  readonly stance: StanceKind;
}

/** How many ways a scene is tried before the best of them is taken. */
const TRIES = 40;
/** How much farther round the camera may go with each try that fails, in degrees. */
const WIDER = 2;
const RADIANS = Math.PI / 180;
/** How wide the way a mech slides along must be, on either side of its middle, in model units. */
const SHOULDERS = 4;
/** How far the middle of a mech is from the wall it has its feet on, with its legs folded. */
const FOLDED = 4.6;
/** How far off the walls and the crates a camera stays, in model units. */
const LENS_GAP = 1.5;
/** At how many moments of a shot it is looked at whether something is in its way. */
const LOOKS = 24;
/** Cover is no higher than this, in model units: a camera that sees over it sees all there is behind. */
const COVER_TOP = 7;
/** A camera less than this high would look along the top of a crate beside it. */
const CAMERA_TOP = 11;

const point = createPathPoint();

export function blockingOf(scene: SceneDef, place: Place, random: () => number): Blocking {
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
    const { forward, wall } = wayOf(scene, place, mirrored, swing, from + Math.floor(i / 8));
    const tried = { mirrored, forward, round, wall, pace };
    const fault = faults(scene, place, tried);
    if (fault < least) [best, least] = [tried, fault];
    if (fault === 0) break;
  }
  return best ?? { mirrored: false, forward: place.yaw, round: 0, wall: 0, pace };
}

/** The one hand with no gun in it, or null if both or neither is free, or the scene does not care. */
function freeHand({ hand }: SceneDef, { holds }: Place): 'left' | 'right' | null {
  if (!hand || holds.left === holds.right) return null;
  return holds.left ? 'right' : 'left';
}

function wayOf(
  { forward, vary }: SceneDef,
  place: Place,
  mirrored: boolean,
  swing: number,
  nth: number,
): { forward: number; wall: number } {
  if (forward !== 'wall') {
    const sign = mirrored ? -1 : 1;
    const yaw = place.yaw + (sign * forward + swing * vary.forward) * RADIANS;
    return { forward: yaw, wall: 0 };
  }
  const walls = [0, 1, 2, 3].map((side) => {
    const yaw = (side * Math.PI) / 2;
    return { forward: yaw, wall: Math.max(1, clear(place, yaw + Math.PI, 200, 0.5) - FOLDED) };
  });
  const turned = (yaw: number): number => Math.abs(turnBetween(place.yaw, yaw));
  walls.sort((a, b) => turned(a.forward) - turned(b.forward) || a.wall - b.wall);
  return walls[nth % 4] ?? { forward: place.yaw, wall: 0 };
}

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
function blocked({ floor, cover }: Place, x: number, y: number, gap: number): boolean {
  if (x < floor.x + gap || x > floor.x + floor.w - gap) return true;
  if (y < floor.y + gap || y > floor.y + floor.h - gap) return true;
  return cover.some(
    (block) =>
      x > block.x - gap &&
      x < block.x + block.w + gap &&
      y > block.y - gap &&
      y < block.y + block.h + gap,
  );
}

/** How badly a showing fits the room: 0 is well. */
export function faults(scene: SceneDef, place: Place, tried: Blocking): number {
  let sum = 0;
  const path = scene.cast.mech?.path ?? [];
  if (scene.forward !== 'wall') {
    // Only what is near the floor can strike something.
    const low = path.filter(({ up }) => up < CAMERA_TOP);
    const back = Math.max(0, ...low.map(({ ahead }) => -ahead));
    const lack = back - clear(place, tried.forward + Math.PI, back, SHOULDERS);
    if (lack > 0.5) sum += 2 + lack;
  }
  const { shots } = scene;
  shots.forEach((shot, i) => {
    if (isHome(shot)) return;
    const long = (shots[i + 1]?.at ?? 1) - shot.at;
    const path = scene.cast[shot.who]?.path ?? [];
    const home = homeOf(place, tried, shot.who);
    for (let k = 0; k <= LOOKS; k++) {
      const share = k / LOOKS;
      const { ahead, side, up } = sample(path, PATH_NUMBERS, shot.at + long * share, point);
      const reach = scene.forward === 'wall' ? tried.wall : 1;
      const feet = { ahead: ahead * reach, side, up };
      const look = midway(shot.from, shot.to, share);
      if (!sees(place, tried, home, look, shot.follow, feet)) sum += 1 / LOOKS;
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

/** Where an actor's place is from the mark, by the scene's own directions, in model units. */
function homeOf(
  { x, y, homes, unit, space }: Place,
  { forward }: Blocking,
  who: Actor,
): { ahead: number; side: number } {
  const home = homes[who] ?? { x, y };
  const dx = (home.x - x) / unit;
  const dz = (depthOf(space, home.y) - depthOf(space, y)) / unit;
  const [sin, cos] = [Math.sin(forward), Math.cos(forward)];
  return { ahead: sin * dx + cos * dz, side: cos * dx - sin * dz };
}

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
    if (blocked(place, at.x, at.y, LENS_GAP * place.unit)) return false;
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
