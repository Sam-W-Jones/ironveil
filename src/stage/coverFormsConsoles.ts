import { Vector3 } from 'three';
import type { Kit } from '../models/kit';
import { disc, onFront, slab, spaced, type CoverBlock, type Span } from './coverParts';

/** The Deep Floor's consoles, which nobody has turned on for a long time. */

/** A console's housing: its shell, its foot and the seam under its top. */
function shell(kit: Kit, block: CoverBlock): void {
  const { length: l, height: h, depth: d } = block;
  const [x, z] = [l / 2, d / 2];
  slab(kit, 'dark', [-x + 0.05, x - 0.05], [0, h - 0.18], [-z + 0.05, z - 0.09], 0.6);
  slab(kit, 'light', [-x, x], [h - 0.2, h - 0.03], [-z, z], 1, 0.05);
  onFront(kit, block, (wide) => {
    slab(
      kit,
      'light',
      [-wide / 2 + 0.05, wide / 2 - 0.05],
      [0.16, h - 0.24],
      [-0.1, -0.04],
      0.9,
      0.02,
    );
    for (const at of spaced(wide - 0.2, 0.9)) {
      const half = Math.min(0.26, wide / 2 - 0.12);
      for (const y of [0.3, 0.4, 0.5]) {
        slab(kit, 'dark', [at - half, at + half], [y, y + 0.045], [-0.05, -0.036], 0.4, 0.004);
      }
    }
  });
}

/** A dead screen let into a console's top: dark glass in a raised surround. */
function screen(kit: Kit, block: CoverBlock, [x0, x1]: Span, [z0, z1]: Span): void {
  const { height: h, sx, sz } = block;
  const [bx, bz] = [0.05 * sx, 0.05 * sz];
  slab(kit, 'light', [x0, x1], [h - 0.05, h + 0.005], [z0, z1], 1.15, 0.02);
  slab(kit, 'accent', [x0 + bx, x1 - bx], [h, h + 0.014], [z0 + bz, z1 - bz], 1, 0.01);
}

/** Rows of keys, some of them gone. */
function keys(kit: Kit, block: CoverBlock, [x0, x1]: Span, [z0, z1]: Span): void {
  const { height: h, random, sx, sz } = block;
  slab(kit, 'dark', [x0, x1], [h - 0.04, h - 0.022], [z0, z1], 0.8, 0.008);
  const [across, down] = [
    spaced(x1 - x0 - 0.04 * sx, 0.115 * sx),
    spaced(z1 - z0 - 0.04 * sz, 0.115 * sz),
  ];
  for (const kx of across) {
    for (const kz of down) {
      if (random.next() < 0.14) continue;
      const [x, z] = [(x0 + x1) / 2 + kx, (z0 + z1) / 2 + kz];
      kit.poly(
        'light',
        [
          new Vector3(x - 0.036 * sx, h, z + 0.036 * sz),
          new Vector3(x + 0.036 * sx, h, z + 0.036 * sz),
          new Vector3(x + 0.036 * sx, h, z - 0.036 * sz),
          new Vector3(x - 0.036 * sx, h, z - 0.036 * sz),
        ],
        0.9 + random.next() * 0.5,
      );
    }
  }
}

/** Knobs in a row along x. */
function knobs(kit: Kit, block: CoverBlock, [x0, x1]: Span, z: number): void {
  const h = block.height;
  for (const at of spaced(x1 - x0, 0.2 * block.sx)) {
    const spot = [(x0 + x1) / 2 + at, z] as const;
    disc(kit, 'steel', block, spot, 0.058, [h - 0.04, h + 0.02], { sides: 10, v: 0.75 });
  }
}

/** One console on its own: a screen over its keys. */
export function desk(kit: Kit, block: CoverBlock): void {
  const { length: l, depth: d, sx, sz } = block;
  shell(kit, block);
  const [x, z] = [l / 2 - 0.13 * sx, d / 2 - 0.13 * sz];
  const split = -z + z * 2 * 0.56;
  if (d / sz < 0.8) screen(kit, block, [-x, x], [-z, z]);
  else {
    screen(kit, block, [-x, x], [-z, split - 0.05 * sz]);
    if (l / sx > 1.1) {
      const cut = x * (block.random.next() > 0.5 ? 0.2 : -0.2);
      keys(kit, block, [-x, cut], [split + 0.05 * sz, z]);
      knobs(kit, block, [cut + 0.08 * sx, x], (split + z) / 2);
    } else keys(kit, block, [-x, x], [split + 0.05 * sz, z]);
  }
}

/** A bank of consoles in one long housing: screens, keys, blank plates, and one with its lid off. */
export function bank(kit: Kit, block: CoverBlock): void {
  const { length: l, height: h, depth: d, random, sx, sz } = block;
  shell(kit, block);
  const units = spaced(l - 0.1 * sx, 1.02 * sx);
  const half = (l - 0.1 * sx) / units.length / 2 - 0.05 * sx;
  const z = d / 2 - 0.12 * sz;
  const open = units.length > 2 ? 1 + Math.floor(random.next() * (units.length - 2)) : -1;
  units.forEach((at, i) => {
    const span: Span = [at - half, at + half];
    if (i > 0)
      slab(
        kit,
        'dark',
        [at - half - 0.06 * sx, at - half - 0.04 * sx],
        [h - 0.035, h - 0.026],
        [-d / 2 + 0.03, d / 2 - 0.03],
        0.4,
        0.004,
      );
    if (i === open) gutted(kit, block, span, [-z, z]);
    else if (i % 2 === 0) screen(kit, block, span, [-z, z]);
    else {
      const cut = -z + z * 2 * 0.6;
      keys(kit, block, span, [-z, cut]);
      knobs(kit, block, span, (cut + z) / 2 + 0.03 * sz);
    }
  });
}

/** Where a console's lid has been taken off: a dark hole, and the leads left lying over it. */
function gutted(kit: Kit, block: CoverBlock, [x0, x1]: Span, [z0, z1]: Span): void {
  const { height: h, random, sx, sz } = block;
  slab(kit, 'dark', [x0, x1], [h - 0.05, h - 0.024], [z0, z1], 0.25, 0.006);
  for (let i = 0; i < 4; i++) {
    const from = x0 + (x1 - x0) * (0.15 + 0.22 * i);
    const to = x0 + (x1 - x0) * (0.1 + random.next() * 0.8);
    const bend = (random.next() - 0.5) * 0.3 * sx;
    kit.tube(
      i % 2 ? 'ink' : 'steel',
      [
        [from, h - 0.02, z0 + 0.02],
        [from + bend, h + 0.01, z0 + (z1 - z0) * 0.4],
        [to, h - 0.01, z1 - Math.min(0.36 * sz, z1 - z0) * (0.17 + random.next() * 0.8)],
      ],
      0.02,
      0.09,
    );
  }
}
