import { luminance, type Pixels } from './floorMeasure';

/**
 * How far marks on a floor stray from the floor under them, from two
 * pictures of the same room, with and without them: what
 * tests/e2e/scars.spec.ts sets limits to. Contrast is in CIE lightness, as
 * for the floor itself, and each pixel is the mean of the nine round it, so
 * that the film grain, which differs between pictures, is not counted.
 */
export interface ScarMeasure {
  /** The most a mark lightens the floor, and the most it darkens it, in steps of lightness. */
  readonly lightest: number;
  readonly darkest: number;
  /** The relative luminance of the brightest pixel of the floor that a mark is on. */
  readonly brightest: number;
  /** The most luminance a mark adds to the floor under it. */
  readonly rise: number;
  /** How many pixels a mark changed, to know that there were some. */
  readonly changed: number;
  /** Where the floor was darkened most, in the picture's pixels, to go and look at it. */
  readonly darkAt: readonly [number, number];
}

/** A change that is noise, not a mark, in steps of lightness. */
const NOISE = 0.35;

const lightness = (y: number): number =>
  y > 216 / 24389 ? 116 * Math.cbrt(y) - 16 : (y * 24389) / 27;

/** The lightness and the luminance of each pixel, averaged over its neighbours. */
function smoothed({ data, width, height }: Pixels): { tone: Float64Array; light: Float64Array } {
  const y = new Float64Array(width * height);
  for (let i = 0; i < y.length; i++) {
    y[i] = luminance(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
  }
  const light = new Float64Array(y.length);
  const tone = new Float64Array(y.length);
  for (let py = 1; py < height - 1; py++) {
    for (let px = 1; px < width - 1; px++) {
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) sum += y[(py + dy) * width + px + dx];
      light[py * width + px] = sum / 9;
      tone[py * width + px] = lightness(sum / 9);
    }
  }
  return { tone, light };
}

/** Measures `after`, the room with marks, against `before`, the same room without. Pixels in `skip` are left out. */
export function measureScars(
  before: Pixels,
  after: Pixels,
  skip: (x: number, y: number) => boolean = () => false,
): ScarMeasure {
  const [a, b] = [smoothed(before), smoothed(after)];
  const { width, height } = before;
  let [lightest, darkest, brightest, rise, changed] = [0, 0, 0, 0, 0];
  let darkAt: [number, number] = [0, 0];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const move = b.tone[i] - a.tone[i];
      if (Math.abs(move) < NOISE || skip(x, y)) continue;
      changed += 1;
      lightest = Math.max(lightest, move);
      if (-move > darkest) darkAt = [x, y];
      darkest = Math.max(darkest, -move);
      brightest = Math.max(brightest, b.light[i]);
      rise = Math.max(rise, b.light[i] - a.light[i]);
    }
  }
  return { lightest, darkest, brightest, rise, changed, darkAt };
}

/** How far round a pixel that moved without a mark is left out too, for what moved a little further. */
const MOVED_REACH = 6;

/**
 * The pixels of a room that change on their own, from two pictures of it
 * without marks: a fan turning, a light that pulses. They are left out of
 * the measure, and so is the ground round them.
 */
export function movingMask(first: Pixels, again: Pixels): (x: number, y: number) => boolean {
  const [a, b] = [smoothed(first), smoothed(again)];
  const { width, height } = first;
  const moved = new Uint8Array(width * height);
  for (let i = 0; i < moved.length; i++) {
    if (Math.abs(b.tone[i] - a.tone[i]) >= NOISE) moved[i] = 1;
  }
  // Spread along each row, then each column.
  const wide = new Uint8Array(moved.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!moved[y * width + x]) continue;
      for (
        let dx = Math.max(0, x - MOVED_REACH);
        dx <= Math.min(width - 1, x + MOVED_REACH);
        dx++
      ) {
        wide[y * width + dx] = 1;
      }
    }
  }
  const mask = new Uint8Array(moved.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!wide[y * width + x]) continue;
      for (
        let dy = Math.max(0, y - MOVED_REACH);
        dy <= Math.min(height - 1, y + MOVED_REACH);
        dy++
      ) {
        mask[dy * width + x] = 1;
      }
    }
  }
  return (x, y) => mask[y * width + x] === 1;
}
