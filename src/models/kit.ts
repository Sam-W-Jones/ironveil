import { Matrix4, Vector3 } from 'three';
import type { Point } from './hull';
import { addHull, type Plate, type PlateOptions } from './plates';
import { ModelRandom } from './random';
import type { Role } from './roles';
import { addCylinder, addJoint, addLathe, addTube, type LatheOptions, type Turned } from './round';
import { B } from './shapes';
import { Surface } from './surface';

/** Where something leaves a piece: exhaust from a nozzle, or shots from a muzzle. */
export interface Opening {
  readonly at: Vector3;
  /** The way it leaves, as a unit vector. */
  readonly direction: Vector3;
  /** A nozzle's radius, or how large a muzzle's flash is beside a usual one. */
  readonly size: number;
}

/** Lettering laid flat on a plate. */
export interface Decal {
  /** The words, with `|` between two lines. */
  readonly text: string;
  /** Dark lettering for a pale plate, rather than pale for a dark one. */
  readonly dark: boolean;
  /** From a unit square facing +z to the lettering's place and size on the piece. */
  readonly place: Matrix4;
}

export interface DecalOptions {
  /** The way the top of the letters points: up unless given. */
  readonly up?: Point;
  /** How far to shift the lettering along itself. */
  readonly x?: number;
  readonly y?: number;
  /** How far to turn it, in radians. */
  readonly rot?: number;
  readonly dark?: boolean;
}

const TAU = Math.PI * 2;

/**
 * Builds one rigid piece of a mech in code: plates, tubes and bearings, all
 * drawn into one set of triangles. Lengths are in model units, of which a
 * mech stands about ten tall, with y up, the mech facing +z and its own left
 * at +x. See `Surface` for `at`, `both` and `along`, which move and mirror
 * what is drawn inside them. Give the same seed and calls, and the piece
 * comes out the same.
 */
export class Kit extends Surface {
  readonly decals: Decal[] = [];
  readonly nozzles: Opening[] = [];
  readonly muzzles: Opening[] = [];

  constructor(
    seed: number,
    private readonly random = new ModelRandom(seed),
  ) {
    super();
    // A generator handed over by another kit starts again on this kit's seed.
    random.reseed(seed);
  }

  /**
   * An armour plate: the hull of `points`, chamfered by `chamfer` (0.045
   * unless given) and panelled. Returns its faces, for `decal`.
   */
  hull(role: Role, points: readonly Point[], chamfer?: number, options?: PlateOptions): Plate[] {
    this.solid += 1;
    return addHull(this, this.random, role, points, chamfer, options);
  }

  /** An outline of [radius, y] steps turned about the y axis, with 28 sides unless given. */
  lathe(role: Role, outline: readonly Turned[], segments?: number, options?: LatheOptions): void {
    this.solid += 1;
    addLathe(this, role, outline, segments, options);
  }

  /** A cylinder from `a` to `b`, of radius `r0` at the start and `r1` (the same unless given) at the end. */
  cyl(
    role: Role,
    a: Point,
    b: Point,
    r0: number,
    r1?: number,
    segments?: number,
    options?: LatheOptions,
  ): void {
    this.solid += 1;
    addCylinder(this, role, a, b, r0, r1, segments, options);
  }

  /** A joint's round bearing from `a` to `b`, its nut at `b`. */
  joint(a: Point, b: Point, r: number): void {
    this.solid += 1;
    addJoint(this, a, b, r);
  }

  /** A hydraulic piston: a dark sleeve from `a` and a thinner steel rod on to `b`. */
  piston(a: Point, b: Point, r: number): void {
    const [x, y, z] = new Vector3(...a).lerp(new Vector3(...b), 0.55).toArray();
    this.cyl('dark', a, [x, y, z], r * 1.5, r * 1.5, 14);
    this.cyl('steel', [x, y, z], b, r * 0.8, r * 0.8, 12);
  }

  /** A ribbed hose of radius `r` through `points`, with a rib every `step` (0.032 unless given). */
  tube(role: Role, points: readonly Point[], r: number, step?: number): void {
    this.solid += 1;
    addTube(this, role, points, r, step);
  }

  /** A grille `w` wide and `h` high facing +z, with `n` slats. */
  vent(w: number, h: number, n: number): void {
    this.hull('dark', B(w, h, 0.06), 0.012, { a: 0, v: 0.5 });
    for (let i = 0; i < n; i++) {
      this.at([0, -h / 2 + ((i + 0.5) * h) / n, 0.035], [0.6, 0, 0], () =>
        this.hull('steel', B(w * 0.88, 0.012, (h / n) * 0.85), 0.004, { a: 0, v: 0.8 }),
      );
    }
  }

  /** A thruster of radius `r`, `len` long, blowing toward +y. It also marks where its flame starts. */
  nozzle(r: number, len: number, vanes = 20): void {
    // From the outside in: the bell, its steel lip, the lining, the hot throat.
    const bell: Turned[] = [
      [r * 0.6, 0],
      [r * 0.84, len * 0.12],
      [r * 0.86, len * 0.38],
    ];
    const lip: Turned[] = [
      [r * 0.86, len * 0.38],
      [r * 0.98, len * 0.42],
      [r, len * 0.55],
      [r, len * 0.93],
      [r * 0.95, len],
      [r * 0.84, len],
      [r * 0.8, len * 0.92],
    ];
    const lining: Turned[] = [
      [r * 0.8, len * 0.92],
      [r * 0.77, len * 0.5],
    ];
    const throat: Turned[] = [
      [r * 0.77, len * 0.52],
      [r * 0.24, len * 0.36],
    ];
    this.lathe('dark', bell, 32);
    this.lathe('steel', lip, 36);
    this.lathe('dark', lining, 36, { v: 0.7 });
    this.lathe('glow', throat, 36);
    for (let i = 0; i < vanes; i++) {
      const a = (i / vanes) * TAU;
      this.at([Math.cos(a) * r * 0.52, len * 0.53, Math.sin(a) * r * 0.52], [0, -a, 0], () =>
        this.at([0, 0, 0], [0, 0, 0.24], () =>
          this.hull('dark', B(r * 0.56, 0.05, r * 0.052), 0.008, { a: 0, v: 0.8 }),
        ),
      );
    }
    const cone: Turned[] = [
      [r * 0.27, len * 0.36],
      [r * 0.25, len * 0.6],
      [r * 0.16, len * 0.68],
    ];
    const tip: Turned[] = [
      [r * 0.16, len * 0.68],
      [r * 0.1, len * 0.62],
      [0, len * 0.62],
    ];
    this.lathe('dark', cone, 20);
    this.lathe('steel', tip, 20);
    this.nozzles.push(this.opening([0, len * 0.6, 0], [0, 1, 0], r * 0.72));
  }

  /** Marks where shots leave, and which way. Draws nothing. */
  muzzle(at: Point, direction: Point = [0, 0, 1], size = 1): void {
    this.muzzles.push(this.opening(at, direction, size));
  }

  /** Marks where a flame comes out, and which way. Draws nothing: `nozzle` draws a whole thruster. */
  flame(at: Point, direction: Point, size: number): void {
    this.nozzles.push(this.opening(at, direction, size));
  }

  private opening(at: Point, direction: Point, size: number): Opening {
    return {
      at: new Vector3(...at).applyMatrix4(this.place),
      direction: new Vector3(...direction).transformDirection(this.place),
      size,
    };
  }

  /**
   * Letters on whichever of a hull's faces points most toward `toward`, in a
   * space `width` by `height`. Give the hull `plain`, so that no panel gap
   * runs under them.
   */
  decal(
    plates: readonly Plate[],
    toward: Point,
    text: string,
    width: number,
    height: number,
    options: DecalOptions = {},
  ): void {
    const way = new Vector3(...toward).normalize();
    // A sliver of a face is passed over for a real one that points nearly as well.
    const fit = (p: Plate): number => p.normal.dot(way) * (p.area > 0.03 ? 1 : 0.5);
    const face = plates.reduce((best, p) => (fit(p) > fit(best) ? p : best));
    const normal = face.normal.clone().transformDirection(this.place);
    const up = new Vector3(...(options.up ?? [0, 1, 0])).transformDirection(this.place);
    up.addScaledVector(normal, -up.dot(normal)).normalize();
    const right = up.clone().cross(normal);
    const at = face.centre
      .clone()
      .addScaledVector(face.normal, face.height + 0.012)
      .applyMatrix4(this.place)
      .addScaledVector(right, options.x ?? 0)
      .addScaledVector(up, options.y ?? 0);
    const turn = options.rot ?? 0;
    const x = right.clone().multiplyScalar(Math.cos(turn)).addScaledVector(up, Math.sin(turn));
    const y = normal.clone().cross(x);
    const place = new Matrix4()
      .makeBasis(x, y, normal)
      .setPosition(at)
      .scale(new Vector3(width, height, 1));
    this.decals.push({ text, dark: options.dark ?? false, place });
  }
}
