import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Tuning } from '../../config/tuning';
import { ModelRandom } from '../../models/random';
import { shadeOf, Slabs, type FloorPicture, type SlabShape } from './slabs';

/** The rings of plates round a blow: where each begins and ends, as shares of how far it reaches, about how many it has, how many of those give way, and how far they tip, in radians. */
const RINGS = [
  { from: 0.22, to: 0.5, count: 9, gives: 0.94, tips: 0.4 },
  { from: 0.52, to: 0.78, count: 13, gives: 0.74, tips: 0.26 },
  { from: 0.8, to: 1.04, count: 17, gives: 0.4, tips: 0.13 },
] as const;
/** How far the corners stray from their ring, and the cuts from their even turns, as shares. */
const STRAYS = { corner: 0.17, cut: 0.34 };
/** Every so many plates is broken across, on average. */
const SPLITS = 0.45;
/** A plate with a foot, a knee or a fist this near its middle is held down, in model units. */
const HELD = 1.9;
/** How much farther a plate tips as it jumps, how high it jumps, in model units, and how far its inner edge goes down. */
const JUMPS = { over: 0.8, high: 0.9, sinks: 0.16 };
/** How it rattles once it is down: how fast, and how soon that dies away. */
const RATTLE = { fast: 34, dies: 9 };
/** When a plate gives a little more, in seconds after the blow, how much, and how long that takes. */
const SETTLES = { from: 0.55, to: 1.7, by: 0.3, takes: 0.1 };
/** Under the floor's picture by this much, a plate that lies flat is not seen, in model units. */
const UNDER = 0.05;
/** The one that stands, in radians, seconds and model units: how far it leans at first, how long it flies, how long it takes to fall over, how high it is thrown, and how long after the blow it is first seen. */
const STANDS = { lean: 1.33, flies: 0.42, falls: 0.42, high: 3.4, shows: 0.05 };

/** How it rocks on its edge before that: how far in the end, in radians, and how fast. */
const ROCKS = { far: 0.13, fast: 17 };

/** One plate, and how it gives way. */
interface Plate {
  /** The middle of its inner edge, and the way out from the blow. */
  readonly inner: Vector3;
  readonly out: number;
  readonly tips: number;
  readonly aside: number;
  readonly high: number;
  /** When it goes, and when it gives a little more, in seconds after the blow. */
  readonly goes: number;
  readonly settles: number;
  /** Its middle, and whether something stands on it. */
  readonly middle: Vector3;
  held: boolean;
}

const turned = new Quaternion();
const lean = new Quaternion();
const axis = new Vector3();
const place = new Vector3();
const one = new Vector3(1, 1, 1);
const back = new Matrix4();
const pose = new Matrix4();

/**
 * A floor that something heavy has struck: its plates tip up round the blow
 * and settle, and one piece stands on its edge for a while and falls over.
 * Where each is follows from the time alone.
 */
export class Broken {
  readonly slabs: Slabs;
  private readonly plates: readonly Plate[];
  private readonly count: number;
  /** Where the piece that stands comes down, and the way it falls. */
  private readonly stands: { readonly x: number; readonly z: number; readonly way: number };
  private readonly tall: number;

  constructor(
    seed: number,
    reach: number,
    private readonly high: number,
    floor: FloorPicture,
    /** Where the blow is, on the stage. */
    at: Vector3,
    unit: number,
    shadow: boolean,
    /** The way the camera looks: the piece that stands keeps out of that. */
    looks: Vector3,
  ) {
    const random = new ModelRandom(seed);
    random.next();
    const shapes: SlabShape[] = [];
    const plates: Plate[] = [];
    const some = (from: number, to: number): number => from + (to - from) * random.next();
    // No two floors give way alike: how far, in how many pieces, and more to one side.
    const wide = reach * some(0.88, 1.12);
    const [more, by] = [random.next() * Math.PI * 2, some(0.08, 0.2)];
    for (const { from, to, count, gives, tips } of RINGS) {
      const n = Math.round(count + some(-1, 1.5));
      const turn = random.next() * Math.PI * 2;
      const cuts = Array.from(
        { length: n },
        (_, i) => turn + ((i + some(-STRAYS.cut, STRAYS.cut)) / n) * Math.PI * 2,
      );
      const [ins, outs] = [from, to].map((ring) =>
        cuts.map((cut) => {
          const far =
            wide *
            ring *
            (1 + by * Math.cos(cut - more)) *
            some(1 - STRAYS.corner, 1 + STRAYS.corner);
          return [Math.cos(cut) * far, Math.sin(cut) * far] as const;
        }),
      );
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const [a, b, c, d] = [ins?.[i], outs?.[i], outs?.[j], ins?.[j]];
        if (!a || !b || !c || !d || random.next() > gives) continue;
        // Some are broken across, and the two halves lie each its own way.
        const halves =
          random.next() < SPLITS
            ? [
                [a, b, c],
                [a, c, d],
              ]
            : [[a, b, c, d]];
        for (const corners of halves) {
          shapes.push({ corners, thick: some(0.4, 0.75) });
          const [x, z] = [0, 1].map(
            (k) => corners.reduce((sum, at) => sum + (at[k] ?? 0), 0) / corners.length,
          );
          const middle = new Vector3(x, 0, z);
          const inner = middle.clone().multiplyScalar(Math.hypot(a[0], a[1]) / middle.length());
          plates.push({
            ...{ inner, middle, held: false },
            out: Math.atan2(inner.z, inner.x) + some(-0.3, 0.3),
            tips: tips * some(0.35, 1.3),
            aside: some(-0.16, 0.16),
            high: high * JUMPS.high * some(0.3, 1),
            goes: inner.length() * some(0.7, 1.4),
            settles: some(SETTLES.from, SETTLES.to),
          });
        }
      }
    }
    this.plates = plates;
    // To one side of the blow, as the camera sees it, and clear of most of the plates.
    const side = random.next() < 0.5 ? -1 : 1;
    const way = Math.atan2(-looks.z, -looks.x) + side * some(1.25, 1.75);
    this.stands = { x: Math.cos(way) * wide * 0.9, z: Math.sin(way) * wide * 0.9, way };
    this.tall = some(1.5, 2.1);
    const half = some(0.9, 1.3);
    shapes.push({
      corners: [
        [-half, 0],
        [-half * 0.7, this.tall * 0.9],
        [half * 0.5, this.tall],
        [half, 0.1],
      ],
      thick: 0.34,
    });
    this.count = shapes.length;
    this.slabs = new Slabs(shapes, floor, at.x, at.z, unit, shadow);
  }

  /**
   * Puts every piece where it is `since` seconds after the blow, with `gone`
   * of the way back to a flat floor. The piece that stands falls over `falls`
   * seconds after it. `lit` says how much light falls at a spot, in model
   * units from the blow.
   */
  pose(
    since: number,
    falls: number,
    gone: number,
    look: Tuning['sceneFloor'],
    lit: (x: number, z: number) => number,
  ): void {
    const { slabs, plates } = this;
    slabs.mesh.visible = since >= 0 && gone < 1;
    if (!slabs.mesh.visible) return;
    const left = 1 - gone;
    plates.forEach((plate, i) => {
      const { inner, out, aside, high } = plate;
      const t = since - plate.goes / look.runs;
      if (t < 0 || plate.held) {
        slabs.set(i, null, 1, 1);
        return;
      }
      const hop = look.hopMs / 1000;
      const u = Math.min(1, t / hop);
      const tips = this.tipped(plate, t, u, hop) * left;
      // The axis runs along the inner edge, so that the outer one comes up.
      axis.set(-Math.sin(out), 0, Math.cos(out));
      turned.setFromAxisAngle(axis, tips);
      lean.setFromAxisAngle(place.set(Math.cos(out), 0, Math.sin(out)), aside * u * left);
      turned.multiply(lean);
      const sunk = (JUMPS.sinks * u + (gone > 0 ? UNDER : 0)) * (gone > 0 ? 1 : left);
      place.set(inner.x, high * 4 * u * (1 - u) - sunk, inner.z);
      pose.compose(place, turned, one).multiply(back.makeTranslation(-inner.x, 0, -inner.z));
      const light = lit(inner.x, inner.z) * shadeOf(pose, look);
      slabs.set(i, pose, light, light * look.edge);
    });
    this.stand(since, since - falls, gone, look, lit);
  }

  /** Holds down whatever something stands on: `at` is a point on the stage. */
  hold(at: Vector3): void {
    const { position, scale } = this.slabs.mesh;
    const [x, z] = [(at.x - position.x) / scale.x, (at.z - position.z) / scale.x];
    for (const plate of this.plates) {
      if (Math.hypot(plate.middle.x - x, plate.middle.z - z) < HELD) plate.held = true;
    }
  }

  /** How far a plate is tipped: it goes too far as it jumps, rattles as it comes down, and gives a little more later on. */
  private tipped({ tips, settles }: Plate, t: number, u: number, hop: number): number {
    const jumps = 1 + JUMPS.over * Math.sin(Math.PI * Math.min(1, u * 1.1));
    const down = Math.max(0, t - hop);
    const shakes = u < 1 ? 0 : 0.35 * Math.exp(-RATTLE.dies * down) * Math.sin(RATTLE.fast * down);
    const later = Math.min(1, Math.max(0, (t - settles) / SETTLES.takes));
    return tips * (Math.min(1, u * 2.2) * jumps + shakes - SETTLES.by * later * later);
  }

  /** The piece that lands on its edge, stands, and falls over outward. */
  private stand(
    since: number,
    over: number,
    gone: number,
    look: Tuning['sceneFloor'],
    lit: (x: number, z: number) => number,
  ): void {
    const { x, z, way } = this.stands;
    const { lean: leans, flies, falls, high, shows } = STANDS;
    if (since < shows) {
      // The plates round it are not up yet: it would lie there alone.
      this.slabs.set(this.count - 1, null, 1, 1);
      return;
    }
    const u = Math.min(1, since / flies);
    const [px, pz] = [x * (0.25 + 0.75 * u), z * (0.25 + 0.75 * u)];
    // It rocks from when it lands, farther each time, until it goes over.
    const down = Math.max(0, since - flies);
    const until = Math.max(1e-6, since - over - flies);
    const rocks = ROCKS.far * (0.4 + (0.6 * down) / until) * Math.sin(ROCKS.fast * down);
    const goes = Math.min(1, Math.max(0, over / falls));
    const flat =
      goes >= 1
        ? 0.05 * Math.exp(-9 * (over - falls)) * Math.abs(Math.sin(16 * (over - falls)))
        : 0;
    const angle = (leans + (over < 0 ? rocks : rocks * (1 - goes))) * (1 - goes * goes) + flat;
    // It turns over in the air, and lies the way it is thrown.
    axis.set(-Math.sin(way), 0, Math.cos(way));
    turned.setFromAxisAngle(axis, angle + (1 - u) * 5);
    turned.multiply(lean.setFromAxisAngle(place.set(0, 1, 0), Math.PI / 2 - way));
    const thick = 0.34;
    const rest = thick * Math.cos(Math.min(Math.PI / 2, angle)) + 0.02;
    place.set(px, this.high * high * 4 * u * (1 - u) + rest - gone * (thick + 0.1), pz);
    pose.compose(place, turned, one);
    const light = lit(px, pz) * shadeOf(pose, look);
    this.slabs.set(this.count - 1, pose, light * 1.3, light * look.edge);
  }

  /** How long the piece that stands takes to fall over, in seconds. */
  static readonly fallsFor = STANDS.falls;

  /** Where that one lies once it has, on the stage. */
  fallen(out: Vector3): Vector3 {
    const { x, z } = this.stands;
    const { position, scale } = this.slabs.mesh;
    return out.set(position.x + x * scale.x, scale.x * 0.4, position.z + z * scale.x);
  }

  dispose(): void {
    this.slabs.dispose();
  }
}
