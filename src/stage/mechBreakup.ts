import { Group, Quaternion, Vector3 } from 'three';
import type { Mech } from '../models/mech';
import { ModelRandom } from '../models/random';
import type { Part } from '../models/part';
import { stepsIn, STEPS_PER_SECOND } from '../sim/time';
import type { Moment } from './moment';
import { hurtSparks } from './mechShow';
import { SHADOW } from './fightMarks';
import { place } from './space';
import { hotLooks } from './tone';

const TAU = Math.PI * 2;
/** How low a part's middle lies when it has fallen, in pixels. */
const REST = 4;
/** How many steps a burst's flash lasts. */
const FLASH = 9;
/** The share of its speed along the floor that a part keeps while it hops. */
const SLIDE = 0.4;

const at = new Vector3();
const turn = new Quaternion();

/** One part of the mech, thrown off. Where it is at any time follows from these, so it needs no memory of the steps. */
interface Bit {
  readonly part: Part;
  readonly from: Vector3;
  readonly start: Quaternion;
  /** Pixels a second, along the floor and up. */
  readonly vx: number;
  readonly vy: number;
  readonly vz: number;
  readonly axis: Vector3;
  /** Radians a second. */
  readonly rate: number;
}

/** A burst's flash, for the few steps it glows. */
interface Flash {
  readonly at: Vector3;
  readonly born: number;
  readonly size: number;
}

/**
 * Your mech coming apart when it goes down. Its arms and back part are
 * thrown off, fall and bounce; bursts go off in its body; its lights go out;
 * and what is left of it burns away from the top, as the run ends. All of it
 * is worked out from the steps since it went down, so it holds still when
 * the game does, and none of it reaches the simulation.
 */
export class MechBreakup {
  private bits: Bit[] = [];
  private flashes: Flash[] = [];
  private readonly random = new ModelRandom(2207);
  private readonly looks = hotLooks();
  /** The last step whose bursts have gone off, or -1 before the first. */
  private done = -1;
  private begun = false;
  /** How many steps in it was when last drawn, and the world's step then. */
  private age = 0;
  private tick = 0;

  /** Whether it has thrown any part off: the mech must then be built again. */
  get broken(): boolean {
    return this.begun;
  }

  /** Forgets the fall, for a mech that is up again. */
  reset(): void {
    this.bits = [];
    this.flashes = [];
    this.done = -1;
    this.begun = false;
  }

  /** Draws the fall, `downFor` steps in: the share of the time it takes from `moment`'s tuning. */
  draw(mech: Mech, parent: Group, moment: Moment, x: number, y: number, downFor: number): void {
    const { world, tuning, alpha, dt } = moment;
    const look = tuning.breakup;
    const total = Math.max(1, stepsIn(tuning.armour.resetDelayMs));
    // The mech's count stops as the run ends, maybe with an arm still in the
    // air. The world's goes on, and brings it down before the summary.
    this.age = this.begun ? Math.max(downFor, this.age + world.tick - this.tick) : downFor;
    this.tick = world.tick;
    const { age } = this;
    const now = age + alpha;
    // Without the flashes setting, it comes apart as quietly as it can: no flashes of light, half the sparks.
    const calm = tuning.mech.hitFlashMs <= 0;
    if (!this.broken) this.begin(mech, parent, moment, x, y, age);
    this.bursts(moment, x, y, age, total, calm);
    this.fling(now / STEPS_PER_SECOND, tuning.sparks.gravity, look.bounce);
    this.lightsOut(mech, now / (total * look.lightsOut));
    this.glow(moment, age, calm);
    this.burn(mech, moment, x, y, now, total, dt > 0);
  }

  /** Takes the arms and the back part off the mech, each with a throw of its own. */
  private begin(
    mech: Mech,
    parent: Group,
    { tuning }: Moment,
    x: number,
    y: number,
    at0: number,
  ): void {
    const look = tuning.breakup;
    this.random.reseed(4099 + Math.round(x) + Math.round(y));
    this.begun = true;
    this.done = at0 - 1;
    const base = this.random.next() * TAU;
    let i = 0;
    for (const part of [mech.parts.left, mech.parts.right, mech.parts.back]) {
      if (!part) continue;
      part.root.updateWorldMatrix(true, false);
      const from = part.root.getWorldPosition(new Vector3());
      const start = part.root.getWorldQuaternion(new Quaternion());
      parent.attach(part.root);
      const way = base + i * 2.1 + this.random.next() * 0.8;
      const speed = look.flingSpeed * (0.6 + 0.8 * this.random.next());
      this.bits.push({
        part,
        from,
        start,
        vx: Math.cos(way) * speed,
        vz: Math.sin(way) * speed,
        vy: look.flingLift * (0.6 + 0.8 * this.random.next()),
        axis: new Vector3(
          this.random.next() - 0.5,
          this.random.next() - 0.5,
          this.random.next() - 0.5,
        ).normalize(),
        rate:
          (this.random.next() > 0.5 ? 1 : -1) * look.spin * TAU * (0.5 + 0.5 * this.random.next()),
      });
      i += 1;
    }
  }

  /** Puts each thrown part where it is `t` seconds after it was thrown. */
  private fling(t: number, gravity: number, bounce: number): void {
    const g = Math.max(1, gravity);
    for (const bit of this.bits) {
      const high = Math.max(0, bit.from.y - REST);
      const speed = Math.sqrt(bit.vy * bit.vy + 2 * g * high);
      const land = (bit.vy + speed) / g;
      const rebound = speed * bounce;
      const hop = (2 * rebound) / g;
      let height: number;
      let along: number;
      let spun: number;
      if (t < land) {
        height = bit.from.y + bit.vy * t - 0.5 * g * t * t;
        along = t;
        spun = t;
      } else {
        const u = Math.min(t - land, hop);
        height = REST + rebound * u - 0.5 * g * u * u;
        along = land + u * SLIDE;
        spun = land + u;
      }
      const { root } = bit.part;
      root.position.set(bit.from.x + bit.vx * along, height, bit.from.z + bit.vz * along);
      turn.setFromAxisAngle(bit.axis, bit.rate * spun);
      root.quaternion.copy(turn).multiply(bit.start);
    }
  }

  /** The bursts that go off in the steps since the last draw, and the ones still glowing. */
  private bursts(
    { tuning, marks, space, dt }: Moment,
    x: number,
    y: number,
    step: number,
    total: number,
    calm: boolean,
  ): void {
    const look = tuning.breakup;
    const count = Math.round(look.bursts);
    const spread = Math.max(1, total * look.burstSpread);
    for (let k = 0; k < count && dt > 0; k++) {
      const when = count > 1 ? Math.round((k * spread) / (count - 1)) : 0;
      if (when <= this.done || when > step) continue;
      const scale = tuning.stage.modelScale;
      const height = (1 + this.random.next() * 9) * scale;
      place(
        at,
        space,
        x + (this.random.next() - 0.5) * 16,
        y + (this.random.next() - 0.5) * 16,
        height,
      );
      marks.throw(at, {
        ...hurtSparks(tuning.sparks),
        count: Math.round(look.burstSparks * (calm ? 0.5 : 1)),
        spread: 1.3,
        strength: calm ? 1.6 : 3,
      });
      if (!calm)
        this.flashes.push({
          at: at.clone(),
          born: when,
          size: look.burstFlashPx * (0.6 + 0.4 * this.random.next()),
        });
    }
    this.done = Math.max(this.done, step);
  }

  /** The flashes of the bursts, fading over a few steps. */
  private glow({ marks, tuning }: Moment, step: number, calm: boolean): void {
    this.flashes = this.flashes.filter(({ born }) => step - born < FLASH);
    if (calm) return;
    const flame = this.looks(tuning).flame;
    for (const { at: where, born, size } of this.flashes) {
      const share = 1 - (step - born) / FLASH;
      marks.inAir(where, size * (0.5 + 0.5 * share), flame, share);
    }
  }

  /**
   * Puts its lights out: the body goes dark and dead by `share` 1, and the
   * parts thrown off glow hot as they fly and cool with it. A mech that
   * is down is see-through for the hits it cannot take, but not while it falls.
   */
  private lightsOut(mech: Mech, share: number): void {
    const out = Math.min(1, share);
    for (const skin of [mech.rig.skins.core, mech.rig.skins.legs, mech.rig.skins.head]) {
      skin.opacity = 1;
      skin.offline = Math.max(skin.offline, out);
      skin.glow *= 1 - out;
    }
    for (const part of Object.values(mech.parts)) {
      if (!part) continue;
      part.skin.opacity = 1;
      // Every part is offline by now, but the blast lights those it throws off, and they die away as they cool.
      part.skin.offline = out;
      part.skin.glow = 1 - out;
    }
  }

  /** What stays on the mech burns away from the top, ending as the run does. */
  private burn(
    mech: Mech,
    { tuning, marks, space }: Moment,
    x: number,
    y: number,
    now: number,
    total: number,
    moving: boolean,
  ): void {
    const fall = Math.max(1, stepsIn(tuning.mech.fallMs));
    const share = Math.min(1, Math.max(0, (now - (total - fall)) / fall));
    mech.rig.root.visible = share < 1;
    if (share >= 1) return;
    const height = 12 * tuning.stage.modelScale * (1 - share);
    for (const skin of [mech.rig.skins.core, mech.rig.skins.legs, mech.rig.skins.head]) {
      if (share > 0) skin.cut(height, 'below');
      else skin.uncut();
    }
    marks.onFloor(x, y, 5.2 * tuning.stage.modelScale * (1 - share), SHADOW);
    if (share > 0 && moving) {
      place(at, space, x, y, height);
      marks.throw(at, { ...hurtSparks(tuning.sparks), count: 5 });
    }
  }
}
