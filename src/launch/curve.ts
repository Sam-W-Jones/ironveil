/** The curves the launch moves along. Every one is worked out from the time alone, so any moment can be drawn by itself. */

export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
export const mix = (a: number, b: number, share: number): number => a + (b - a) * share;

/** How far `at` is on its way from `from` to `to`, from 0 to 1. */
export const span = (at: number, from: number, to: number): number =>
  to > from ? clamp01((at - from) / (to - from)) : at >= to ? 1 : 0;

/** Starts slowly and ends slowly: a heavy thing getting going, and stopping. */
export const smooth = (x: number): number => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
/** Starts slowly and ends at full speed. The higher `power`, the later it goes. */
export const lateGo = (x: number, power = 2): number => clamp01(x) ** power;
/** Starts at full speed and settles. */
export const settle = (x: number, power = 2): number => 1 - (1 - clamp01(x)) ** power;

/** Goes past its mark by about `past` and comes back to it, as something heavy thrown to a stop does. */
export const overshoot = (x: number, past = 0.12): number => {
  const t = clamp01(x);
  return settle(t, 3) + past * 4.2 * Math.sin(t * Math.PI) * (1 - t) * t;
};

/** What follows a blow at `at`: a quick rise and a slow end. `over` is how long it takes to be nearly gone. */
export const shock = (now: number, at: number, over: number, rise = 40): number => {
  const t = now - at;
  return t <= 0 ? 0 : Math.exp((-3.2 * t) / over) * Math.min(1, t / rise);
};

/** A number from 0 to 1 for a whole number, always the same one. */
export const spread = (i: number, salt = 0): number => {
  const x = Math.sin(i * 12.9898 + salt * 78.233 + 1.7) * 43758.5453;
  return x - Math.floor(x);
};

/** A shiver from -1 to 1 that never repeats itself to the eye. `rate` scales how fast it goes. */
export const shiver = (t: number, salt = 0, rate = 1): number =>
  Math.sin(t * 61 * rate + salt * 2.1) * 0.5 +
  Math.sin(t * 97 * rate + salt * 4.7) * 0.32 +
  Math.sin(t * 37 * rate + salt) * 0.18;

/** A slow wander from -1 to 1. */
export const wander = (t: number, salt = 0): number =>
  Math.sin(t * 0.9 + salt * 3.1) * 0.6 + Math.sin(t * 1.7 + salt * 1.3) * 0.4;

/** From 0 to 1 at a speed that grows with the way already gone: `k` is how steeply. */
export const rush = (t: number, k: number): number =>
  (Math.exp(k * clamp01(t)) - 1) / (Math.exp(k) - 1);

/** A way through marks, each a time and a value, that neither stops at any of them nor overshoots: it is level only at the first, the last, and where it turns back. */
export function through(
  t: number,
  marks: readonly (readonly [at: number, value: number])[],
): number {
  const last = marks.length - 1;
  if (t <= marks[0][0]) return marks[0][1];
  if (t >= marks[last][0]) return marks[last][1];
  const i = marks.findIndex(([at]) => t < at) - 1;
  const slope = (j: number): number =>
    (marks[j + 1][1] - marks[j][1]) / (marks[j + 1][0] - marks[j][0]);
  // Between two slopes the smaller counts for more, so that it never goes past a mark.
  const at = (j: number): number => {
    if (j === 0 || j === last) return 0;
    const [a, b] = [slope(j - 1), slope(j)];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const [[x0, y0], [x1, y1]] = [marks[i], marks[i + 1]];
  const wide = x1 - x0;
  const u = (t - x0) / wide;
  const [u2, u3] = [u * u, u * u * u];
  return (
    (2 * u3 - 3 * u2 + 1) * y0 +
    (u3 - 2 * u2 + u) * wide * at(i) +
    (3 * u2 - 2 * u3) * y1 +
    (u3 - u2) * wide * at(i + 1)
  );
}
