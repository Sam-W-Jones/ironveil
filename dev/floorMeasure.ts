/**
 * How busy, how plain, how bright and how regular a floor is, from its
 * picture: what tests/e2e/floor.spec.ts sets limits to. Contrast is measured
 * in CIE lightness, from 0, black, to 100, white, so a step means about as
 * much to the eye in a dark floor as in a light one.
 */

/** Pixels as a canvas gives them: red, green, blue and alpha for each, in rows. */
export interface Pixels {
  readonly data: ArrayLike<number>;
  readonly width: number;
  readonly height: number;
}

export interface FloorMeasure {
  /** How far the floor strays from its own neighbourhood, in the square where it does so most, and least. */
  readonly busiest: number;
  readonly plainest: number;
  /** The relative luminance that all but one pixel in a thousand stay under. */
  readonly brightest: number;
  /** How well its rows, or its columns, match themselves moved along: 0, not at all, to 1, a pattern. */
  readonly repeats: number;
}

/** A detail is judged against a neighbourhood about as wide as a mech. */
const NEAR = 16;
/** The film grain is not the floor's, so what is judged is the mean of a few pixels. */
const GRAIN = 1;
/** The squares it is judged in: a quarter of the width of the view. */
const SQUARE = 240;
/** The closest rows that count as a pattern. Closer ones are the two sides of one thing. */
const CLOSEST = 80;

const LINEAR = Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

/** Relative luminance, as WCAG defines it, from channels of 0 to 255. */
export const luminance = (r: number, g: number, b: number): number =>
  0.2126 * LINEAR[r] + 0.7152 * LINEAR[g] + 0.0722 * LINEAR[b];

const lightness = (y: number): number =>
  y > 216 / 24389 ? 116 * Math.cbrt(y) - 16 : (y * 24389) / 27;

/** The mean over the square of pixels within `reach` of each, cut short at the edges. */
function blurred(values: Float64Array, width: number, height: number, reach: number): Float64Array {
  const sums = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += values[y * width + x];
      sums[(y + 1) * (width + 1) + x + 1] = sums[y * (width + 1) + x + 1] + row;
    }
  }
  const out = new Float64Array(values.length);
  for (let y = 0; y < height; y++) {
    const [top, bottom] = [Math.max(0, y - reach), Math.min(height, y + reach + 1)];
    for (let x = 0; x < width; x++) {
      const [left, right] = [Math.max(0, x - reach), Math.min(width, x + reach + 1)];
      const at = (px: number, py: number): number => sums[py * (width + 1) + px];
      const sum = at(right, bottom) - at(left, bottom) - at(right, top) + at(left, top);
      out[y * width + x] = sum / ((right - left) * (bottom - top));
    }
  }
  return out;
}

/** The best match of a line of numbers with itself moved along, from 0 to 1. */
function selfMatch(line: Float64Array): number {
  const mean = line.reduce((sum, v) => sum + v, 0) / line.length;
  const all = line.reduce((sum, v) => sum + (v - mean) ** 2, 0);
  let best = 0;
  for (let lag = CLOSEST; lag <= line.length / 2; lag++) {
    let match = 0;
    for (let i = lag; i < line.length; i++) match += (line[i] - mean) * (line[i - lag] - mean);
    // Fewer pairs meet the further it moves, so each counts for more.
    best = Math.max(best, ((match / Math.max(all, 1e-9)) * line.length) / (line.length - lag));
  }
  return Math.min(1, best);
}

/** Measures a floor's picture, less `inset` pixels along each side, where the walls darken it. */
export function measureFloor({ data, width, height }: Pixels, inset: number): FloorMeasure {
  const [w, h] = [width - inset * 2, height - inset * 2];
  const light = new Float64Array(w * h);
  const tones = new Float64Array(w * h);
  for (let i = 0; i < light.length; i++) {
    const at = ((Math.floor(i / w) + inset) * width + (i % w) + inset) * 4;
    light[i] = luminance(data[at], data[at + 1], data[at + 2]);
    tones[i] = lightness(light[i]);
  }
  const fine = blurred(tones, w, h, GRAIN);
  const around = blurred(tones, w, h, NEAR);
  for (let i = 0; i < fine.length; i++) fine[i] -= around[i];

  const strays: number[] = [];
  for (let top = 0; top + SQUARE <= h; top += SQUARE / 2) {
    for (let left = 0; left + SQUARE <= w; left += SQUARE / 2) {
      let sum = 0;
      for (let y = top; y < top + SQUARE; y++)
        for (let x = left; x < left + SQUARE; x++) sum += fine[y * w + x] ** 2;
      strays.push(Math.sqrt(sum) / SQUARE);
    }
  }

  const [rows, columns] = [new Float64Array(h), new Float64Array(w)];
  for (let i = 0; i < fine.length; i++) {
    rows[Math.floor(i / w)] += fine[i] / w;
    columns[i % w] += fine[i] / h;
  }
  return {
    busiest: Math.max(...strays),
    plainest: Math.min(...strays),
    brightest: light.slice().sort()[Math.floor(light.length * 0.999)],
    repeats: Math.max(selfMatch(rows), selfMatch(columns)),
  };
}
