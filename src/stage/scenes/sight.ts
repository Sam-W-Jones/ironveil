import type { Actor, LookDef, SceneDef } from '../../data/sceneSchemas';
import type { Rect } from '../../data/schemas';
import type { Blocking } from './blocking';
import { blocked, COVER_TOP, spotOf, within, type Place } from './sceneRoom';

/** What stands between a scene's camera and what it shows. */

const RADIANS = Math.PI / 180;
/** How far off the walls and the crates a camera stays, in model units. */
const LENS_GAP = 1.5;
/** A camera less than this high would look along the top of a crate beside it. */
const CAMERA_TOP = 11;
/** How high a body is, for one that is looked at past it. */
const BODY_TOP = 10;
/** At how many points of the way from the camera it is looked at what is there. */
const STEPS = 14;
/** What a body in the way counts for, against a crate or a wall: a crate can be left out of the picture. */
const BODY = 3;

/** How a shot looks part of the way through it. */
export function midway(from: LookDef, to: Partial<LookDef> | undefined, share: number): LookDef {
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

/** Everyone who stays where the fight has them, or only turns there: a camera must not look through them at anyone else. */
export const bodiesBut = (
  { homes, unit }: Place,
  { cast }: SceneDef,
  ...seen: readonly (Actor | undefined)[]
): Rect[] =>
  Object.entries(homes).flatMap(([who, { x, y, wide }]) => {
    const goes = cast[who as Actor]?.path.some(
      ({ ahead, side, up, joined }) => ahead || side || up || joined,
    );
    if (seen.includes(who as Actor) || goes || !wide) return [];
    // The gap that is kept round everything is not added to a body as well.
    const half = Math.max(1, (wide - LENS_GAP) * unit);
    return [{ x: x - half, y: y - half, w: half * 2, h: half * 2 }];
  });

/** Where something is from its place, by the scene's own directions, in model units. */
export interface Offset {
  readonly ahead: number;
  readonly side: number;
  readonly up: number;
}

/**
 * How badly a camera sees an actor, whose feet are at `feet` from its `home`:
 * 0 where it stands inside the room with nothing between the two. A crate
 * that hides those would fill the foot of the picture. It goes along with
 * `follow` of that. `wide` is how far the actor itself reaches: a camera
 * within that would be inside it.
 */
export function hidden(
  place: Place,
  tried: Blocking,
  home: { ahead: number; side: number },
  look: LookDef,
  follow: number,
  feet: Offset,
  bodies: readonly Rect[],
  wide = 0,
): number {
  const eye = eyeOf(look, tried);
  const sign = tried.mirrored ? -1 : 1;
  const from = {
    ahead: eye.ahead + feet.ahead * follow,
    side: eye.side + sign * feet.side * follow,
    up: eye.up + feet.up * follow,
  };
  const [dx, dz] = [from.ahead - feet.ahead, from.side - sign * feet.side];
  if (Math.hypot(dx, dz) < wide + LENS_GAP && from.up < feet.up + BODY_TOP) return BODY;
  let worst = 0;
  for (let i = 0; i <= STEPS; i++) {
    // The last of the way is the mech itself.
    const share = (i / STEPS) * 0.85;
    const up = from.up + (feet.up + 1 - from.up) * share;
    const ahead = from.ahead + (feet.ahead - from.ahead) * share;
    const side = from.side + (sign * feet.side - from.side) * share;
    const at = spotOf(place, tried.forward, home.ahead + ahead, home.side + side);
    const gap = LENS_GAP * place.unit;
    if (up <= BODY_TOP && within(bodies, at.x, at.y, gap)) return BODY;
    if (up > (i === 0 ? CAMERA_TOP : COVER_TOP)) continue;
    if (blocked(place, at.x, at.y, gap)) worst = 1;
  }
  return worst;
}

/** Where a camera stands, by the scene's own directions, in model units from the place of who it looks at. */
export function eyeOf(
  { round, over, frame, lens, look }: LookDef,
  { mirrored, round: more }: Pick<Blocking, 'mirrored' | 'round'>,
): Offset {
  const far = frame / 2 / Math.tan((lens * RADIANS) / 2);
  const sign = mirrored ? -1 : 1;
  const [turn, rise] = [(sign * round + more) * RADIANS, over * RADIANS];
  return {
    ahead: look[2] + Math.cos(turn) * Math.cos(rise) * far,
    side: look[0] * sign + Math.sin(turn) * Math.cos(rise) * far,
    up: look[1] + Math.sin(rise) * far,
  };
}
