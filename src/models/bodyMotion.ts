import type { Side, Stand } from './motion';

/**
 * What a whole body does beyond standing, walking and aiming: how it throws
 * itself about. At rest every number here is as `createBodyMotion` gives it,
 * and then a mech stands just as it is built. Angles are in radians, lengths
 * in model units, and all directions are those the legs face.
 */

/** A gun kept on its line of fire, whatever the body under it does. */
export interface Held {
  /**
   * How firmly it is kept there, from 0 to 1: `hold` for one in the hand,
   * whose arm is laid to it, and `level` for one a shoulder or a stand
   * carries, which is kept level and turned that way wherever that is. The
   * line runs through (x, y, z), where the grip or the mount is best, and goes
   * the way of `yaw`.
   */
  hold: number;
  level: number;
  /** How far a shot has just pushed it back along that line. */
  back: number;
  /** How far its barrels are tipped up as it is built, which is taken back then. */
  rest: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/** What one arm does beyond aiming. */
export interface ArmSway extends Held {
  /** Lifts the shoulder, and pushes it ahead. */
  shrug: number;
  thrust: number;
  /** Swings the arm from the shoulder, ahead and out from the body, and bends its elbow further. */
  ahead: number;
  out: number;
  bend: number;
  /** Turns the weapon from the way the torso faces, and dips its muzzle under level. */
  turn: number;
  dip: number;
}

export interface BodyMotion {
  /** Tips all of it about its waist, from the feet to the head: forward, and toward its own left. */
  tipForward: number;
  tipSide: number;
  /** Turns all of it about the line from its feet to its head, and how much of that the chest leaves out. */
  spin: number;
  steady: number;
  /** Moves all of it. */
  shiftX: number;
  shiftY: number;
  shiftZ: number;
  /** How wide and how tall it is drawn, 1 being as built. */
  width: number;
  height: number;
  /** Bends the chest on the hips, forward and toward its own left, and turns it past the torso's twist. */
  bendForward: number;
  bendSide: number;
  round: number;
  /** Bends the neck, forward and toward its own left. */
  nod: number;
  cant: number;
  /** For one that stands on something else than two legs: how that tips, and how far its feet are drawn up under it. */
  hullForward: number;
  hullSide: number;
  tuck: number;
  /** Not 0 where its feet are carried along, rather than step: in a dash they would only flicker. */
  carried: number;
  /** The same one: how far all its feet push out behind it, and to its own right. */
  strideBack: number;
  strideSide: number;
  /** How far whatever hangs loose on it is behind the rest: back, and toward its own right. */
  trailBack: number;
  trailSide: number;
  /** The same for the tips of its aerials and fins, which are lighter: they whip. */
  whipBack: number;
  whipSide: number;
  /** How far a point moves along the floor's x and z for each unit it is raised, to be seen where it was. */
  seenX: number;
  seenZ: number;
  readonly arms: Readonly<Record<Side, ArmSway>>;
  /** The guns that are on neither arm. */
  readonly stands: Readonly<Record<Stand, Held>>;
}

const letGo = (): Held => ({ hold: 0, level: 0, back: 0, rest: 0, x: 0, y: 0, z: 0, yaw: 0 });

const stillArm = (): ArmSway => ({
  shrug: 0,
  thrust: 0,
  ahead: 0,
  out: 0,
  bend: 0,
  turn: 0,
  dip: 0,
  ...letGo(),
});

/** A body that does nothing of the kind. */
export const createBodyMotion = (): BodyMotion => ({
  tipForward: 0,
  tipSide: 0,
  spin: 0,
  steady: 0,
  shiftX: 0,
  shiftY: 0,
  shiftZ: 0,
  width: 1,
  height: 1,
  bendForward: 0,
  bendSide: 0,
  round: 0,
  nod: 0,
  cant: 0,
  hullForward: 0,
  hullSide: 0,
  tuck: 0,
  carried: 0,
  strideBack: 0,
  strideSide: 0,
  trailBack: 0,
  trailSide: 0,
  whipBack: 0,
  whipSide: 0,
  seenX: 0,
  seenZ: 0,
  arms: { left: stillArm(), right: stillArm() },
  stands: { neck: letGo(), rack: letGo() },
});

const STILL = createBodyMotion();

/** What `fadeBody` leaves: a copy of how a body was. */
export const copyBody = (body: BodyMotion): BodyMotion => structuredClone(body);

/** Puts a body `share` of the way from how it `was` to rest. */
export function fadeBody(body: BodyMotion, was: BodyMotion, share: number): void {
  fade(body, was, STILL, share);
  fade(body.arms.left, was.arms.left, STILL.arms.left, share);
  fade(body.arms.right, was.arms.right, STILL.arms.right, share);
  fade(body.stands.neck, was.stands.neck, STILL.stands.neck, share);
  fade(body.stands.rack, was.stands.rack, STILL.stands.rack, share);
}

function fade<T extends object>(to: T, was: T, still: T, share: number): void {
  for (const key of Object.keys(was) as (keyof T)[]) {
    const [from, rest] = [was[key], still[key]];
    if (typeof from !== 'number' || typeof rest !== 'number') continue;
    (to as Record<keyof T, number>)[key] = from + (rest - from) * share;
  }
}

/** Puts a body back to that, as when it is set down somewhere, or a scene poses it. */
export function calmBody(body: BodyMotion): void {
  const { arms, stands, ...rest } = STILL;
  Object.assign(body, rest);
  Object.assign(body.arms.left, arms.left);
  Object.assign(body.arms.right, arms.right);
  Object.assign(body.stands.neck, stands.neck);
  Object.assign(body.stands.rack, stands.rack);
}
