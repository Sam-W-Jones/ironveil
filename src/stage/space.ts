/**
 * Where a point of the simulation is in the 3D picture. This is the only
 * place that maps one to the other.
 *
 * The simulation is flat: x runs right and y runs down the screen, in
 * pixels. The 3D stage has the floor at height 0 and y up. Its camera is
 * orthographic and tilted, so it sees the fronts of things, which would
 * squash the room along y. The room is therefore stretched along z by
 * exactly as much as the tilt squashes it, and the two cancel out.
 *
 * What cancels is true at one height only: the bullets' plane, at a mech's
 * chest. A point there lands on the same pixel as Phaser draws it, whatever
 * the tilt, so a bullet and the mech it hits always agree. Anything lower,
 * such as the floor, appears further down the screen, and anything higher
 * further up.
 */
export interface Space {
  /** How far the camera leans from straight down, in radians. */
  readonly tilt: number;
  /** The height of the bullets' plane over the floor, in pixels. */
  readonly plane: number;
}

/** A place on the stage: x right, y up from the floor, z toward the bottom of the screen. */
export interface StagePoint {
  x: number;
  y: number;
  z: number;
}

/** What part of the room the view shows: its middle and size in room pixels, and the zoom. */
export interface StageView {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly zoom: number;
}

/** The stage's z for a room y. */
export const depthOf = (space: Space, y: number): number => y / Math.cos(space.tilt);

/** The room y for a stage z. */
export const roomYOf = (space: Space, z: number): number => z * Math.cos(space.tilt);

/** Writes into `out` the stage point over room point (x, y), `height` above the floor. */
export function place<P extends StagePoint>(
  out: P,
  space: Space,
  x: number,
  y: number,
  height: number,
): P {
  out.x = x;
  out.y = height;
  out.z = depthOf(space, y);
  return out;
}

/** How much further down the room a thing has to stand, once it is raised by `height`, to be seen where it was. */
export const standBelow = (space: Space, height: number): number => height * Math.sin(space.tilt);

/** Where a stage point appears, as the room point Phaser would draw at the same pixel. */
export function seenAt(space: Space, point: StagePoint): { x: number; y: number } {
  const rise = (point.y - space.plane) * Math.sin(space.tilt);
  return { x: point.x, y: roomYOf(space, point.z) - rise };
}

/**
 * The turn about the vertical that makes a model facing +z point along
 * `aim` on the screen. The stretch along z means it is not the aim itself:
 * a model turned by the plain angle would point a little off its bullets.
 */
export const yawOf = (space: Space, aim: number): number =>
  Math.atan2(Math.cos(aim), Math.sin(aim) / Math.cos(space.tilt));

/** The aim that such a turn points a model along: the other way round. */
export const aimOf = (space: Space, yaw: number): number =>
  Math.atan2(Math.cos(yaw) * Math.cos(space.tilt), Math.sin(yaw));

/** How far along the stage's z a point moves for each pixel it is raised, to be seen where it was. */
export const seenSlope = (space: Space): number => Math.tan(space.tilt);

/**
 * The turn of a model that is itself stretched along z as the room is, by
 * `depthOf`. Every way round it is then true, not only the one it faces: for
 * one that fires all round it.
 */
export const roundYawOf = (aim: number): number => Math.atan2(Math.cos(aim), Math.sin(aim));

/** The camera's direction of view. */
export const viewDirection = (space: Space): StagePoint => ({
  x: 0,
  y: -Math.cos(space.tilt),
  z: -Math.sin(space.tilt),
});
