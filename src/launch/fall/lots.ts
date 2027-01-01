import { createRng, type Rng } from '../../sim/rng';
import { between, blockOn, lampOn, type Laying } from './laying';
import { laid, STREETS, YARD } from './streets';

/** What stands between the streets: houses and halls, the works, and the yard it comes down in. */

/** The works: where its middle is, along the streets, and how far it goes. */
const WORKS = { a: 520, b: 560, half: 250 } as const;
/** Nothing high stands under the way it comes in. */
const LOW = 15;

/** Whether a high block here would stand in the way it comes in: it comes from behind, on a slant. */
const underWay = (a: number, b: number): boolean => {
  const [x, z] = laid(a, b);
  return Math.abs(x) < 130 && z < 90 && z > -420;
};

/** Bare and dark, with a low wall and small lamps round it, and a few things left at its edge. */
export function yard(land: Laying): void {
  const { x, z } = YARD;
  const small = { y: 7.5, hue: 0.1 };
  for (let i = -3; i <= 3; i++) {
    for (const way of [-1, 1]) {
      // One of them is out.
      if (i === 1 && way === 1) continue;
      lampOn(land, way * (x - 1.5), (i / 3) * (z - 3), { ...small, bright: 0.8, pool: 15 });
    }
  }
  for (const across of [-0.34, 0.34])
    for (const way of [-1, 1])
      lampOn(land, across * x, way * (z - 1.5), { ...small, bright: 0.7, pool: 14 });
  const left = createRng(5);
  for (const [a, b, ...size] of [
    [-31, -36, 5, 5, 13],
    [-31, -20, 5, 5, 13],
    [-24.5, -31, 5, 5, 13],
    [31, 38, 6, 7, 20],
    [22, 50, 16, 5, 6],
    [-20, 51, 20, 9, 8],
  ] as const)
    blockOn(land, left, a, b, size);
  crane(land, left, 62, 104);
}

/** A crane that stands over the next block, with a red lamp at each end of its arm, and a lit floor under it. */
function crane(land: Laying, rng: Rng, a: number, b: number): void {
  blockOn(land, rng, a, b, [4.4, 74, 4.4]);
  blockOn(land, rng, a - 17, b, [82, 2.6, 2.6], { y: 74 });
  blockOn(land, rng, a + 21, b, [9, 7, 6], { y: 70 });
  blockOn(land, rng, a - 44, b, [0.7, 40, 0.7], { y: 34 });
  blockOn(land, rng, a - 44, b, [11, 5, 5], { y: 29 });
  for (const end of [-57, 24]) lampOn(land, a + end, b, { y: 78, bright: 1.1, pool: 0, hue: -1 });
  for (const end of [-34, -8]) lampOn(land, a + end, b, { y: 72, bright: 0.9, pool: 34, hue: 1.8 });
}

/** What stands on one piece of ground between four streets. `off` is how far out of the town it is, up to 1. */
export function lot(land: Laying, rng: Rng, a: number, b: number, off: number): void {
  const room = STREETS.apart - STREETS.wide - 8;
  const low = underWay(a, b);
  const high = (from: number, to: number): number =>
    Math.min(low ? LOW : 200, between(rng, from, to));
  const kind = rng.next() + off * 0.3;
  if (kind < 0.24) {
    // One long hall, and a shed against it, with a lit floor between.
    const long = between(rng, 0.7, 0.98) * room;
    blockOn(land, rng, a, b - room * 0.16, [long, high(9, 17), room * 0.5]);
    const shed = a + between(rng, -0.25, 0.25) * room;
    blockOn(land, rng, shed, b + room * 0.31, [long * 0.4, high(5, 9), room * 0.24]);
    if (rng.next() < 0.7)
      for (const way of [-0.3, 0.3])
        lampOn(land, a + way * room, b + room * 0.16, { y: 12, bright: 0.7, pool: 30, hue: 1.7 });
  } else if (kind < 0.86) {
    const [across, deep] = [rng.int(2, 3), rng.int(2, 3)];
    const [stepA, stepB] = [room / across, room / deep];
    for (let i = 0; i < across; i++) {
      for (let j = 0; j < deep; j++) {
        if (rng.next() < 0.14 + off * 0.5) continue;
        const tall = high(7, 24 - off * 12) * (rng.next() < 0.12 && !low ? 1.9 : 1);
        const at = [a - room / 2 + (i + 0.5) * stepA, b - room / 2 + (j + 0.5) * stepB] as const;
        const size = [stepA * between(rng, 0.6, 0.88), tall, stepB * between(rng, 0.6, 0.88)] as const; // prettier-ignore
        blockOn(land, rng, ...at, size);
      }
    }
    if (rng.next() < 0.3) lampOn(land, a, b, { y: 7, bright: 0.5, pool: 16, hue: 1.1 });
  } else if (kind < 0.92 && !low) {
    // A tall one by itself, with a red lamp on it.
    const side = between(rng, 17, 24);
    const tall = between(rng, 46, 78);
    if (!blockOn(land, rng, a, b, [side, tall, side])) return;
    blockOn(land, rng, a, b, [side * 1.9, 7, side * 1.7]);
    lampOn(land, a, b, { y: tall + 3, bright: 1, pool: 0, hue: -1 });
  } else {
    // Bare ground, with what was left on it.
    for (let i = rng.int(2, 6); i > 0; i--) {
      const at = [between(rng, -0.4, 0.4) * room, between(rng, -0.4, 0.4) * room] as const;
      blockOn(land, rng, a + at[0], b + at[1], [13, 5, 5]);
    }
  }
}

/** Tanks, stacks and long racks, with small pale lamps all over them. */
export function works(land: Laying, rng: Rng): void {
  for (let i = -3; i <= 3; i++) {
    for (let j = -3; j <= 3; j++) {
      const [a, b] = [WORKS.a + (i / 3.5) * WORKS.half, WORKS.b + (j / 3.5) * WORKS.half];
      const wide = between(rng, 15, 29);
      const kind = rng.next();
      if (kind < 0.46) {
        const tank = [wide * 2, between(rng, 13, 26), wide * 2] as const;
        if (!blockOn(land, rng, a, b, tank, { round: true })) continue;
      } else if (kind < 0.8) {
        const rack = [62, between(rng, 16, 36), between(rng, 10, 26)] as const;
        if (!blockOn(land, rng, a, b, rack)) continue;
        blockOn(land, rng, a, b + 24, [66, 6, 5]);
      } else {
        if (!blockOn(land, rng, a, b, [30, 24, 30])) continue;
        const high = between(rng, 95, 150);
        blockOn(land, rng, a, b, [7, high, 7], { round: true });
        const [x, z] = laid(a, b);
        land.stacks.push({ x, y: high, z });
        lampOn(land, a, b, { y: high + 1.5, bright: 1, pool: 0, hue: -1 });
      }
      for (let k = 0; k < 5; k++) {
        const at = [a + between(rng, -34, 34), b + between(rng, -34, 34)] as const;
        const [y, bright] = [between(rng, 8, 34), between(rng, 0.4, 0.8)];
        lampOn(land, ...at, { y, bright, pool: k % 3 ? 0 : 20, hue: k % 2 ? 1 : 1.9 });
      }
    }
  }
}
/** Whether a place along the streets is the works' ground. */
works.holds = (a: number, b: number): boolean =>
  Math.abs(a - WORKS.a) < WORKS.half && Math.abs(b - WORKS.b) < WORKS.half;
