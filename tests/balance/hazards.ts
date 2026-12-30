import type { Arena } from '../../src/sim/arena';

/**
 * What can hurt the mech in the next while, worked out from what was seen:
 * things that move in a straight line (bullets, bodies, a charge, a landing
 * shell as a circle that is there for a step), bullets that turn, and volleys
 * that are about to be fired, whose aim is settled by where the mech will be.
 */

/** Everything that flies straight, as one list of arrays. Times are in steps from now. */
export interface Movers {
  n: number;
  x: Float64Array;
  y: Float64Array;
  vx: Float64Array;
  vy: Float64Array;
  r: Float64Array;
  /** The time x and y are for. May be before now. */
  t0: Float64Array;
  /** When it is there to hurt, and when it is not. */
  from: Float64Array;
  to: Float64Array;
  /** What a hit costs. */
  w: Float64Array;
  /** How near a miss is to be dreaded. */
  near: Float64Array;
  /** 1 for bullets, which a stillness slows. */
  warp: Float64Array;
}

/** A bullet that turns toward the mech. */
export interface Homer {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  w: number;
  turn: number;
  to: number;
}

/** One bullet of a volley not yet fired. Its heading is settled by where the mech goes. */
export interface Coming {
  mx: number;
  my: number;
  /** How far from the shooter's middle it starts. */
  reach: number;
  /** Where in the volley it goes, in radians from the aim, the attack's own skew with it. */
  off: number;
  /** When it is fired. */
  ts: number;
  speed: number;
  r: number;
  w: number;
  /** Steps of flight it has, from its range. */
  fly: number;
  /** When the aim stops following the mech, or null: it is held at (lockX, lockY). */
  follow: number;
  lockX: number;
  lockY: number;
  locked: boolean;
}

export interface Hazards extends Movers {
  homers: Homer[];
  coming: Coming[];
}

const CAP = 1600;
const col = (): Float64Array => new Float64Array(CAP);

export function createHazards(): Hazards {
  return {
    n: 0,
    ...{ x: col(), y: col(), vx: col(), vy: col(), r: col(), t0: col(), from: col() },
    ...{ to: col(), w: col(), near: col(), warp: col() },
    homers: [],
    coming: [],
  };
}

export const emptyHazards = (hz: Hazards): void => {
  hz.n = 0;
  hz.homers.length = 0;
  hz.coming.length = 0;
};

/** Adds something that flies straight. Returns false when the list is full. */
export function addMover(
  hz: Hazards,
  m: [x: number, y: number, vx: number, vy: number, r: number, t0: number],
  from: number,
  to: number,
  w: number,
  near: number,
  warp: number,
): boolean {
  if (hz.n >= CAP || to <= from) return false;
  const i = hz.n++;
  [hz.x[i], hz.y[i], hz.vx[i], hz.vy[i], hz.r[i], hz.t0[i]] = m;
  [hz.from[i], hz.to[i], hz.w[i], hz.near[i], hz.warp[i]] = [from, to, w, near, warp];
  return true;
}

/**
 * The steps until a circle of `r` flying from (x, y) by (dx, dy) a step meets
 * cover or leaves the floor, or `most` if it does not first. A circle that
 * starts in cover is met at once.
 */
export function rayBlock(
  x: number,
  y: number,
  dx: number,
  dy: number,
  r: number,
  most: number,
  arena: Arena,
): number {
  let t = most;
  const { floor } = arena;
  if (dx > 1e-9) t = Math.min(t, (floor.x + floor.w - r - x) / dx);
  else if (dx < -1e-9) t = Math.min(t, (floor.x + r - x) / dx);
  if (dy > 1e-9) t = Math.min(t, (floor.y + floor.h - r - y) / dy);
  else if (dy < -1e-9) t = Math.min(t, (floor.y + r - y) / dy);
  const { cover } = arena;
  for (let i = 0; i < cover.length; i++) {
    const b = cover[i];
    let near = -Infinity;
    let far = Infinity;
    for (let axis = 0; axis < 2; axis++) {
      const p = axis === 0 ? x : y;
      const d = axis === 0 ? dx : dy;
      const lo = (axis === 0 ? b.x : b.y) - r;
      const hi = (axis === 0 ? b.x + b.w : b.y + b.h) + r;
      if (Math.abs(d) < 1e-9) {
        if (p < lo || p > hi) near = Infinity;
        continue;
      }
      const a = (lo - p) / d;
      const c = (hi - p) / d;
      near = Math.max(near, Math.min(a, c));
      far = Math.min(far, Math.max(a, c));
    }
    if (near <= far && far >= 0 && near < t) t = Math.max(0, near);
  }
  return Math.max(0, t);
}
