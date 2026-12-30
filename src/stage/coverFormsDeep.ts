import { Vector3 } from 'three';
import type { Kit } from '../models/kit';
import type { Role } from '../models/roles';
import { bank, desk } from './coverFormsConsoles';
import { bolts, corners, disc, ring, slab, spaced, type CoverBlock, type Span } from './coverParts';

/**
 * The Deep Floor's cover: blocks cut from the rock. The consoles that stand
 * among them are in coverFormsConsoles.ts.
 */

/** How far apart the points round a rock's edge are, and how deep the largest chips in it go. */
const FACET = 0.27;
const CHIP = 0.13;

/**
 * A block sawn from the rock. Its top is flat, and its edge is broken all
 * round into facets, none of which comes in farther than a few pixels: just
 * under the top it is exactly as wide and deep as it is asked to be.
 */
function rock(kit: Kit, block: CoverBlock, [x0, x1]: Span, top: number, [z0, z1]: Span): void {
  const { random, sx, sz } = block;
  const outline: [number, number, number, number][] = [];
  // Round the edge from the back left, clockwise as seen from above: x, z, and the way in.
  const side = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number): void => {
    const length = Math.hypot((bx - ax) / sx, (bz - az) / sz);
    const count = Math.max(2, Math.round(length / FACET));
    for (let i = 0; i < count; i++) {
      const slip = i === 0 ? 0 : (random.next() - 0.5) * 0.5;
      const t = (i + slip) / count;
      outline.push([ax + (bx - ax) * t, az + (bz - az) * t, nx, nz]);
    }
  };
  side(x0, z0, x0, z1, 1, 0);
  side(x0, z1, x1, z1, 0, -1);
  side(x1, z1, x1, z0, -1, 0);
  side(x1, z0, x0, z0, 0, 1);
  const middle = new Vector3((x0 + x1) / 2, top, (z0 + z1) / 2);
  const count = outline.length;
  const small = Math.min(1, (x1 - x0) / sx, (z1 - z0) / sz);
  const rings = outline.map(([x, z, nx, nz], i) => {
    const before = outline[(i + count - 1) % count];
    const corner = before[2] !== nx || before[3] !== nz;
    const chipped = random.next() > 0.8 || corner;
    const back = (chipped ? 0.05 + random.next() * (CHIP - 0.05) : random.next() * 0.035) * small;
    // At a corner both sides come in.
    const [ix, iz] = corner ? [nx + before[2], nz + before[3]] : [nx, nz];
    const at = (inset: number, y: number): Vector3 =>
      new Vector3(x + ix * inset * sx, y, z + iz * inset * sz);
    const bulge = random.next();
    return [
      at(back, top),
      at(corner ? 0.02 * small : 0, top - 0.02 - back * 0.7 - random.next() * 0.03),
      at((0.02 + bulge * 0.05) * small, top * (0.5 + random.next() * 0.16)),
      at((0.03 + random.next() * 0.05) * small, 0),
    ];
  });
  rings.forEach((ring, i) => {
    const next = rings[(i + 1) % count];
    // The flat top, a little uneven in tone where the saw has gone over it.
    kit.tri('base', middle, ring[0], next[0], 0.97 + random.next() * 0.06);
    for (let level = 0; level < 3; level++) {
      const shade = level === 0 ? 1.35 + random.next() * 0.35 : 0.8 + random.next() * 0.35;
      const role: Role = level === 0 ? 'plate' : 'base';
      const flip = random.next() > 0.5;
      const [a, b, c, d] = [ring[level], ring[level + 1], next[level + 1], next[level]];
      if (flip) {
        kit.tri(role, a, b, c, shade);
        kit.tri(role, a, c, d, shade * 0.94);
      } else {
        kit.tri(role, a, b, d, shade);
        kit.tri(role, b, c, d, shade * 0.94);
      }
    }
  });
}

/** A line of the slots that wedges were driven into to split the rock. */
function wedges(kit: Kit, block: CoverBlock, along: 'x' | 'z', at: number, [from, to]: Span): void {
  const { height: h, sx, sz } = block;
  const pitch = 0.24 * (along === 'x' ? sx : sz);
  for (const share of spaced(to - from, pitch)) {
    const spot = (from + to) / 2 + share;
    const [x, z] = along === 'x' ? [spot, at] : [at, spot];
    const [a, b] = along === 'x' ? [0.055 * sx, 0.024 * sz] : [0.024 * sx, 0.055 * sz];
    slab(kit, 'dark', [x - a, x + a], [h - 0.01, h + 0.005], [z - b, z + b], 0.35, 0.004);
  }
}

/** One block of rock, some with a line of wedge slots, some split and slipped. */
function boulder(kit: Kit, block: CoverBlock): void {
  const { length: l, height: h, depth: d, random, sx, sz } = block;
  const [x, z] = [l / 2, d / 2];
  if (random.next() > 0.5 && Math.min(l / sx, d / sz) > 1) {
    const cut = (0.3 + random.next() * 0.1) * l * (random.next() > 0.5 ? 1 : -1);
    const at = cut > 0 ? x - cut : -x - cut;
    rock(kit, block, [-x, at - 0.018 * sx], h - (cut > 0 ? 0 : 0.06), [-z, z]);
    rock(kit, block, [at + 0.018 * sx, x], h - (cut > 0 ? 0.06 : 0), [-z, z]);
    slab(kit, 'dark', [-x + 0.1, x - 0.1], [0, h - 0.2], [-z + 0.1, z - 0.1], 0.4);
    return;
  }
  rock(kit, block, [-x, x], h, [-z, z]);
  wedges(kit, block, 'x', (random.next() > 0.5 ? 1 : -1) * z * 0.52, [
    -x + 0.18 * sx,
    x - 0.18 * sx,
  ]);
}

/** Rock pinned with steel: a collar bolted round it, so that it holds. */
function pinned(kit: Kit, block: CoverBlock): void {
  const { length: l, height: h, depth: d, sx } = block;
  const [x, z] = [l / 2, d / 2];
  rock(kit, block, [-x, x], h - 0.02, [-z, z]);
  const places = spaced(l * 0.96, 1.5 * sx, l / sx > 1.25 ? 2 : 1);
  for (const at of places) {
    const half = Math.min(0.12 * sx, l * 0.12);
    slab(kit, 'steel', [at - half, at + half], [h - 0.03, h + 0.02], [-z + 0.02, z], 0.62, 0.015);
    slab(kit, 'steel', [at - half, at + half], [0.1, h + 0.005], [z - 0.05, z], 0.62, 0.015);
    bolts(
      kit,
      block,
      [-0.74, -0.25, 0.25, 0.74].map((share) => [at, share * z] as const),
      h + 0.015,
      Math.min(0.05, half * 0.45),
    );
  }
  if (places.length < 2) return;
  const lift = (places[0] + places[1]) / 2;
  // An eye to lift it by.
  disc(kit, 'dark', block, [lift, 0], 0.1, [h - 0.03, h - 0.012], { sides: 14, v: 0.5 });
  ring(kit, 'steel', block, [lift, 0], [0.05, 0.085], [h - 0.02, h + 0.03], { sides: 14, v: 0.7 });
}

/** A length of rock, sawn across into two or more. */
function sawn(kit: Kit, block: CoverBlock): void {
  const { length: l, height: h, depth: d, random, sx } = block;
  const [x, z] = [l / 2, d / 2];
  const cuts = spaced(l, 1.9 * sx, l / sx > 1.8 ? 2 : 1);
  const edges = [
    -x,
    ...cuts.slice(1).map((at, i) => (at + cuts[i]) / 2 + (random.next() - 0.5) * 0.5 * sx),
    x,
  ];
  if (cuts.length > 1)
    slab(kit, 'dark', [-x + 0.1, x - 0.1], [0, h - 0.2], [-z + 0.08, z - 0.08], 0.4);
  const low = Math.floor(random.next() * cuts.length);
  for (let i = 0; i < cuts.length; i++) {
    const [from, to] = [
      edges[i] + (i ? 0.02 * sx : 0),
      edges[i + 1] - (i < cuts.length - 1 ? 0.02 * sx : 0),
    ];
    rock(kit, block, [from, to], h - (i === low && cuts.length > 1 ? 0.05 : 0), [-z, z]);
    if (i !== low) wedges(kit, block, 'z', from + 0.17 * sx, [-z * 0.7, z * 0.7]);
  }
}

/** Several blocks left together, no two of a size, one of them lower. */
function quarry(kit: Kit, block: CoverBlock): void {
  const { length: l, height: h, depth: d, random, sx, sz } = block;
  const [x, z] = [l / 2, d / 2];
  slab(kit, 'dark', [-x + 0.12, x - 0.12], [0, h - 0.24], [-z + 0.12, z - 0.12], 0.4);
  const gap = 0.022;
  const columns = spaced(l, 2.3 * sx, 2);
  let from = -x;
  columns.forEach((_, i) => {
    const last = i === columns.length - 1;
    const to = last ? x : -x + (l * (i + 1)) / columns.length + (random.next() - 0.5) * 0.7 * sx;
    const span: Span = [from + (i ? gap * sx : 0), to - (last ? 0 : gap * sx)];
    if (i % 2 === 0 || d / sz < 1.6) {
      rock(kit, block, span, h, [-z, z]);
      wedges(kit, block, 'z', span[1] - 0.2 * sx, [-z * 0.75, z * 0.75]);
    } else {
      const cut = (random.next() - 0.5) * 0.4 * z;
      rock(kit, block, span, h - 0.07, [-z, cut - gap * sz]);
      rock(kit, block, span, h, [cut + gap * sz, z]);
      const middle = (span[0] + span[1]) / 2;
      bolts(
        kit,
        block,
        corners((span[1] - span[0]) * 0.3, 0)
          .slice(0, 2)
          .map(([bx]) => [middle + bx, (cut + z) / 2] as const),
        h - 0.005,
        0.05,
      );
    }
    from = to;
  });
}

/** Consoles let into the rock they were brought down to study. */
function island(kit: Kit, block: CoverBlock): void {
  const { length: l, height: h, depth: d, sx, sz } = block;
  const [x, z] = [l / 2, d / 2];
  const cut = z - d * 0.46;
  slab(kit, 'dark', [-x + 0.12, x - 0.12], [0, h - 0.24], [-z + 0.12, z - 0.12], 0.4);
  rock(kit, block, [-x, x], h, [-z, cut - 0.02 * sz]);
  wedges(kit, block, 'x', cut - 0.2 * sz, [-x + 0.2 * sx, x - 0.2 * sx]);
  const deep = z - cut - 0.02 * sz;
  kit.at([0, 0, cut + 0.02 * sz + deep / 2], 0, () => bank(kit, { ...block, depth: deep }));
}

export const DEEP = {
  small: [boulder, desk, pinned],
  long: [sawn, bank],
  large: [quarry, island],
} as const;
