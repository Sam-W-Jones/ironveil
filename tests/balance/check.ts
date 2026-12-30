import type { Arena } from '../../src/sim/arena';
import { closestSquared } from '../../src/sim/hits';
import { rayBlock, type Hazards } from './hazards';

/**
 * How a path of the mech fares against what threatens it: where each thing is
 * at every moment, taken as moving in a straight line between the path's
 * samples, and whether the two come closer than their radii while the mech
 * can be hit.
 */

/** A path to try: where the mech is after each step, and when it cannot be hit. */
export interface Plan {
  /** Steps ahead, one more than this many positions. */
  readonly steps: number;
  readonly xs: Float64Array;
  readonly ys: Float64Array;
  /** 1 for a step in which the mech cannot be hit: in a dash, or just after a hit. */
  readonly safe: Uint8Array;
}

export interface Verdict {
  /** The harm it expects, in pips, a hit later counting a little less. */
  hits: number;
  /** A dread of near misses, from 0 up. */
  soft: number;
  /** The step of the first hit, or Infinity. */
  first: number;
}

export interface Rules {
  readonly arena: Arena;
  /** The mech's hitbox. */
  readonly hb: number;
  /** How many steps a hit keeps the mech from the next. */
  readonly after: number;
  /** The distance the enemies' bullets will have flown after k steps: k when nothing slows them. */
  readonly warp: Float64Array;
}

const STRIDE = 3;
const MOST_HITS = 48;
const hitAt = new Float64Array(MOST_HITS);
const hitBy = new Float64Array(MOST_HITS);
let hitN = 0;
let nearest = Infinity;

export const createPlan = (steps: number): Plan => ({
  steps,
  xs: new Float64Array(steps + 1),
  ys: new Float64Array(steps + 1),
  safe: new Uint8Array(steps + 1),
});

/** How far a bullet has flown by time t, in steps: slowed where a stillness slows it. */
function warped(warp: Float64Array, t: number): number {
  if (t <= 0) return t;
  const last = warp.length - 1;
  if (t >= last) return warp[last] + (t - last);
  const i = Math.floor(t);
  return warp[i] + (warp[i + 1] - warp[i]) * (t - i);
}

function lerp(a: Float64Array, t: number): number {
  const i = Math.min(a.length - 2, Math.max(0, Math.floor(t)));
  return a[i] + (a[i + 1] - a[i]) * (t - i);
}

/** Whether the mech is unhittable throughout the steps from a to b. */
function covered(plan: Plan, a: number, b: number): boolean {
  for (let k = Math.max(1, Math.floor(a) + 1); k <= Math.min(plan.steps, Math.ceil(b)); k++) {
    if (plan.safe[k] === 0) return false;
  }
  return true;
}

/**
 * Checks one thing that flies straight against the plan: returns when it
 * first touches the mech, or -1, and leaves how near it came in `nearest`.
 */
function touch(
  plan: Plan,
  rules: Rules,
  [x0, y0, vx, vy, r, t0]: readonly number[],
  from: number,
  to: number,
  slowed: boolean,
): number {
  const sum = r + rules.hb;
  const flown = (t: number): number =>
    slowed ? warped(rules.warp, t) - warped(rules.warp, t0) : t - t0;
  nearest = Infinity;
  const end = Math.min(plan.steps, to);
  for (let k = 0; k < plan.steps; k += STRIDE) {
    const a = Math.max(k, from);
    const b = Math.min(k + STRIDE, end);
    if (b <= a) continue;
    const [fa, fb] = [flown(a), flown(b)];
    const [pax, pay, pbx, pby] = [
      lerp(plan.xs, a),
      lerp(plan.ys, a),
      lerp(plan.xs, b),
      lerp(plan.ys, b),
    ];
    const rx = x0 + vx * fa - pax;
    const ry = y0 + vy * fa - pay;
    const dx = x0 + vx * fb - pbx - rx;
    const dy = y0 + vy * fb - pby - ry;
    const gap = Math.sqrt(closestSquared(rx, ry, dx, dy)) - sum;
    nearest = Math.min(nearest, gap);
    if (gap < 0 && !covered(plan, a, b)) return Math.max(1, a);
  }
  return -1;
}

function note(t: number, w: number): void {
  if (hitN < MOST_HITS) {
    hitAt[hitN] = t;
    hitBy[hitN] = w;
    hitN += 1;
  }
}

/** Works out what a plan costs against everything that threatens it. */
export function judge(plan: Plan, hz: Hazards, rules: Rules, out: Verdict): void {
  hitN = 0;
  let soft = 0;
  const m = hz.n;
  const spec: number[] = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < m; i++) {
    spec[0] = hz.x[i];
    spec[1] = hz.y[i];
    spec[2] = hz.vx[i];
    spec[3] = hz.vy[i];
    spec[4] = hz.r[i];
    spec[5] = hz.t0[i];
    const t = touch(plan, rules, spec, hz.from[i], hz.to[i], hz.warp[i] > 0);
    if (t >= 0) note(t, hz.w[i]);
    else if (nearest < hz.near[i]) soft += (1 - Math.max(0, nearest) / hz.near[i]) * 0.35 * hz.w[i];
  }
  for (const c of hz.coming) {
    const aimT = Math.min(c.ts, c.follow);
    let tx = c.lockX;
    let ty = c.lockY;
    if (!c.locked) {
      const k = Math.max(0, Math.min(plan.steps, aimT));
      tx = lerp(plan.xs, k);
      ty = lerp(plan.ys, k);
    }
    const h = Math.atan2(ty - c.my, tx - c.mx) + c.off;
    const [ux, uy] = [Math.cos(h), Math.sin(h)];
    spec[0] = c.mx + ux * c.reach;
    spec[1] = c.my + uy * c.reach;
    spec[2] = ux * c.speed;
    spec[3] = uy * c.speed;
    spec[4] = c.r;
    spec[5] = c.ts;
    const from = Math.max(0, c.ts);
    let to = c.ts + c.fly;
    let t = touch(plan, rules, spec, from, to, true);
    if (t >= 0) {
      // Only now ask whether cover stops it first.
      to = Math.min(to, c.ts + rayBlock(spec[0], spec[1], spec[2], spec[3], c.r, 200, rules.arena));
      t = touch(plan, rules, spec, from, to, true);
    }
    if (t >= 0) note(t, c.w);
    else if (nearest < 16) soft += (1 - Math.max(0, nearest) / 16) * 0.35 * c.w;
  }
  for (const b of hz.homers) {
    const t = homing(plan, rules, b.x, b.y, b.vx, b.vy, b.r, b.turn, b.to);
    if (t >= 0) note(t, b.w);
  }
  count(plan, rules, out, soft);
}

/** A bullet that turns toward the mech: stepped, since it cannot be drawn as a line. */
function homing(
  plan: Plan,
  rules: Rules,
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  r: number,
  turn: number,
  to: number,
): number {
  let [x, y, vx, vy] = [x0, y0, vx0, vy0];
  const end = Math.min(plan.steps, to);
  for (let t = 1; t <= end; t++) {
    const pace = rules.warp[t] - rules.warp[t - 1];
    const px = plan.xs[t];
    const py = plan.ys[t];
    const off = Math.atan2(vx * (py - y) - vy * (px - x), vx * (px - x) + vy * (py - y));
    const most = turn * pace;
    const a = Math.min(most, Math.max(-most, off));
    const [c, s] = [Math.cos(a), Math.sin(a)];
    [vx, vy] = [vx * c - vy * s, vx * s + vy * c];
    x += vx * pace;
    y += vy * pace;
    if (Math.hypot(x - px, y - py) < r + rules.hb && plan.safe[t] === 0) return t;
  }
  return -1;
}

/** Adds up the hits, letting a hit shield the mech from those just after it. */
function count(plan: Plan, rules: Rules, out: Verdict, soft: number): void {
  let hits = 0;
  let first = Infinity;
  let free = 0;
  for (let n = 0; n < hitN; n++) {
    // The earliest not yet counted.
    let k = -1;
    for (let j = 0; j < hitN; j++) if (hitBy[j] >= 0 && (k < 0 || hitAt[j] < hitAt[k])) k = j;
    if (k < 0) break;
    const t = hitAt[k];
    const w = hitBy[k];
    hitBy[k] = -1;
    if (t < free) continue;
    free = t + rules.after;
    hits += w * (1 - (0.35 * t) / plan.steps);
    first = Math.min(first, t);
  }
  out.hits = hits;
  out.soft = soft;
  out.first = first;
}
