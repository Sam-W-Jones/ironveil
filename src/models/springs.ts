/**
 * Damped springs, for everything that is drawn a little late and goes a
 * little too far. They move by one small fixed step however long a frame is,
 * so that a motion looks the same on a slow screen as on a fast one, and
 * none of them can ever be thrown off by a long frame.
 */

/** What every spring moves on by at once, in seconds. A frame is cut into as many of these as it holds. */
export const SPRING_STEP = 1 / 240;

/** A frame that ends this close to the end of a step has ended it: times that add up are never exact. */
const NEAR = 1e-7;

/** Cuts the time of each frame into steps, and keeps what is left over for the next. */
export class StepClock {
  /** Seconds since the last whole step: what a spring is drawn ahead by, so that it runs smoothly between two. */
  left = 0;

  /** How many whole steps have passed with another `dt` seconds. */
  count(dt: number): number {
    this.left += dt;
    const steps = Math.floor((this.left + NEAR) / SPRING_STEP);
    this.left = Math.max(0, this.left - steps * SPRING_STEP);
    return steps;
  }
}

/** One number on a spring. */
export class Spring {
  at = 0;
  speed = 0;

  /**
   * Moves one step toward `goal`. `pull` is how fast it swings, in radians a
   * second, and `settle` how soon it stops: 1 goes straight there, and the
   * nearer to 0, the longer it swings to and fro.
   */
  step(goal: number, pull: number, settle: number): void {
    this.speed += ((goal - this.at) * pull * pull - this.speed * 2 * settle * pull) * SPRING_STEP;
    this.at += this.speed * SPRING_STEP;
  }

  /** Where it is `left` seconds after its last step. */
  seen(left: number): number {
    return this.at + this.speed * left;
  }

  /** Knocks it: its speed changes at once by `by`, but never past `most`. */
  knock(by: number, most: number): void {
    this.speed = Math.max(-most, Math.min(most, this.speed + by));
  }

  /** Moves it at once by `by`, without a word to its speed: what a blow does before anything has had time to swing. */
  jolt(by: number): void {
    this.at += by;
  }

  /** Puts it at rest at `at`. */
  rest(at = 0): void {
    this.at = at;
    this.speed = 0;
  }
}

/** Two springs along the floor's two directions: how far something leans or swings, and which way. */
export class Sway {
  readonly x = new Spring();
  readonly z = new Spring();

  step(x: number, z: number, pull: number, settle: number): void {
    this.x.step(x, pull, settle);
    this.z.step(z, pull, settle);
  }

  jolt(x: number, z: number): void {
    this.x.jolt(x);
    this.z.jolt(z);
  }

  /** Knocks it toward (x, z), and never lets it go faster than `most` along either. */
  knock(x: number, z: number, most: number): void {
    this.x.knock(x, most);
    this.z.knock(z, most);
  }

  rest(): void {
    this.x.rest();
    this.z.rest();
  }
}
