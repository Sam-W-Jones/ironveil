import { createRng, type Rng } from '../../sim/rng';

/**
 * What lies on the ground under the fall, from one seed: a town in blocks, the yard it comes down in, a works beside
 * it, and roads out into the dark. Places are from the middle of the yard, in model units: x to one side, z ahead.
 */

/** A plain block: where the middle of its foot is, how long, high and wide it is, and how far it is turned. */
export interface Block {
  readonly x: number;
  readonly z: number;
  readonly long: number;
  readonly high: number;
  readonly wide: number;
  readonly turn: number;
  /** Anything from 0 to 1, for how it differs from the next. */
  readonly own: number;
  readonly round?: boolean;
}

/** A lamp: where it is, how bright, how far its light goes on the ground (0 for none), and how pale it is. */
export interface Lamp {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly bright: number;
  readonly pool: number;
  readonly pale: number;
}

export interface Smoke {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface Land {
  readonly blocks: readonly Block[];
  readonly lamps: readonly Lamp[];
  readonly stacks: readonly Smoke[];
}

/** How far apart the streets are, how wide, and how far they are turned from the way of the fall. */
export const STREETS = { apart: 92, wide: 15, turn: 0.31 } as const;
/** The yard: half its width and half its length. It lies along the streets. */
export const YARD = { x: 38, z: 58 } as const;
/** How far the town goes. */
export const TOWN = 1500;
/** The works: where its middle is, along the streets, and how far it goes. */
export const WORKS = { x: 520, z: 560, half: 250 } as const;
/** How far out the roads and the last lights are. */
const OUT = 8200;
/** Nothing high stands under the way it comes in. */
const LOW = 15;

const cos = Math.cos(STREETS.turn);
const sin = Math.sin(STREETS.turn);
/** From along the streets to the way of the fall. */
const laid = (x: number, z: number): [number, number] => [x * cos + z * sin, -x * sin + z * cos];

export function layLand(seed: number): Land {
  const rng = createRng(seed);
  const land = { blocks: [] as Block[], lamps: [] as Lamp[], stacks: [] as Smoke[] };
  yard(land);
  town(land, rng);
  works(land, rng);
  roads(land, rng);
  hamlets(land, rng);
  return land;
}

type Laying = { blocks: Block[]; lamps: Lamp[]; stacks: Smoke[] };

const between = (rng: Rng, from: number, to: number): number => from + (to - from) * rng.next();

function lamp(
  land: Laying,
  x: number,
  y: number,
  z: number,
  bright: number,
  pool: number,
  pale: number,
): void {
  const [ax, az] = laid(x, z);
  land.lamps.push({ x: ax, y, z: az, bright, pool, pale });
}

function block(
  land: Laying,
  rng: Rng,
  x: number,
  z: number,
  long: number,
  high: number,
  wide: number,
  round = false,
): void {
  const [ax, az] = laid(x, z);
  land.blocks.push({ x: ax, z: az, long, high, wide, turn: STREETS.turn, own: rng.next(), round });
}

/** Whether a high block here would stand in the way it comes in: it comes from behind, on a slant. */
const underWay = (x: number, z: number): boolean => {
  const [ax, az] = laid(x, z);
  return Math.abs(ax) < 130 && az < 90 && az > -420;
};

/** Bare and dark, with a low wall and small lamps round it, and a few things left at its edge. */
function yard(land: Laying): void {
  const { x, z } = YARD;
  for (let i = -3; i <= 3; i++) {
    for (const way of [-1, 1]) {
      // One of them is out.
      if (i === 1 && way === 1) continue;
      lamp(land, way * (x - 1.5), 7.5, (i / 3) * (z - 3), 0.8, 15, 0.1);
    }
  }
  for (const across of [-0.34, 0.34])
    for (const way of [-1, 1]) lamp(land, across * x, 7.5, way * (z - 1.5), 0.7, 14, 0.1);
  const left = createRng(5);
  for (const [bx, bz, long, high, wide] of [
    [-31, -36, 5, 5, 13],
    [-31, -20, 5, 5, 13],
    [-24.5, -31, 5, 5, 13],
    [31, 38, 6, 7, 20],
    [22, 50, 16, 5, 6],
    [-20, 51, 20, 9, 8],
  ])
    block(land, left, bx, bz, long, high, wide);
}

/** Streets both ways, lamps along those that still have them, and blocks between. */
function town(land: Laying, rng: Rng): void {
  const { apart, wide } = STREETS;
  const most = Math.ceil(TOWN / apart);
  for (let i = -most; i <= most; i++) {
    for (let j = -most; j <= most; j++) {
      const [x, z] = [i * apart, j * apart];
      const off = Math.hypot(x, z) / TOWN;
      if (off > 1) continue;
      const inWorks = Math.abs(x - WORKS.x) < WORKS.half && Math.abs(z - WORKS.z) < WORKS.half;
      // Along the two streets that meet at this corner. Every fourth is a wide one, and brighter.
      for (const along of [true, false]) {
        const big = (along ? j : i) % 4 === 0;
        const lit = rng.next() < (big ? 0.97 : 0.8 - off * 0.75);
        const steps = big ? 4 : 3;
        for (let k = 0; k < steps; k++) {
          const far = ((k + 0.5) / steps) * apart;
          const beside = ((k + i + j) % 2 ? 1 : -1) * (wide * 0.42);
          const out = rng.next() < 0.1;
          if (!lit || out) continue;
          const bright = (big ? 1.15 : 0.72) * between(rng, 0.8, 1.15);
          const [lx, lz] = along ? [x + far, z + beside] : [x + beside, z + far];
          if (Math.abs(lx) < YARD.x + 3 && Math.abs(lz) < YARD.z + 3) continue;
          lamp(land, lx, 8.5, lz, bright, big ? 22 : 17, big ? 0.45 : 0.08);
        }
      }
      // The yard is as large as a block and a half, and has the ground of two.
      if (i >= -1 && i <= 0 && j >= -1 && j <= 0) continue;
      if (!inWorks && rng.next() < 0.95 - off * 0.5)
        lot(land, rng, x + apart / 2, z + apart / 2, off);
    }
  }
}

/** What stands on one piece of ground between four streets. */
function lot(land: Laying, rng: Rng, x: number, z: number, off: number): void {
  const room = STREETS.apart - STREETS.wide - 8;
  const low = underWay(x, z);
  const high = (from: number, to: number): number =>
    Math.min(low ? LOW : 200, between(rng, from, to));
  const kind = rng.next();
  if (kind < 0.24) {
    // One long hall, and a shed against it.
    const long = between(rng, 0.7, 0.98) * room;
    block(land, rng, x, z - room * 0.16, long, high(9, 17), room * 0.5);
    block(
      land,
      rng,
      x + between(rng, -0.25, 0.25) * room,
      z + room * 0.31,
      long * 0.4,
      high(5, 9),
      room * 0.24,
    );
    if (rng.next() < 0.6) lamp(land, x, 12, z + room * 0.2, 0.6, 14, 0.7);
  } else if (kind < 0.86) {
    const [across, deep] = [rng.int(2, 3), rng.int(2, 3)];
    const [stepX, stepZ] = [room / across, room / deep];
    for (let i = 0; i < across; i++) {
      for (let j = 0; j < deep; j++) {
        if (rng.next() < 0.16) continue;
        block(
          land,
          rng,
          x - room / 2 + (i + 0.5) * stepX,
          z - room / 2 + (j + 0.5) * stepZ,
          stepX * between(rng, 0.62, 0.86),
          high(7, 24 - off * 10) * (rng.next() < 0.12 && !low ? 1.9 : 1),
          stepZ * between(rng, 0.62, 0.86),
        );
      }
    }
  } else if (kind < 0.92 && !low) {
    // A tall one by itself.
    const side = between(rng, 17, 24);
    block(land, rng, x, z, side, between(rng, 46, 78), side);
    block(land, rng, x, z, side * 1.9, 7, side * 1.7);
  } else {
    // Bare ground, with what was left on it.
    for (let i = rng.int(2, 6); i > 0; i--)
      block(
        land,
        rng,
        x + between(rng, -0.4, 0.4) * room,
        z + between(rng, -0.4, 0.4) * room,
        13,
        5,
        5,
      );
  }
}

/** Tanks, stacks and long racks, with small pale lamps all over them. */
function works(land: Laying, rng: Rng): void {
  const { x, z, half } = WORKS;
  for (let i = -3; i <= 3; i++) {
    for (let j = -3; j <= 3; j++) {
      const [cx, cz] = [x + (i / 3.5) * half, z + (j / 3.5) * half];
      const wide = between(rng, 15, 29);
      const kind = rng.next();
      if (kind < 0.46) block(land, rng, cx, cz, wide * 2, between(rng, 13, 26), wide * 2, true);
      else if (kind < 0.8) {
        block(land, rng, cx, cz, 62, between(rng, 16, 36), between(rng, 10, 26));
        block(land, rng, cx, cz + 24, 66, 6, 5);
      } else {
        block(land, rng, cx, cz, 30, 24, 30);
        block(land, rng, cx, cz, 7, between(rng, 95, 150), 7, true);
        const { high } = land.blocks[land.blocks.length - 1];
        const [ax, az] = laid(cx, cz);
        land.stacks.push({ x: ax, y: high, z: az });
        lamp(land, cx, high + 1.5, cz, 1, 0, 0);
      }
      for (let k = 0; k < 5; k++)
        lamp(
          land,
          cx + between(rng, -34, 34),
          between(rng, 8, 34),
          cz + between(rng, -34, 34),
          between(rng, 0.4, 0.8),
          k % 3 ? 0 : 20,
          0.9,
        );
    }
  }
}

/** Roads out of the town, each a line of lamps that thins out into the dark. */
function roads(land: Laying, rng: Rng): void {
  for (let i = 0; i < 9; i++) {
    let way = ((i + between(rng, 0.2, 0.8)) / 9) * Math.PI * 2;
    let [x, z] = [Math.cos(way) * TOWN * 0.8, Math.sin(way) * TOWN * 0.8];
    let step = 62;
    while (Math.hypot(x, z) < OUT) {
      way += between(rng, -0.035, 0.035);
      x += Math.cos(way) * step;
      z += Math.sin(way) * step;
      step *= 1.007;
      if (rng.next() < 0.9) land.lamps.push({ x, y: 9, z, bright: 0.85, pool: 24, pale: 0.05 });
    }
  }
}

/** Far lights in handfuls: each a few short rows. */
function hamlets(land: Laying, rng: Rng): void {
  for (let i = 0; i < 110; i++) {
    const way = rng.next() * Math.PI * 2;
    const far = TOWN * 1.1 + (OUT - TOWN) * rng.next() ** 0.8;
    const turn = rng.next() * Math.PI;
    const pale = rng.next() < 0.3 ? 0.8 : 0.1;
    for (let k = rng.int(8, 26); k > 0; k--) {
      const [a, b] = [between(rng, -210, 210), Math.round(between(rng, -1.6, 1.6)) * 60];
      const x = Math.cos(way) * far + a * Math.cos(turn) - b * Math.sin(turn);
      const z = Math.sin(way) * far + a * Math.sin(turn) + b * Math.cos(turn);
      land.lamps.push({ x, y: 8, z, bright: between(rng, 0.4, 0.9), pool: k % 2 ? 0 : 26, pale });
    }
  }
}
