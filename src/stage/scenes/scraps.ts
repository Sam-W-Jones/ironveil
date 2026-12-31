import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Tuning } from '../../config/tuning';
import { ModelRandom } from '../../models/random';
import { shadeOf, Slabs, type FloorPicture, type SlabShape } from './slabs';

/** How a scrap runs before a wind from above: how fast at first, how far in the end, and how it skips. In model units and seconds. */
const RUNS = { far: 11, slow: 0.7, skip: 0.4, fast: 11 };
/** How it goes when the blow comes past: how far out, how high, and how soon it lies still. */
const THROWN = { far: 5.5, high: 2.2, takes: 0.62 };
const THICK = 0.12;
const TAU = Math.PI * 2;

/** One scrap: where it lay, the way out from the middle, and what makes it unlike the rest. */
interface Scrap {
  readonly way: number;
  readonly far: number;
  readonly own: number;
  readonly spins: number;
}

const turned = new Quaternion();
const skew = new Quaternion();
const axis = new Vector3();
const place = new Vector3();
const one = new Vector3(1, 1, 1);
const pose = new Matrix4();

/** Loose scraps that lie about a spot, run outward as something comes down on it, and are thrown by the blow. */
export class Scraps {
  readonly slabs: Slabs;
  private readonly scraps: readonly Scrap[];

  constructor(
    seed: number,
    count: number,
    reach: number,
    floor: FloorPicture,
    /** The middle of them, on the stage. */
    at: Vector3,
    unit: number,
    shadow: boolean,
  ) {
    const random = new ModelRandom(seed);
    random.next();
    const some = (from: number, to: number): number => from + (to - from) * random.next();
    const shapes: SlabShape[] = [];
    this.scraps = Array.from({ length: count }, (_, i) => {
      const n = random.next() < 0.5 ? 3 : 4;
      const wide = some(0.1, 0.34) * (i % 7 === 0 ? 1.8 : 1);
      const turn = random.next() * TAU;
      shapes.push({
        thick: THICK * some(0.6, 1.6),
        corners: Array.from({ length: n }, (_, k): [number, number] => {
          const [angle, out] = [turn + ((k + some(-0.2, 0.2)) / n) * TAU, wide * some(0.7, 1.2)];
          return [Math.cos(angle) * out, Math.sin(angle) * out];
        }),
      });
      return {
        way: ((i + some(0, 0.9)) / count) * TAU * 5,
        far: reach * some(0.22, 1),
        own: random.next(),
        spins: some(-3, 3),
      };
    });
    this.slabs = new Slabs(shapes, floor, at.x, at.z, unit, shadow);
  }

  /** Puts each where it is, `blown` seconds after the wind took them and `struck` after the blow, either below 0 until then. With `gone` they sink out of sight. */
  pose(
    blown: number,
    struck: number,
    gone: number,
    look: Tuning['sceneFloor'],
    lit: (x: number, z: number) => number,
  ): void {
    this.slabs.mesh.visible = gone < 1;
    if (gone >= 1) return;
    this.scraps.forEach(({ way, far, own, spins }, i) => {
      // The nearest go first, and the light ones fastest.
      const t = Math.max(0, blown - far * 0.018 - own * 0.22);
      const ran =
        RUNS.far * (0.35 + 0.65 * own) * (1 - Math.exp((-t * t) / (RUNS.slow * (0.4 + t))));
      const u = Math.min(1, Math.max(0, struck - (far + ran) / look.runs) / THROWN.takes);
      const near = 1 / (1 + (far + ran) * 0.05);
      const out = far + ran + THROWN.far * near * (0.4 + 0.6 * own) * (1 - (1 - u) ** 2.2);
      const going = u > 0 || t <= 0 ? 0 : Math.exp(-t * 0.8);
      const skips = RUNS.skip * Math.abs(Math.sin((t + own) * RUNS.fast)) * going * own;
      const high = skips + THROWN.high * near * (0.3 + 0.7 * own) * 4 * u * (1 - u);
      axis.set(-Math.sin(way), 0, Math.cos(way));
      turned.setFromAxisAngle(axis, skips * 1.4 - u * TAU * (own > 0.5 ? 1 : 0));
      turned.multiply(skew.setFromAxisAngle(place.set(0, 1, 0), spins * (ran / RUNS.far + u)));
      const [x, z] = [Math.cos(way) * out, Math.sin(way) * out];
      place.set(x, THICK + high - gone * 0.4, z);
      pose.compose(place, turned, one);
      const light = lit(x, z) * shadeOf(pose, look) * (0.9 + 0.7 * own);
      this.slabs.set(i, pose, light, light * 0.8);
    });
  }

  dispose(): void {
    this.slabs.dispose();
  }
}
