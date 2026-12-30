import { Vector3 } from 'three';
import type { Kit } from '../models/kit';
import type { ModelRandom } from '../models/random';
import type { Role } from '../models/roles';
import type { Turned } from '../models/round';
import { B } from '../models/shapes';

/**
 * One block of cover, in its kit's units, as its form sees it: `length`
 * along x and `depth` along z, with its foot at 0 and its lid at `height`.
 * The camera leans but never turns, so of a block's sides only the one toward
 * +z is ever seen. A block that runs up the screen is written along x like
 * any other and turned, so `end` says that the side in view is the one at +x.
 */
export interface CoverBlock {
  readonly length: number;
  readonly height: number;
  readonly depth: number;
  readonly end: boolean;
  /**
   * How much longer a thing must be along x, and along z, to look as long as
   * it is wide: the room is stretched along its y (see space.ts).
   */
  readonly sx: number;
  readonly sz: number;
  /** The block's own, for paints and small differences. */
  readonly random: ModelRandom;
}

export type CoverForm = (kit: Kit, block: CoverBlock) => void;

/** The three paints of a place, by the roles coverSkin.ts gives them. */
export const PAINTS: readonly Role[] = ['light', 'accent', 'plate'];

/** A plate with no panels of its own. */
const PLAIN = { a: 0 } as const;

/** From one place to another along an axis. */
export type Span = readonly [from: number, to: number];

/** One of a list, as the block's own numbers have it. */
export const pick = <T>(random: ModelRandom, from: readonly T[]): T =>
  from[Math.min(from.length - 1, Math.floor(random.next() * from.length))];

/** A plain box between two corners, or nothing where there is no room for one. `v` is its brightness beside its role's own. */
export function slab(
  kit: Kit,
  role: Role,
  [x0, x1]: Span,
  [y0, y1]: Span,
  [z0, z1]: Span,
  v = 1,
  chamfer = 0.025,
): void {
  if (x1 - x0 < 0.01 || y1 - y0 < 0.001 || z1 - z0 < 0.01) return;
  kit.hull(
    role,
    B(x1 - x0, y1 - y0, z1 - z0, { x: (x0 + x1) / 2, y: y0, z: (z0 + z1) / 2 }),
    chamfer,
    { ...PLAIN, v },
  );
}

/** Evenly spread places along a length, about its middle: as many as fit `pitch` apart, and at least `least`. */
export function spaced(length: number, pitch: number, least = 1): number[] {
  const count = Math.max(least, Math.round(length / pitch));
  return Array.from({ length: count }, (_, i) => ((i + 0.5) / count - 0.5) * length);
}

/** A rail right round the lid's edge, which makes the lid exactly as wide and deep as the block. */
export function rim(kit: Kit, role: Role, block: CoverBlock, wide: number, thick = 0.1): void {
  const { length: l, depth: d, height: h, sx, sz } = block;
  const across = Math.min(wide * sz, d * 0.3);
  const along = Math.min(wide * sx, l * 0.3);
  const y = [h - thick, h] as const;
  for (const side of [-1, 1]) {
    const z = side < 0 ? ([-d / 2, -d / 2 + across] as const) : ([d / 2 - across, d / 2] as const);
    slab(kit, role, [-l / 2, l / 2], y, z);
    const x = side < 0 ? ([-l / 2, -l / 2 + along] as const) : ([l / 2 - along, l / 2] as const);
    slab(kit, role, x, y, [-d / 2 + across, d / 2 - across]);
  }
}

/** Runs `draw` on the side in view: x along it from its middle, y up it from the floor, z out of it. `wide` is its width. */
export function onFront(kit: Kit, block: CoverBlock, draw: (wide: number) => void): void {
  const { length: l, depth: d, end } = block;
  if (end) kit.at([l / 2, 0, 0], [0, Math.PI / 2, 0], () => draw(d));
  else kit.at([0, 0, d / 2], 0, () => draw(l));
}

/**
 * Corrugated sheet facing up: folds that run along z from `z0` to `z1`, each
 * a flat ridge between two slopes, with their tops at `y`.
 */
export function corrugated(
  kit: Kit,
  role: Role,
  [x0, x1]: Span,
  y: number,
  [z0, z1]: Span,
  fold = 0.2,
  deep = 0.045,
): void {
  const count = Math.max(1, Math.round((x1 - x0) / fold));
  const step = (x1 - x0) / count;
  const strip = (a: number, ya: number, b: number, yb: number, shade: number): void =>
    kit.poly(
      role,
      [
        new Vector3(a, ya, z1),
        new Vector3(b, yb, z1),
        new Vector3(b, yb, z0),
        new Vector3(a, ya, z0),
      ],
      shade,
    );
  for (let i = 0; i < count; i++) {
    const at = x0 + i * step;
    const low = y - deep;
    strip(at, low, at + step * 0.3, low, 0.62);
    strip(at + step * 0.3, low, at + step * 0.42, y, 0.8);
    strip(at + step * 0.42, y, at + step * 0.88, y, 1.02);
    strip(at + step * 0.88, y, at + step, low, 0.8);
  }
}

/** A webbing strap laid over the lid along z at `x`, `wide` across and down the front, with its ratchet on top. */
export function strapAcross(kit: Kit, block: CoverBlock, x: number, wide = 0.09): void {
  const { depth: d, height: h } = block;
  slab(
    kit,
    'ink',
    [x - wide / 2, x + wide / 2],
    [h - 0.02, h + 0.02],
    [-d / 2 + 0.03, d / 2],
    1,
    0.008,
  );
  slab(kit, 'ink', [x - wide / 2, x + wide / 2], [0.12, h - 0.02], [d / 2 - 0.05, d / 2], 1, 0.008);
  const z = d * (block.random.next() - 0.5) * 0.4;
  slab(
    kit,
    'steel',
    [x - wide * 0.8, x + wide * 0.8],
    [h + 0.01, h + 0.05],
    [z - 0.09, z + 0.09],
    0.9,
    0.015,
  );
}

/** The same, laid along x at `z`. */
export function strapAlong(kit: Kit, block: CoverBlock, z: number, wide = 0.12): void {
  const { length: l, height: h } = block;
  slab(kit, 'ink', [-l / 2, l / 2], [h - 0.02, h + 0.02], [z - wide / 2, z + wide / 2], 1, 0.008);
}

/** Something round about the y axis at `at`, `outline` in steps of [radius, height]: it looks round from above. */
export function round(
  kit: Kit,
  role: Role,
  { sx, sz }: CoverBlock,
  at: Spot,
  outline: readonly Turned[],
  segments: number,
  v = 1,
): void {
  kit.at([at[0], 0, at[1]], 0, () => kit.lathe(role, outline, segments, { v }), [sx, 1, sz]);
}

/** How a round piece is drawn: its sides (20 unless given), its brightness, and whether the sides show, as on a nut. */
interface RoundOptions {
  readonly sides?: number;
  readonly v?: number;
  readonly flat?: boolean;
}

/** A place on the block, seen from above. */
export type Spot = readonly [x: number, z: number];

/** A flat round plate from `y0` up to `y1`, its edge broken. */
export function disc(
  kit: Kit,
  role: Role,
  { sx, sz }: CoverBlock,
  at: Spot,
  r: number,
  [y0, y1]: Span,
  { sides = 20, v = 1, flat = false }: RoundOptions = {},
): void {
  const edge = Math.min(0.02, r * 0.3, (y1 - y0) * 0.6);
  const outline: Turned[] = [
    [r, y0],
    [r, y1 - edge],
    [r - edge, y1],
    [0, y1],
  ];
  kit.at([at[0], 0, at[1]], 0, () => kit.lathe(role, outline, sides, { v, flat }), [sx, 1, sz]);
}

/** A round band from `y0` up to `y1`, open in the middle. */
export function ring(
  kit: Kit,
  role: Role,
  { sx, sz }: CoverBlock,
  at: Spot,
  [inner, outer]: Span,
  [y0, y1]: Span,
  { sides = 20, v = 1, flat = false }: RoundOptions = {},
): void {
  const edge = Math.min(0.02, (outer - inner) * 0.3);
  const outline: Turned[] = [
    [outer, y0],
    [outer, y1 - edge],
    [outer - edge, y1],
    [inner + edge, y1],
    [inner, y1 - edge],
    [inner, y0],
  ];
  kit.at([at[0], 0, at[1]], 0, () => kit.lathe(role, outline, sides, { v, flat }), [sx, 1, sz]);
}

/** Bolt heads, six-sided, standing at `y`. */
export function bolts(
  kit: Kit,
  block: CoverBlock,
  places: readonly Spot[],
  y: number,
  r = 0.045,
): void {
  for (const at of places) {
    disc(kit, 'steel', { ...block, sx: 1, sz: 1 }, at, r, [y, y + 0.042], { sides: 6, flat: true });
  }
}

/** A ring of `count` places round `at`, seen as a circle. */
export const circle = ({ sx, sz }: CoverBlock, at: Spot, r: number, count: number): Spot[] =>
  Array.from({ length: count }, (_, i) => {
    const turn = ((i + 0.5) / count) * Math.PI * 2;
    return [at[0] + Math.cos(turn) * r * sx, at[1] + Math.sin(turn) * r * sz];
  });
/** The four corners of a rectangle about the middle. */
export const corners = (x: number, z: number): [number, number][] => [
  [-x, -z],
  [x, -z],
  [x, z],
  [-x, z],
];

/** A flat lid `across` by `deep` about `at`, with a round well of radius `r` in it that goes down to `floor`. */
export function lidWithWell(
  kit: Kit,
  role: Role,
  { height: h, sx, sz }: CoverBlock,
  at: Spot,
  [across, deep]: Span,
  r: number,
  floor: number,
): void {
  const [halfX, halfZ] = [across / 2, deep / 2];
  // The corners' own angles are among the rest, so that the outline keeps its corners.
  const own = corners(halfX, halfZ).map(([x, z]) => Math.atan2(z / sz, x / sx));
  const turns = [...Array.from({ length: 28 }, (_, i) => (i / 28) * Math.PI * 2 - Math.PI), ...own]
    .sort((a, b) => a - b)
    .filter((turn, i, all) => i === 0 || turn - all[i - 1] > 0.02 || own.includes(turn));
  const inner = (turn: number, y: number, by: number): Vector3 =>
    new Vector3(at[0] + Math.cos(turn) * by * sx, y, at[1] + Math.sin(turn) * by * sz);
  const outer = (turn: number, y: number, inset: number): Vector3 => {
    const [x, z] = [Math.cos(turn) * sx, Math.sin(turn) * sz];
    const reach = Math.min(
      (halfX - inset) / Math.abs(x || 1e-9),
      (halfZ - inset) / Math.abs(z || 1e-9),
    );
    return new Vector3(at[0] + x * reach, y, at[1] + z * reach);
  };
  turns.forEach((a, i) => {
    const b = i + 1 < turns.length ? turns[i + 1] : turns[0] + Math.PI * 2;
    const ring = (from: Vector3, to: Vector3, next: Vector3, last: Vector3, shade: number): void =>
      kit.poly(role, [from, to, next, last], shade);
    ring(outer(b, h, 0.025), outer(a, h, 0.025), inner(a, h, r + 0.03), inner(b, h, r + 0.03), 1);
    ring(outer(b, h - 0.025, 0), outer(a, h - 0.025, 0), outer(a, h, 0.025), outer(b, h, 0.025), 2);
    ring(
      outer(b, h - 0.2, 0),
      outer(a, h - 0.2, 0),
      outer(a, h - 0.025, 0),
      outer(b, h - 0.025, 0),
      1,
    );
    ring(
      inner(b, h, r + 0.03),
      inner(a, h, r + 0.03),
      inner(a, h - 0.03, r),
      inner(b, h - 0.03, r),
      1.7,
    );
    ring(inner(b, h - 0.03, r), inner(a, h - 0.03, r), inner(a, floor, r), inner(b, floor, r), 0.6);
  });
}
