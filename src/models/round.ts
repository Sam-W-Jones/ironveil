import { CatmullRomCurve3, Vector3 } from 'three';
import type { Point } from './hull';
import type { Role } from './roles';
import type { Surface } from './surface';

/** One step of a turned shape's outline: how far out from the axis, and how far along it. */
export type Turned = readonly [radius: number, y: number];

export interface LatheOptions {
  /** Brightness, as a multiple of the role's colour: 1 unless given. */
  readonly v?: number;
  /** Flat sides instead of a rounded surface: with 6 or 8 segments, a nut or an octagonal barrel. */
  readonly flat?: boolean;
  /** How far round the first side starts, in sides: 0.5 puts a flat where a corner would be. */
  readonly ph?: number;
}

const TAU = Math.PI * 2;

/**
 * Turns an outline around the y axis, as a lathe would. The surface is
 * smooth around the axis and hard-edged along it, and very short steps are
 * drawn brighter, so that small chamfers catch the light. An outline that
 * runs up the outside, then back down the inside, makes a tube.
 */
export function addLathe(
  surface: Surface,
  role: Role,
  outline: readonly Turned[],
  segments = 28,
  options: LatheOptions = {},
): void {
  const { v = 1, flat = false, ph = 0 } = options;
  for (let i = 0; i < outline.length - 1; i++) {
    const [r0, y0] = outline[i];
    const [r1, y1] = outline[i + 1];
    const length = Math.hypot(r1 - r0, y1 - y0);
    if (length < 1e-6) continue;
    const out = (y1 - y0) / length;
    const up = -(r1 - r0) / length;
    const shade = v * (length < 0.05 ? 1.9 : 1);
    const point = (r: number, y: number, a: number): Vector3 =>
      new Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    for (let k = 0; k < segments; k++) {
      const a = ((k + ph) / segments) * TAU;
      const b = ((k + 1 + ph) / segments) * TAU;
      const p0 = point(r0, y0, a);
      const p1 = point(r1, y1, a);
      const p2 = point(r1, y1, b);
      const p3 = point(r0, y0, b);
      const na = point(out, up, a);
      const nb = point(out, up, b);
      // A side that closes to a point on the axis is one triangle, not two.
      if (r1 > 1e-5) surface.tri(role, p0, p1, p2, shade, flat ? undefined : [na, na, nb]);
      if (r0 > 1e-5) surface.tri(role, p0, p2, p3, shade, flat ? undefined : [na, nb, nb]);
    }
  }
}

/** A cylinder from `a` to `b`, `r0` wide at the start and `r1` at the end, with chamfered rims. */
export function addCylinder(
  surface: Surface,
  role: Role,
  a: Point,
  b: Point,
  r0: number,
  r1 = r0,
  segments = 24,
  options: LatheOptions = {},
): void {
  const rim = Math.min(0.03, r0 * 0.25);
  surface.along(a, b, (length) =>
    addLathe(
      surface,
      role,
      [
        [0, 0],
        [r0 - rim, 0],
        [r0, rim],
        [r1, length - rim],
        [r1 - rim, length],
        [0, length],
      ],
      segments,
      options,
    ),
  );
}

/** A joint's bearing from `a` to `b`: a dark drum with a steel ring and a nut on its end. */
export function addJoint(surface: Surface, a: Point, b: Point, r: number): void {
  surface.along(a, b, (l) => {
    const drum: Turned[] = [
      [0, 0],
      [r * 0.9, 0],
      [r, 0.03],
      [r, l - 0.03],
      [r * 0.9, l],
      [r * 0.72, l],
      [r * 0.72, l - 0.05],
      [0, l - 0.05],
    ];
    const ring: Turned[] = [
      [r * 0.66, l - 0.05],
      [r * 0.66, l + 0.01],
      [r * 0.5, l + 0.01],
      [r * 0.5, l - 0.05],
    ];
    const nut: Turned[] = [
      [r * 0.32, l - 0.05],
      [r * 0.3, l],
      [0, l],
    ];
    addLathe(surface, 'dark', drum, 28);
    addLathe(surface, 'steel', ring, 28);
    addLathe(surface, 'steel', nut, 6, { flat: true });
  });
}

/** How many sides a hose has. */
const HOSE_SIDES = 10;

/** A ribbed hose of radius `r` through `points`, with a rib every `step`. */
export function addTube(
  surface: Surface,
  role: Role,
  points: readonly Point[],
  r: number,
  step = 0.032,
): void {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  const count = Math.max(10, Math.round(curve.getLength() / step));
  const frames = curve.computeFrenetFrames(count, false);
  const rings: { at: Vector3; out: Vector3 }[][] = [];
  for (let i = 0; i <= count; i++) {
    const middle = curve.getPointAt(i / count);
    const radius = r * (i % 2 ? 1 : 0.82);
    const ring: { at: Vector3; out: Vector3 }[] = [];
    for (let k = 0; k < HOSE_SIDES; k++) {
      const a = (k / HOSE_SIDES) * TAU;
      const out = frames.normals[i]
        .clone()
        .multiplyScalar(Math.cos(a))
        .addScaledVector(frames.binormals[i], Math.sin(a));
      ring.push({ at: middle.clone().addScaledVector(out, radius), out });
    }
    rings.push(ring);
  }
  for (let i = 0; i < count; i++) {
    const shade = i % 2 ? 1.5 : 0.8;
    for (let k = 0; k < HOSE_SIDES; k++) {
      const next = (k + 1) % HOSE_SIDES;
      const p0 = rings[i][k];
      const p1 = rings[i][next];
      const p2 = rings[i + 1][next];
      const p3 = rings[i + 1][k];
      surface.tri(role, p0.at, p1.at, p2.at, shade, [p0.out, p1.out, p2.out]);
      surface.tri(role, p0.at, p2.at, p3.at, shade, [p0.out, p2.out, p3.out]);
    }
  }
}
