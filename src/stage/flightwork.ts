import { SIDES, type Motion, type Side } from '../models/motion';
import { closed } from './footwork';

/** How a mech on thrusters answers to its movement. Lengths are in model units, times in seconds, angles in radians. */
export interface FlightSettings {
  readonly rise: number;
  readonly lean: number;
  readonly leanTime: number;
  readonly trail: number;
  readonly trailTime: number;
  readonly settle: number;
  readonly bob: number;
  readonly drift: number;
  readonly bobTime: number;
  readonly liftTime: number;
}

/** The speed, in model units a second, at which it leans and trails the whole way. */
const FULL_SPEED = 40;

/** How much of a push it takes to keep up full speed, next to setting off at it. */
const HOLD = 0.6;

/** How long a push lasts after the mech has changed its speed, in seconds. */
const PUSH_TIME = 0.16;

/** The right leg is a little later and swings a little less, so the two never move as one. */
const LEG: Readonly<Record<Side, { late: number; far: number }>> = {
  left: { late: 1, far: 0.88 },
  right: { late: 1.18, far: 1 },
};

/** The longest step the springs take at once: a longer one is taken in several. */
const STEP = 1 / 90;

/** Something on a spring along the floor's two directions: late, and a little past where it is going. */
class Swing {
  x = 0;
  z = 0;
  private vx = 0;
  private vz = 0;

  /** Moves on toward (x, z), which it reaches in about `time`. */
  step(x: number, z: number, dt: number, time: number, settle: number): void {
    // A spring that is a quarter of the way round in `time`.
    const pull = Math.PI / 2 / Math.max(time, 0.02);
    const steps = Math.max(1, Math.ceil(dt / STEP));
    const each = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.vx += ((x - this.x) * pull * pull - this.vx * 2 * settle * pull) * each;
      this.vz += ((z - this.z) * pull * pull - this.vz * 2 * settle * pull) * each;
      this.x += this.vx * each;
      this.z += this.vz * each;
    }
  }

  /** Lets it hang straight, at rest. */
  still(): void {
    this.x = this.z = this.vx = this.vz = 0;
  }
}

/**
 * Turns the way a mech goes into the way it hangs from its thrusters. The
 * simulation starts and stops it at once, and tens of tonnes do not: the body
 * tips into a move late and rocks past upright when it ends, and the legs
 * come after that. Like the footwork, all of it is for show.
 */
export class Flightwork {
  /** What its thrusters push toward over the floor, 1 being what full speed takes. More as it sets off, and backward as it stops. */
  pushX = 0;
  pushZ = 0;
  private readonly lean = new Swing();
  private readonly legs: Readonly<Record<Side, Swing>> = { left: new Swing(), right: new Swing() };
  private wasX = 0;
  private wasZ = 0;
  private kickX = 0;
  private kickZ = 0;

  /**
   * Moves on by `dt` seconds, with the mech going (vx, vz) model units a
   * second over the ground and its legs facing `yaw`. `up` says whether it is
   * to be in the air, and `wounded` which side has nothing to hold it up.
   */
  step(
    motion: Motion,
    vx: number,
    vz: number,
    yaw: number,
    time: number,
    dt: number,
    up: boolean,
    wounded: Side | null,
    settings: FlightSettings,
  ): void {
    const { flight } = motion;
    if (dt <= 0) return;
    flight.air += ((up ? 1 : 0) - flight.air) * closed(dt, settings.liftTime);
    if (!up && flight.air < 0.004) flight.air = 0;
    // A dash is several times faster than this, and what it asks for beyond it is in the settings.
    const fast = Math.max(1, Math.hypot(vx, vz) / FULL_SPEED) * FULL_SPEED;
    const [wayX, wayZ] = [vx / fast, vz / fast];
    this.push(wayX, wayZ, dt);
    const { lean, legs } = this;
    lean.step(wayX * settings.lean, wayZ * settings.lean, dt, settings.leanTime, settings.settle);
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    motion.leanForward = lean.x * sin + lean.z * cos;
    motion.leanSide = lean.x * cos - lean.z * sin;
    for (const side of SIDES) {
      const swing = legs[side];
      const { late, far } = LEG[side];
      const hang = flight.legs[side];
      const share = settings.trail * far;
      swing.step(-wayX * share, -wayZ * share, dt, settings.trailTime * late, settings.settle);
      hang.dead += ((wounded === side ? 1 : 0) - hang.dead) * closed(dt, 0.2);
      // One that hangs dead is dragged through the air more loosely.
      const loose = 1 - hang.dead * 0.35;
      hang.ahead = (swing.x * sin + swing.z * cos) * loose;
      hang.across = (swing.x * cos - swing.z * sin) * loose;
    }
    this.hang(motion, time, wounded, settings);
  }

  /** Has the thrusters push (x, z) for a moment, over what its speed asks of them: 1 is setting off at full speed. */
  flare(x: number, z: number): void {
    this.kickX += x;
    this.kickZ += z;
  }

  /** Puts a mech straight up in the air or on its feet, as when it has just been built. */
  settle(motion: Motion, up: boolean, settings: FlightSettings): void {
    this.stand(motion);
    motion.flight.air = up ? 1 : 0;
    motion.flight.rise = settings.rise;
  }

  /** Puts it on its feet at once, upright, with nothing left of how it flew. */
  stand(motion: Motion): void {
    motion.flight.air = 0;
    motion.leanForward = motion.leanSide = 0;
    this.lean.still();
    for (const side of SIDES) this.legs[side].still();
    this.wasX = this.wasZ = this.kickX = this.kickZ = this.pushX = this.pushZ = 0;
  }

  /** What the thrusters have to do: hold its speed, and change it. */
  private push(x: number, z: number, dt: number): void {
    const left = Math.exp(-dt / PUSH_TIME);
    this.kickX = this.kickX * left + x - this.wasX;
    this.kickZ = this.kickZ * left + z - this.wasZ;
    this.wasX = x;
    this.wasZ = z;
    this.pushX = x * HOLD + this.kickX;
    this.pushZ = z * HOLD + this.kickZ;
  }

  /** Its height, and how it drifts while nothing else moves it. One side out sinks it and tips it over. */
  private hang(motion: Motion, time: number, wounded: Side | null, settings: FlightSettings): void {
    const { flight } = motion;
    const turn = (time * Math.PI * 2) / Math.max(settings.bobTime, 0.1);
    const { left, right } = flight.legs;
    const sunk = Math.max(left.dead, right.dead);
    const shudder = wounded ? Math.sin(time * 23) * Math.sin(time * 5.1) * 0.05 : 0;
    flight.rise = settings.rise * (1 - 0.55 * sunk) + Math.sin(turn) * settings.bob + shudder;
    flight.driftX = Math.sin(turn * 0.53 + 0.4) * settings.drift;
    flight.driftZ = Math.sin(turn * 0.37 + 2.1) * settings.drift;
    motion.leanSide += (left.dead - right.dead) * 0.16;
    // At rest the legs sway a little too, each in its own time.
    left.ahead += Math.sin(turn * 0.71) * 0.05;
    right.ahead += Math.sin(turn * 0.59 + 1.7) * 0.06;
  }
}
