import { Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import type { PlaceId } from '../data/modelIds';
import type { Point } from '../models/hull';
import type { Kit } from '../models/kit';
import { ModelRandom } from '../models/random';
import type { Role } from '../models/roles';
import { B } from '../models/shapes';
import type { Skin } from '../models/skin';
import type { BlockSize } from './blocks';

/**
 * The walls of each kind of place. Bullets stop at a wall's rectangle, so
 * whatever it is made of, its top reaches exactly that far at that height,
 * and nothing stands out past it. The corrugation, the pipes and the rock
 * all lie within.
 */

/** A wall that runs along x, about the middle of its foot. */
interface Run {
  readonly length: number;
  readonly thick: number;
  readonly height: number;
  /** Whether its long side, toward +z, can be seen, as that of a wall across the room can. */
  readonly front: boolean;
}

/**
 * How bright each piece is, as a multiple of its role's colour. Tops lie
 * under the lights and need far less than fronts, which face away from most
 * of them. Lit, none is as bright as a mech.
 */
const LIGHT = {
  top: 0.2,
  post: 0.24,
  front: 1.1,
  panel: 0.28,
  deep: 0.12,
  dark: 0.25,
  rock: 0.05,
  stone: 0.3,
} as const;

/** A plain bar or plate, with no panels cut into it. */
const plain = (kit: Kit, role: Role, box: readonly Point[], v: number): void =>
  void kit.hull(role, box, 0.025, { a: 0, v });

/** A stretch between two posts, and the posts' places. */
function baysOf(
  length: number,
  size: number,
): { step: number; from: (i: number) => number; count: number } {
  const count = Math.max(1, Math.round(length / size));
  const step = length / count;
  return { count, step, from: (i) => -length / 2 + i * step };
}

/** Runs `draw` at every post, moved in at the wall's two ends so that it stays inside them. */
function eachPost(length: number, size: number, wide: number, draw: (x: number) => void): void {
  const { count, from } = baysOf(length, size);
  const most = length / 2 - wide / 2;
  for (let i = 0; i <= count; i++) draw(Math.min(most, Math.max(-most, from(i))));
}

/** One fold of a corrugated sheet: how far along it each corner is, as a share, and how far down, 0 or 1. */
const FOLD = [
  [0, 0],
  [0.32, 0],
  [0.5, 1],
  [0.82, 1],
] as const;

/** The corners of a corrugated sheet from one place to another: where each is, and how far down. */
function foldsOf(from: number, to: number): [x: number, down: number][] {
  const count = Math.max(1, Math.round((to - from) / 0.4));
  const wide = (to - from) / count;
  const corners = Array.from({ length: count }, (_, i) =>
    FOLD.map(([along, down]): [number, number] => [from + (i + along) * wide, down]),
  );
  return [...corners.flat(), [to, 0]];
}

/** Corrugated sheet between heavy posts, folded over the top and held by a rail along each edge. */
function addSheet(kit: Kit, { length, thick: t, height: h, front }: Run): void {
  const post = 0.44;
  const rail = 0.08;
  const size = 4.4;
  plain(kit, 'dark', B(length, h - 0.14, t - 0.24, { y: 0 }), LIGHT.dark);
  const { count, step, from } = baysOf(length, size);
  const edge = t / 2 - rail;
  const top = (x: number, down: number, z: number): Vector3 =>
    new Vector3(x, h - 0.03 - down * 0.08, z);
  const face = (x: number, down: number, y: number): Vector3 =>
    new Vector3(x, y, t / 2 - 0.02 - down * 0.1);
  for (let bay = 0; bay < count; bay++) {
    const left = from(bay) + post / 2;
    const right = left + step - post;
    const folds = foldsOf(left, right);
    for (let i = 1; i < folds.length; i++) {
      const [a, down] = folds[i - 1];
      const [b, after] = folds[i];
      const shade = down + after === 2 ? 0.75 : 1;
      const over = [top(a, down, edge), top(b, after, edge)];
      over.push(top(b, after, -edge), top(a, down, -edge));
      kit.poly('base', over, LIGHT.top * shade);
      if (!front) continue;
      const before = [face(a, down, 0.05), face(b, after, 0.05)];
      before.push(face(b, after, h - 0.1), face(a, down, h - 0.1));
      kit.poly('base', before, LIGHT.front * shade);
    }
    for (const side of [-1, 1]) {
      const x = (left + right) / 2;
      const z = side * (t / 2 - rail / 2);
      const bar = B(right - left + 0.1, 0.11, rail, { x, y: h - 0.11, z });
      plain(kit, 'light', bar, LIGHT.post);
    }
  }
  // Each post is a beam on end, open on both sides.
  eachPost(length, size, post, (x) => {
    for (const side of [-1, 1]) {
      const z = side * (t / 2 - 0.08);
      plain(kit, 'light', B(post, 0.12, 0.16, { x, y: h - 0.1, z }), LIGHT.post);
      const v = side > 0 ? LIGHT.front : LIGHT.post;
      plain(kit, 'light', B(post, h - 0.1, 0.16, { x, y: 0, z }), v);
    }
    plain(kit, 'light', B(0.14, h, t - 0.2, { x, y: 0 }), LIGHT.post);
  });
}

/** Panels with pipes along the top, and a strip of lit glass along the front. */
function addPiped(kit: Kit, { length, thick: t, height: h, front }: Run): void {
  const collar = 0.24;
  const rail = 0.1;
  plain(kit, 'dark', B(length, h - 0.26, t - 0.28, { y: 0 }), LIGHT.dark);
  const { count, step, from } = baysOf(length, 3.6);
  const pipes = [
    { z: -t * 0.13, r: t * 0.19, role: 'base' as Role, v: LIGHT.top },
    { z: t * 0.21, r: t * 0.095, role: 'steel' as Role, v: LIGHT.deep },
  ];
  for (let bay = 0; bay < count; bay++) {
    const x = from(bay) + step / 2;
    const span = step - collar;
    for (const { z, r, role, v } of pipes) {
      const y = h - 0.03 - r;
      kit.along([x - span / 2, y, z], [x + span / 2, y, z], (long) =>
        kit.lathe(
          role,
          [
            [r, 0],
            [r, long],
          ],
          12,
          { v },
        ),
      );
    }
    for (const side of [-1, 1]) {
      const z = side * (t / 2 - rail / 2);
      plain(kit, 'light', B(step, 0.3, rail, { x, y: h - 0.3, z }), LIGHT.top);
    }
    if (!front) continue;
    // Set in, as the bolts and vents on a panel stand out from it.
    const face = t / 2 - 0.1;
    kit.hull('base', B(span, h * 0.38, 0.1, { x, y: 0.1, z: face }), 0.03, {
      a: 0.1,
      v: LIGHT.panel,
    });
    // The glass is set back between its bars, and its light is the skin's to set: see lightWalls.
    const panes = Math.max(1, Math.round(span / 0.8));
    for (let i = 0; i < panes; i++) {
      const wide = span / panes;
      const at = x - span / 2 + (i + 0.5) * wide;
      kit.hull('eye', B(wide - 0.12, h * 0.09, 0.03, { x: at, y: h * 0.5, z: face }), 0.005, {
        a: 0,
      });
    }
  }
  // Collars hold the pipes, and a rib runs down the front from each.
  eachPost(length, 3.6, collar, (x) => {
    plain(kit, 'light', B(collar, 0.3, t, { x, y: h - 0.28 }), LIGHT.post);
    if (front)
      plain(
        kit,
        'light',
        B(collar, h - 0.1, 0.14, { x, y: 0, z: t / 2 - 0.07 }),
        LIGHT.panel * 1.8,
      );
  });
}

/** Rough rock, broken into facets, behind steel ribs. Its edges at the top are straight, where bullets stop. */
function addRock(kit: Kit, { length, thick: t, height: h, front }: Run): void {
  const rib = 0.34;
  plain(kit, 'dark', B(length, h - 0.3, t - 0.3, { y: 0 }), LIGHT.dark);
  const random = new ModelRandom(Math.round(length * 97));
  const some = (most: number): number => (random.next() - 0.5) * 2 * most;
  // A side wall's slopes face the lamps to either side, so it is kept flatter, or it would shine.
  const rough = front ? 0.12 : 0.03;
  // Across the top from the back, then down the front.
  const rows = front ? 7 : 4;
  const columns = Math.max(2, Math.round(length / 0.5));
  const corner = (x: number, row: number): Vector3 => {
    if (row === 0) return new Vector3(x, h - 0.02, -t / 2);
    if (row === 3) return new Vector3(x, h - 0.02 - random.next() * 0.03, t / 2);
    const across = (row - 1.5) * t * 0.36 + some(0.07);
    if (row < 3) return new Vector3(x, h - 0.03 - random.next() * rough, across);
    const y = (h * (6 - row)) / 3 + (row === 6 ? 0 : some(0.08));
    return new Vector3(x, y, t / 2 - 0.03 - random.next() * 0.16);
  };
  const grid = Array.from({ length: columns + 1 }, (_, i) => {
    const loose = i === 0 || i === columns ? 0 : 0.15;
    const x = -length / 2 + (i * length) / columns;
    return Array.from({ length: rows }, (_unused, row) => corner(x + some(loose), row));
  });
  for (let i = 0; i < columns; i++) {
    for (let row = 0; row < rows - 1; row++) {
      const [a, b, c, d] = [grid[i][row + 1], grid[i + 1][row + 1], grid[i + 1][row], grid[i][row]];
      const light = row > 2 ? LIGHT.stone : LIGHT.rock;
      const facets =
        random.next() > 0.5
          ? [
              [a, b, c],
              [a, c, d],
            ]
          : [
              [a, b, d],
              [b, c, d],
            ];
      for (const facet of facets) kit.poly('decal', facet, light * (0.75 + random.next() * 0.5));
    }
  }
  // Each rib is a pair of plates, over the top and down the front.
  eachPost(length, 3.4, rib, (x) => {
    plain(kit, 'dark', B(rib - 0.06, 0.2, t - 0.04, { x, y: h - 0.24 }), LIGHT.dark);
    if (front)
      plain(kit, 'dark', B(rib - 0.06, h - 0.06, 0.12, { x, y: 0, z: t / 2 - 0.09 }), LIGHT.dark);
    for (const side of [-1, 1]) {
      const at = x + side * (rib / 2 - 0.05);
      plain(kit, 'light', B(0.1, 0.24, t, { x: at, y: h - 0.22 }), LIGHT.post);
      if (front)
        plain(kit, 'light', B(0.1, h - 0.1, 0.12, { x: at, y: 0, z: t / 2 - 0.06 }), LIGHT.front);
    }
  });
}

/** Turns a wall along z to lie along x, as every form is written. */
const either =
  (form: (kit: Kit, run: Run) => void) =>
  (kit: Kit, { width, height, depth }: BlockSize): void => {
    if (width >= depth) form(kit, { length: width, thick: depth, height, front: true });
    else
      kit.at([0, 0, 0], [0, Math.PI / 2, 0], () =>
        form(kit, { length: depth, thick: width, height, front: false }),
      );
  };

/** The walls of each kind of place. The origin is the middle of a wall's foot. */
export const WALL_FORMS: Readonly<Record<PlaceId, (kit: Kit, size: BlockSize) => void>> = {
  yards: either(addSheet),
  halls: either(addPiped),
  deep: either(addRock),
};

/** Lights what is lit in a wall: only the glass strip of the halls. Pieces of cover share the skin. */
export function lightWalls(skin: Skin, place: PlaceId, look: Tuning['floor']): void {
  if (place !== 'halls') return;
  // Next to no strength of its own, so that it colours the glass and nothing else.
  skin.setOwnLight(look.galleryColor, 0.001);
  skin.heat = look.galleryLight;
}
