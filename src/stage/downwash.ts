import { Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import { ModelRandom } from '../models/random';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';
import { roomYOf } from './space';

/** The most puffs there can be at once. */
const MOST = 110;

/** How much of the floor's dimness dust shares: at 1 a dark floor would hide it. */
const DIMS = 0.35;

const at = new Vector3();

/** What a puff is: dust along the floor, dust that is drawn in instead, or smoke that rises. */
export type PuffKind = 'out' | 'in' | 'smoke';

/** One soft puff. Lengths are in stage pixels, times in seconds. */
interface Puff {
  kind: PuffKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  age: number;
  life: number;
  size: number;
  thick: number;
}

/**
 * What a mech stirs up from the floor as it goes over it. Flat puffs that
 * run out along the floor say how close it is and that it is not on it, and
 * they stay where they are while it goes on. They are drawn with the fight's
 * other marks, so they cost no call of their own.
 */
export class Downwash {
  private readonly puffs: Puff[] = [];
  private readonly random = new ModelRandom(4409);
  /** What is left over of a puff from the last moment, for each source. */
  private readonly owed: number[] = [];
  private look: { key: string; out: MarkLook; smoke: MarkLook } | null = null;

  /** How many there are now, for the tests. */
  get size(): number {
    return this.puffs.length;
  }

  clear(): void {
    this.puffs.length = 0;
  }

  /**
   * Adds what source number `source` throws out in this moment at the stage
   * point (x, z), pushing with `effort` from 0 up. (wayX, wayZ) is how far
   * its blast leans along the floor.
   */
  blow(
    { tuning, dt }: Moment,
    source: number,
    kind: PuffKind,
    x: number,
    y: number,
    z: number,
    wayX: number,
    wayZ: number,
    effort: number,
  ): void {
    const { rate, reachPx } = tuning.downwash;
    const owed = (this.owed[source] ?? 0) + rate * effort * dt;
    const count = Math.floor(owed);
    this.owed[source] = owed - count;
    const thick = Math.min(1, 0.45 + effort * 0.55);
    for (let i = 0; i < count; i++) {
      const puff = this.puff(tuning.downwash, kind, x, y, z, reachPx, thick);
      if (!puff) return;
      if (kind === 'in') {
        // It starts far out, and comes to a stop where the mech is.
        const back = (reachPx * 1.7) / puff.life / Math.max(1e-3, Math.hypot(puff.vx, puff.vz));
        puff.x += (reachPx / 5 - 1) * (puff.x - x);
        puff.z += (reachPx / 5 - 1) * (puff.z - z);
        puff.vx *= -back;
        puff.vz *= -back;
      } else if (kind === 'smoke') {
        puff.vx *= 0.12;
        puff.vz *= 0.12;
        puff.life *= 1.5;
      } else {
        puff.vx += (wayX * 3.2 * reachPx) / puff.life;
        puff.vz += (wayZ * 3.2 * reachPx) / puff.life;
      }
    }
  }

  /** Adds `count` puffs at once, thrown out all round the stage point (x, z) as far as `reach`, as under a foot that comes down. */
  burst({ tuning }: Moment, x: number, z: number, count: number, reach: number): void {
    for (let i = 0; i < count; i++) this.puff(tuning.downwash, 'out', x, 0, z, reach, 1);
  }

  /** One puff, on its way out from (x, z) at a chance angle. Null when there are as many as there may be. */
  private puff(
    { sizePx, lifeMs }: Tuning['downwash'],
    kind: PuffKind,
    x: number,
    y: number,
    z: number,
    reach: number,
    thick: number,
  ): Puff | null {
    if (this.puffs.length >= MOST) return null;
    const { random } = this;
    const angle = random.next() * Math.PI * 2;
    const pace = (reach / (lifeMs / 1000)) * (0.9 + 1.2 * random.next());
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const puff: Puff = {
      kind,
      x: x + cos * 5,
      y,
      z: z + sin * 5,
      vx: cos * pace,
      vz: sin * pace,
      age: 0,
      life: (lifeMs / 1000) * (0.7 + 0.6 * random.next()),
      size: sizePx * (0.75 + 0.5 * random.next()),
      thick,
    };
    this.puffs.push(puff);
    return puff;
  }

  /** Moves every puff on, and draws it. `light` is how brightly the floor is lit. */
  draw(moment: Moment, light: number): void {
    const { tuning, marks, space, dt } = moment;
    const looks = this.looks(tuning.downwash.color, light ** DIMS);
    const { alpha } = tuning.downwash;
    let kept = 0;
    for (const puff of this.puffs) {
      puff.age += dt;
      if (puff.age >= puff.life) continue;
      this.puffs[kept] = puff;
      kept += 1;
      const slow = Math.exp(-dt * (puff.kind === 'in' ? 0.6 : 3.4));
      puff.vx *= slow;
      puff.vz *= slow;
      puff.x += puff.vx * dt;
      puff.z += puff.vz * dt;
      const t = puff.age / puff.life;
      const shown = Math.min(1, t * 7) * (1 - t) ** 1.4 * puff.thick;
      if (puff.kind === 'smoke') {
        puff.y += dt * 26;
        at.set(puff.x, puff.y, puff.z);
        // Large and thin, so that they run into one trail rather than show as spots.
        marks.inAir(at, puff.size * (0.5 + 1.2 * t), looks.smoke, shown * 0.5);
        continue;
      }
      const grown = puff.kind === 'in' ? 1 - 0.6 * t : 0.45 + 0.75 * Math.sqrt(t);
      // The faster it runs, the longer it is drawn.
      const wide = puff.size * grown;
      const run = Math.hypot(puff.vx, puff.vz);
      const half = (wide * (1 + Math.min(0.8, run / 90))) / Math.max(run, 1e-3);
      const [dx, dz] = run > 1 ? [puff.vx * half, puff.vz * half] : [wide, 0];
      const y = roomYOf(space, puff.z);
      marks.floorLine(puff.x, y, -dx, -dz, dx, dz, wide * 2, looks.out, shown * alpha);
    }
    this.puffs.length = kept;
  }

  private looks(colour: string, light: number): { out: MarkLook; smoke: MarkLook } {
    const key = `${colour} ${light}`;
    if (this.look?.key !== key) {
      this.look = {
        key,
        out: { colour: markColour(colour, light), alpha: 1, soft: 1 },
        smoke: { colour: markColour('#1d1b1c', 1), alpha: 1, soft: 1 },
      };
    }
    return this.look;
  }
}
