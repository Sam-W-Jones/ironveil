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
/** How far behind its place a dragged foot trails, as a multiple of the slack, and how fast one that gives out in the air comes down. */
const DRAGGED = 1.1;
const DROP = 9;
/** What `step` of a foot reads while the body carries it through the air. */
const LANDS = 1;

export class Footfalls {
  readonly feet: Foot[];
  /** The foot that has given out, or null: it never lifts, and is pulled along by a body that leaves it behind. */
  dragged: number | null = null;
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

  /**
   * Carries every foot along with a body that is now at (x, z), having come
   * (dx, dz), and draws it in to its place, of which `keep` is how much of the
   * way there is left. A body in a leap, or one that all its feet push at once,
   * is too fast to step under: its legs would only flicker. Those that are
   * `aloft` land where they are with the next step, and it walks on from there
   * as from a stand.
   */
  carry(
    x: number,
    z: number,
    yaw: number,
    dx: number,
    dz: number,
    keep: number,
    aloft: boolean,
  ): void {
    this.feet.forEach((foot, i) => {
      const { hx, hz } = home(this.stands[i], x, z, yaw);
      foot.x = foot.fromX = hx + (foot.x + dx - hx) * keep;
      foot.z = foot.fromZ = hz + (foot.z + dz - hz) * keep;
      foot.lift *= keep;
      foot.step = aloft && i !== this.dragged ? LANDS : null;
    });
    this.stood = true;
  }

  /** Moves on by `dt` seconds, with the body now at (x, z), facing `yaw` and going (vx, vz) a second. */
  step(x: number, z: number, yaw: number, vx: number, vz: number, dt: number): void {
    const { slack, height } = this.stepping;
    const pace = Math.hypot(vx, vz);
    // While one set is in the air the body leaves the others behind, so a step
    // may take no longer than the body needs to cover the slack.
    const time = Math.min(this.stepping.time, slack / Math.max(pace, 1e-6));
    const flying = this.feet.findIndex(
      ({ step }, i) => step !== null && step !== LANDS && i !== this.dragged,
    );
    // Only one set is ever off the ground.
    let set = flying < 0 ? null : this.stands[flying].set;
    let enough = slack;
    if (set === null) {
      if (pace < STANDING) this.stood = true;
      // From a stand every foot falls behind at once. The first set goes at
      // once, so that the rest are not left waiting with their legs stretched.
      else if (this.stood) enough = slack * 0.15;
      set = this.lagging(x, z, yaw, vx, vz, enough);
      if (set !== null) this.stood = false;
    }
    this.feet.forEach((foot, i) => {
      const { hx, hz } = home(this.stands[i], x, z, yaw);
      if (i === this.dragged) {
        drag(foot, hx, hz, slack * DRAGGED, dt);
        return;
      }
      if (foot.step === LANDS) foot.step = null;
      if (foot.step === null) {
        const lag = lagOf(foot, hx, hz, vx, vz);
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
  private lagging(
    x: number,
    z: number,
    yaw: number,
    vx: number,
    vz: number,
    slack: number,
  ): number | null {
    let worst = slack;
    let set: number | null = null;
    this.feet.forEach((foot, i) => {
      if (i === this.dragged) return;
      const { hx, hz } = home(this.stands[i], x, z, yaw);
      const lag = lagOf(foot, hx, hz, vx, vz);
      if (lag > worst) {
        worst = lag;
        set = this.stands[i].set;
      }
    });
    return set;
  }
}

/**
 * How far a foot is out of its place, for a body going (vx, vz) a second. One
 * that has just landed is as far ahead of its place as it may later fall
 * behind, and only waits for the body to come up: else the same set would
 * step again at once, and the rest be left behind for good.
 */
function lagOf(foot: Foot, hx: number, hz: number, vx: number, vz: number): number {
  const [offX, offZ] = [hx - foot.x, hz - foot.z];
  const pace = Math.hypot(vx, vz);
  if (pace < STANDING) return Math.hypot(offX, offZ);
  const behind = (offX * vx + offZ * vz) / pace;
  const across = (offX * vz - offZ * vx) / pace;
  return Math.hypot(Math.max(0, behind), across);
}

/** Lets a foot down, and pulls it over the floor to within `reach` of its place. */
function drag(foot: Foot, hx: number, hz: number, reach: number, dt: number): void {
  foot.step = null;
  foot.lift = Math.max(0, foot.lift - DROP * dt);
  const lag = Math.hypot(foot.x - hx, foot.z - hz);
  if (lag <= reach) return;
  foot.x = hx + ((foot.x - hx) * reach) / lag;
  foot.z = hz + ((foot.z - hz) * reach) / lag;
}

/** Where a foot would stand under the body now. */
function home(stand: Stand, x: number, z: number, yaw: number): { hx: number; hz: number } {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  return { hx: x + stand.x * cos + stand.z * sin, hz: z - stand.x * sin + stand.z * cos };
}
