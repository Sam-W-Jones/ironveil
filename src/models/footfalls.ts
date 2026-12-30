/**
 * Where the feet of a many-legged machine fall. Each foot stays exactly
 * where it landed until the body has left it behind, then swings to a place
 * ahead. Nothing here knows how many legs there are or which way the body
 * goes, so the same few lines walk two legs or six, in any direction.
 */

/** How a machine steps. Lengths are in model units, times in seconds. */
export interface Stepping {
  /** How far a foot may lag behind its place before it lifts. */
  readonly slack: number;
  /** How long a step is in the air, at most: a fast machine steps quicker. */
  readonly time: number;
  /** How high it lifts. */
  readonly height: number;
}

/** A foot's place under the body at rest: x to the machine's left, z ahead. */
export interface Stand {
  readonly x: number;
  readonly z: number;
  /** Feet of one set step together. Sets take turns. */
  readonly set: number;
}

/** One foot on the ground, or on its way through the air. */
export interface Foot {
  x: number;
  z: number;
  /** How high it is off the ground. */
  lift: number;
  /** How far through a step it is, from 0 to 1, or null while planted. */
  step: number | null;
  fromX: number;
  fromZ: number;
}

/** Slower than this, in model units a second, a body is standing. */
const STANDING = 0.5;

export class Footfalls {
  readonly feet: Foot[];
  /** Whether it stood still the last time every foot was down. */
  private stood = true;

  constructor(
    private readonly stands: readonly Stand[],
    private readonly stepping: Stepping,
  ) {
    this.feet = stands.map(() => ({ x: 0, z: 0, lift: 0, step: null, fromX: 0, fromZ: 0 }));
  }

  /** Puts every foot straight down under a body at (x, z) that faces `yaw`. */
  plant(x: number, z: number, yaw: number): void {
    this.feet.forEach((foot, i) => {
      const { hx, hz } = home(this.stands[i], x, z, yaw);
      Object.assign(foot, { x: hx, z: hz, lift: 0, step: null });
    });
  }

  /** Moves on by `dt` seconds, with the body now at (x, z), facing `yaw` and going (vx, vz) a second. */
  step(x: number, z: number, yaw: number, vx: number, vz: number, dt: number): void {
    const { slack, height } = this.stepping;
    const pace = Math.hypot(vx, vz);
    // While one set is in the air the body leaves the others behind, so a step
    // may take no longer than the body needs to cover the slack.
    const time = Math.min(this.stepping.time, slack / Math.max(pace, 1e-6));
    const flying = this.feet.findIndex((foot) => foot.step !== null);
    // Only one set is ever off the ground.
    let set = flying < 0 ? null : this.stands[flying].set;
    let enough = slack;
    if (set === null) {
      if (pace < STANDING) this.stood = true;
      // From a stand every foot falls behind at once. The first set goes at
      // once, so that the rest are not left waiting with their legs stretched.
      else if (this.stood) enough = slack * 0.15;
      set = this.lagging(x, z, yaw, enough);
      if (set !== null) this.stood = false;
    }
    this.feet.forEach((foot, i) => {
      const { hx, hz } = home(this.stands[i], x, z, yaw);
      if (foot.step === null) {
        const lag = Math.hypot(hx - foot.x, hz - foot.z);
        // The rest of a set goes along with the first to lift, unless it has barely been left behind.
        if (this.stands[i].set !== set || lag < Math.min(enough, slack * 0.4)) return;
        foot.step = 0;
        foot.fromX = foot.x;
        foot.fromZ = foot.z;
      }
      foot.step = Math.min(1, foot.step + dt / time);
      // It lands ahead by as far as it will be left behind before it lifts again.
      const left = (1 - foot.step) * time;
      const ahead = Math.min(slack, pace * time);
      const speed = pace || 1;
      const toX = hx + vx * left + (vx / speed) * ahead;
      const toZ = hz + vz * left + (vz / speed) * ahead;
      const share = foot.step * foot.step * (3 - 2 * foot.step);
      foot.x = foot.fromX + (toX - foot.fromX) * share;
      foot.z = foot.fromZ + (toZ - foot.fromZ) * share;
      foot.lift = Math.sin(Math.PI * foot.step) * height;
      if (foot.step >= 1) {
        foot.step = null;
        foot.lift = 0;
      }
    });
  }

  /** The set with the foot furthest behind, if any is past the slack. */
  private lagging(x: number, z: number, yaw: number, slack: number): number | null {
    let worst = slack;
    let set: number | null = null;
    this.feet.forEach((foot, i) => {
      const { hx, hz } = home(this.stands[i], x, z, yaw);
      const lag = Math.hypot(hx - foot.x, hz - foot.z);
      if (lag > worst) {
        worst = lag;
        set = this.stands[i].set;
      }
    });
    return set;
  }
}

/** Where a foot would stand under the body now. */
function home(stand: Stand, x: number, z: number, yaw: number): { hx: number; hz: number } {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  return { hx: x + stand.x * cos + stand.z * sin, hz: z - stand.x * sin + stand.z * cos };
}
