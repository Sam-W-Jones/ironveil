/**
 * Where the streets, the water and the rails lie on the ground under the fall: once for what is put there, and once
 * for the shader that draws the ground under it, from the same numbers. Places are from the middle of the yard, in
 * model units: x to one side, z ahead.
 */

/** How far apart the streets are, how wide, and how far they are turned from the way of the fall. */
export const STREETS = { apart: 92, wide: 15, turn: 0.31 } as const;
/** The yard: half its width and half its length. It lies along the streets. */
export const YARD = { x: 38, z: 58 } as const;
/** How far the town goes, about. */
export const TOWN = 1500;
/** One street in so many is a wide one, which goes over the water. */
export const BIG = 4;

const cos = Math.cos(STREETS.turn);
const sin = Math.sin(STREETS.turn);

/** Away from the yard the streets bend: each wave pushes them to a side by so much, along a way across the ground. */
const BENDS = [
  { by: [88, -34], along: [0.0011, 0.0036], from: 0.4 },
  { by: [30, 84], along: [0.0038, -0.0014], from: 2.1 },
  { by: [26, -22], along: [-0.0062, 0.0051], from: 4 },
] as const;
/** How far from the yard they begin to, and how far off they bend all the way. */
const BEND = { from: 190, to: 900 } as const;

const rise = (x: number, from: number, to: number): number => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** From a place on the ground to the same place along the streets. */
export function along(x: number, z: number): [number, number] {
  const much = rise(Math.hypot(x, z), BEND.from, BEND.to);
  let [a, b] = [x * cos - z * sin, x * sin + z * cos];
  for (const { by, along: way, from } of BENDS) {
    const wave = much * Math.sin(x * way[0] + z * way[1] + from);
    a += by[0] * wave;
    b += by[1] * wave;
  }
  return [a, b];
}

/** And back: each guess is mended by how far off it is. The bends are so gentle that a few will do. */
export function laid(a: number, b: number): [number, number] {
  let [x, z] = [a * cos + b * sin, -a * sin + b * cos];
  for (let i = 0; i < 14; i++) {
    const [ga, gb] = along(x, z);
    const [da, db] = [a - ga, b - gb];
    x += da * cos + db * sin;
    z += -da * sin + db * cos;
  }
  return [x, z];
}

/** How far the streets are turned at a place along them. */
export function turned(a: number, b: number): number {
  const [x, z] = laid(a, b);
  const [nx, nz] = laid(a + 4, b);
  return Math.atan2(-(nz - z), nx - x);
}

/** The water goes across the way of the fall, ahead of the yard, and winds. */
const WATER = { at: 400, wide: 52, waves: [[150, 0.0021, 0.5], [46, 0.0064, 2.2]] } as const; // prettier-ignore
/** Where its middle is, for so far to a side. */
export const waterMiddle = (x: number): number =>
  WATER.waves.reduce<number>((sum, [by, k, from]) => sum + by * Math.sin(x * k + from), WATER.at);
/** How far a place is from the middle of the water, about, as a share of half its width: under 1 is in it. */
export function water(x: number, z: number): number {
  const slope = WATER.waves.reduce<number>(
    (sum, [by, k, from]) => sum + by * k * Math.cos(x * k + from),
    0,
  );
  const half = WATER.wide * (1 + 0.3 * Math.sin(x * 0.0031));
  return Math.abs(z - waterMiddle(x)) / Math.hypot(1, slope) / half;
}

/** The rails: one straight line past the yard, where they go by it and which way. */
export const RAILS = { x: -172, way: [0.27, 0.963], half: 13 } as const;
/** How far a place is from the middle of the rails. */
export const rails = (x: number, z: number): number =>
  Math.abs((x - RAILS.x) * RAILS.way[1] - z * RAILS.way[0]);

/** How much of a town there is at a place, from 1 down to 0 for the fields: it ends farther out one way than another, and is thin in patches. */
export function townAt(x: number, z: number): number {
  const way = Math.atan2(x, z);
  const ends = TOWN * (0.86 + 0.17 * Math.sin(way * 2 + 2.4) + 0.14 * Math.sin(way * 5 + 1.1));
  const thin = 0.16 * Math.sin(x * 0.0087 + 1) * Math.sin(z * 0.0071) + 0.1 * Math.sin(x * 0.019 - z * 0.013);
  return 1 - rise(Math.hypot(x, z) / ends - thin, 0.6, 1.12);
}; // prettier-ignore

const f = (x: number): string => x.toFixed(6);

/** The same for the shader: where a place is along the streets, and how near it is to the water and the rails. */
export const STREETS_GLSL = `
vec2 alongAt(vec2 p) {
  float much = smoothstep(${f(BEND.from)}, ${f(BEND.to)}, length(p));
  vec2 g = vec2(p.x * ${f(cos)} - p.y * ${f(sin)}, p.x * ${f(sin)} + p.y * ${f(cos)});
${BENDS.map(({ by, along: way, from }) => `  g += vec2(${f(by[0])}, ${f(by[1])}) * much * sin(dot(p, vec2(${f(way[0])}, ${f(way[1])})) + ${f(from)});`).join('\n')}
  return g;
}
float waterAt(vec2 p) {
  float middle = ${f(WATER.at)}, slope = 0.;
${WATER.waves.map(([by, k, from]) => `  middle += ${f(by)} * sin(p.x * ${f(k)} + ${f(from)}); slope += ${f(by * k)} * cos(p.x * ${f(k)} + ${f(from)});`).join('\n')}
  return abs(p.y - middle) / length(vec2(1., slope)) / (${f(WATER.wide)} * (1. + .3 * sin(p.x * .0031)));
}
float railsAt(vec2 p) {
  return (p.x - ${f(RAILS.x)}) * ${f(RAILS.way[1])} - p.y * ${f(RAILS.way[0])};
}
float townAt(vec2 p) {
  float way = atan(p.x, p.y);
  float ends = ${f(TOWN)} * (.86 + .17 * sin(way * 2. + 2.4) + .14 * sin(way * 5. + 1.1));
  float thin = .16 * sin(p.x * .0087 + 1.) * sin(p.y * .0071) + .1 * sin(p.x * .019 - p.y * .013);
  return 1. - smoothstep(.6, 1.12, length(p) / ends - thin);
}`;
