import { walkPhase } from '../models/gait';
import type { Motion } from '../models/motion';

/** How a pair of legs carries a mech. Lengths are in model units, times in seconds. */
export interface FootworkSettings {
  /** The most cycles a second the legs run at. Faster than this, each one covers more ground. */
  readonly cadence: number;
  /** How long the legs take to turn about two thirds of the way to a new direction. */
  readonly turnTime: number;
  /** How far the mech tips into its movement at full speed, in radians. */
  readonly lean: number;
  /** How long that takes, about two thirds of the way. */
  readonly leanTime: number;
  /** Legs that float: how high, and no steps. 0 for legs that walk. */
  readonly hover: number;
}

/** Slower than this, in units a second, counts as standing still. */
const STILL = 0.6;
/** The speed at which a mech tips the whole way. */
const FULL_SPEED = 40;
/** The torso turns this far from the legs before they follow it round. */
const COMFORT = 0.75;
/** And never further than this. */
const FARTHEST = 1.5;
/** It walks backward when it moves this far away from where it aims. The gap stops it dithering between the two. */
const TURN_BACK = 1.95;
const TURN_FORWARD = 1.6;

/** The turn from `from` to `to`, the short way round, from -pi to pi. */
export function turnBetween(from: number, to: number): number {
  const turn = (to - from) % (Math.PI * 2);
  if (turn > Math.PI) return turn - Math.PI * 2;
  return turn <= -Math.PI ? turn + Math.PI * 2 : turn;
}

/** The share of a gap closed in `dt` when two thirds of it closes in `time`. */
export const closed = (dt: number, time: number): number =>
  time > 0 ? 1 - Math.exp(-dt / time) : 1;

/**
 * Turns the way a mech moves and aims into the way its legs walk. The
 * simulation knows only a circle that slides about, so everything here is
 * for show: the legs face the way it goes, or walk backward from what it
 * aims at, the torso turns on them toward the aim, and the whole mech tips
 * into its movement.
 */
export class Footwork {
  /** The way the legs face, about the vertical: 0 toward the viewer, as a model does. */
  yaw = 0;
  /** Its speed over the ground, in model units a second. */
  speed = 0;
  private backward = false;
  private leanX = 0;
  private leanZ = 0;

  constructor(yaw = 0) {
    this.yaw = yaw;
  }

  /**
   * Moves on by `dt` seconds, in which the mech went (dx, dz) model units
   * over the ground and aimed along `aimYaw`, and writes the pose's walk,
   * twist and lean. `longest` gives the most ground a cycle can cover in a
   * direction.
   */
  step(
    motion: Motion,
    dx: number,
    dz: number,
    aimYaw: number,
    dt: number,
    longest: (direction: number) => number,
    settings: FootworkSettings,
  ): void {
    if (dt <= 0) {
      // A mech built while time stands still, such as in a refit, starts out facing its aim.
      const twist = turnBetween(this.yaw, aimYaw);
      motion.twist = Math.max(-FARTHEST, Math.min(FARTHEST, twist));
      if (motion.lift === 0) motion.lift = settings.hover;
      return;
    }
    const distance = Math.hypot(dx, dz);
    this.speed = distance / dt;
    const moving = this.speed > STILL;
    const way = Math.atan2(dx, dz);
    this.turnLegs(moving ? way : null, aimYaw, dt, settings);
    motion.twist = turnBetween(this.yaw, aimYaw);
    this.walk(motion.walk, moving ? distance : 0, way, dt, longest, settings);
    motion.lift += (settings.hover - motion.lift) * closed(dt, 0.12);
    this.tip(motion, dx / dt, dz / dt, dt, settings);
  }

  private turnLegs(way: number | null, aimYaw: number, dt: number, settings: FootworkSettings) {
    let target = this.yaw;
    if (way !== null) {
      const off = Math.abs(turnBetween(aimYaw, way));
      this.backward = off > (this.backward ? TURN_FORWARD : TURN_BACK);
      target = this.backward ? way + Math.PI : way;
    } else if (Math.abs(turnBetween(this.yaw, aimYaw)) > COMFORT) {
      target = aimYaw;
    }
    // Hovering legs have no steps to take, so they simply face the aim.
    if (settings.hover > 0) target = aimYaw;
    this.yaw += turnBetween(this.yaw, target) * closed(dt, settings.turnTime);
    const past = turnBetween(this.yaw, aimYaw);
    if (Math.abs(past) > FARTHEST) this.yaw = aimYaw - Math.sign(past) * FARTHEST;
    this.yaw = turnBetween(0, this.yaw);
  }

  private walk(
    walk: Motion['walk'],
    distance: number,
    way: number,
    dt: number,
    longest: (direction: number) => number,
    settings: FootworkSettings,
  ): void {
    if (distance <= 0 || settings.hover > 0) {
      // The last step shortens away rather than snapping shut.
      walk.stride *= 1 - closed(dt, 0.06);
      if (walk.stride < 0.05) walk.stride = 0;
      return;
    }
    walk.direction = turnBetween(this.yaw, way);
    const most = longest(walk.direction);
    const wanted = Math.min(most, Math.max(1.5, this.speed / settings.cadence));
    walk.stride += (wanted - walk.stride) * closed(dt, 0.08);
    // Where the legs cannot reach far enough, they still run no faster than
    // a little over the cadence: a foot that slides shows less than a blur.
    const ground = Math.max(walk.stride, this.speed / (settings.cadence * 1.35));
    walk.phase = (walk.phase + walkPhase(distance, ground)) % (Math.PI * 2);
  }

  private tip(motion: Motion, vx: number, vz: number, dt: number, settings: FootworkSettings) {
    const share = closed(dt, settings.leanTime);
    this.leanX += ((settings.lean * vx) / FULL_SPEED - this.leanX) * share;
    this.leanZ += ((settings.lean * vz) / FULL_SPEED - this.leanZ) * share;
    // The pose tips along the legs' own directions, which have turned.
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    motion.leanForward = this.leanX * sin + this.leanZ * cos;
    motion.leanSide = this.leanX * cos - this.leanZ * sin;
  }
}
