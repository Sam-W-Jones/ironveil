import type { Rng } from '../../sim/rng';
import { lot, works } from './lots';
import {
  BIG,
  laid,
  RAILS,
  rails,
  STREETS,
  TOWN,
  townAt,
  water,
  waterMiddle,
  YARD,
} from './streets';
import { between, lampOn, type Laying } from './laying';

/** What goes along the streets and the rails: their lamps, and what drives there at night. */

/** How fast a car goes, and a train, in units a second. */
const DRIVES = 30;
const RUNS = 74;

/** Streets both ways, lamps along those that still have them, and blocks between. */
export function town(land: Laying, rng: Rng): void {
  const { apart } = STREETS;
  const most = Math.ceil((TOWN * 1.1) / apart);
  for (let i = -most; i <= most; i++) {
    for (let j = -most; j <= most; j++) {
      const much = townAt(...laid(i * apart, j * apart));
      if (much <= 0.02) continue;
      street(land, rng, i, j, true, much);
      street(land, rng, i, j, false, much);
      // The yard is as large as a block and a half, and has the ground of two.
      if (i >= -1 && i <= 0 && j >= -1 && j <= 0) continue;
      const [a, b] = [(i + 0.5) * apart, (j + 0.5) * apart];
      if (!works.holds(a, b) && rng.next() < 0.3 + 0.68 * much) lot(land, rng, a, b, 1 - much);
    }
  }
}

/** A street's own lamps, by its number: how many to a block, and how pale they are. */
const kindOf = (n: number, across: boolean): { steps: number; hue: number } => {
  const own = Math.abs(Math.sin(n * 12.9 + (across ? 4.1 : 0))) * 10;
  return { steps: own % 1 < 0.34 ? 2 : 3, hue: own % 1 > 0.8 ? 1.25 : 0.05 + (own % 1) * 0.3 };
};

/** One block's length of a street: its lamps, and sometimes a car. */
function street(land: Laying, rng: Rng, i: number, j: number, flat: boolean, much: number): void {
  const { apart, wide } = STREETS;
  const number = flat ? j : i;
  const big = number % BIG === 0;
  const { steps, hue } = big ? { steps: 4, hue: 0.5 } : kindOf(number, flat);
  const lit = rng.next() < (big ? 0.35 + 0.7 * much : 0.12 + 0.75 * much);
  const at = (far: number, beside: number): [number, number] =>
    flat ? [i * apart + far, j * apart + beside] : [i * apart + beside, j * apart + far];
  // Every block's lamps are as bright as each other, and not as bright as the next one's.
  const own = between(rng, 0.6, 1.2);
  for (let k = 0; k < steps && lit; k++) {
    const beside = ((k + i + j) % 2 ? 1 : -1) * wide * 0.42;
    const [a, b] = at(((k + 0.5) / steps) * apart + between(rng, -3, 3), beside);
    const [x, z] = laid(a, b);
    if (rng.next() < 0.1 || inYard(a, b) || rails(x, z) < RAILS.half) continue;
    // Only the wide ones go over the water.
    if (!big && water(x, z) < 1.1) continue;
    lampOn(land, a, b, { y: 8.5, bright: (big ? 1.2 : 0.66) * own, pool: big ? 27 : 20, hue });
  }
  if (rng.next() > (big ? 0.62 : 0.1) * much) return;
  const way = rng.next() < 0.5 ? 1 : -1;
  const [a, b] = at(rng.next() * apart, way * (flat ? 1 : -1) * 3.2);
  const [x, z] = laid(a, b);
  if (inYard(a, b) || (!big && water(x, z) < 1.3) || rails(x, z) < 22) return;
  const [nx, nz] = laid(...at(flat ? a - i * apart + way : b - j * apart + way, way * (flat ? 1 : -1) * 3.2)); // prettier-ignore
  const far = Math.hypot(nx - x, nz - z) || 1;
  drive(land, x, z, ((nx - x) / far) * DRIVES, ((nz - z) / far) * DRIVES);
}

const inYard = (a: number, b: number): boolean =>
  Math.abs(a) < YARD.x + 4 && Math.abs(b) < YARD.z + 4;

/** A car: two lamps before it with their light on the road, and two small red ones behind. */
function drive(land: Laying, x: number, z: number, goX: number, goZ: number): void {
  const [ux, uz] = [goX / DRIVES, goZ / DRIVES];
  const light = (ahead: number, beside: number, bright: number, pool: number, hue: number): void =>
    void land.lamps.push({
      ...{ x: x + ux * ahead + uz * beside, y: 1.2, z: z + uz * ahead - ux * beside },
      ...{ bright, pool, hue, goX, goZ },
    });
  for (const beside of [-1.1, 1.1]) {
    light(2.6, beside, 0.62, 0, 1.7);
    light(-2.6, beside, 0.34, 0, -1);
  }
  land.lamps.push({ x: x + ux * 11, y: 0, z: z + uz * 11, bright: 0.5, pool: 9, hue: 1.3, goX, goZ });
} // prettier-ignore

/** The rails go by in the dark: a signal here and there, and one train with its windows lit. */
export function railway(land: Laying): void {
  const [ux, uz] = RAILS.way;
  for (let far = -1500; far < 5200; far += 240) {
    const [x, z] = [RAILS.x + ux * far + uz * 9, uz * far - ux * 9];
    land.lamps.push({ x, y: 6, z, bright: 0.8, pool: 11, hue: far % 720 === 0 ? -1 : 2 });
  }
  const [goX, goZ] = [ux * RUNS, uz * RUNS];
  for (let i = 0; i < 26; i++) {
    // Each car of it has three, and there is a gap to the next.
    const far = -330 - i * 7 - Math.floor(i / 3) * 5;
    for (const beside of [-3, 3]) {
      const [x, z] = [RAILS.x + ux * far + uz * beside, uz * far - ux * beside];
      land.lamps.push({ x, y: 4, z, bright: 0.5, pool: i % 3 === 1 ? 10 : 0, hue: 0.8, goX, goZ });
    }
  }
}

/** Roads out of the town, each a line of lamps that thins out into the dark. */
export function roads(land: Laying, rng: Rng, out: number): void {
  for (let i = 0; i < 7; i++) {
    let way = ((i + between(rng, 0.1, 0.9)) / 7) * Math.PI * 2;
    let [x, z] = [Math.cos(way) * TOWN * 0.7, Math.sin(way) * TOWN * 0.7];
    let [step, bend] = [58, 0];
    const hue = rng.next() < 0.4 ? 0.9 : 0.05;
    while (Math.hypot(x, z) < out) {
      bend = bend * 0.94 + between(rng, -0.016, 0.016);
      way += bend;
      x += Math.cos(way) * step;
      z += Math.sin(way) * step;
      step *= 1.012;
      const fades = 1 - Math.hypot(x, z) / out;
      if (rng.next() < 0.3 + fades && water(x, z) > 1.2)
        land.lamps.push({ x, y: 9, z, bright: 0.35 + 0.6 * fades, pool: 24, hue });
    }
  }
}

/** Far lights in handfuls: closest together in their middle, and along the one road through each. */
export function hamlets(land: Laying, rng: Rng, out: number): void {
  for (let i = 0; i < 90; i++) {
    const way = rng.next() * Math.PI * 2;
    const far = TOWN * 1.05 + (out - TOWN) * rng.next() ** 0.9;
    const turn = rng.next() * Math.PI;
    const size = between(rng, 70, 330);
    const hue = rng.next() < 0.3 ? 1 : 0.1;
    for (let k = Math.round(size * between(rng, 0.06, 0.15)); k > 0; k--) {
      const a = (rng.next() + rng.next() - 1) * size;
      const b = k % 3 === 0 ? between(rng, -6, 6) : (rng.next() + rng.next() - 1) * size * 0.7;
      const x = Math.cos(way) * far + a * Math.cos(turn) - b * Math.sin(turn);
      const z = Math.sin(way) * far + a * Math.sin(turn) + b * Math.cos(turn);
      const bright = between(rng, 0.25, 1) ** 1.6;
      land.lamps.push({ x, y: 8, z, bright, pool: k % 2 ? 0 : 26, hue });
    }
  }
}

/** A lamp row along both banks of the water, as far as the town goes. */
export function banks(land: Laying, rng: Rng): void {
  for (const bank of [-1, 1]) {
    let out = 0;
    for (let x = -1300; x < 1300; x += 15) {
      // Out from the middle of it until the bank is reached.
      let z = waterMiddle(x);
      for (let i = 0; i < 400 && water(x, z) < 1.16; i++) z += bank;
      const much = townAt(x, z);
      out = Math.max(0, out - 1);
      if (rng.next() < 0.02) out = 7;
      if (out > 0 || much < 0.3 || Math.round(x / 15) % 2) continue;
      land.lamps.push({ x, y: 7, z, bright: 0.75 * much, pool: 15, hue: bank > 0 ? 0.9 : 0.15 });
    }
  }
}
