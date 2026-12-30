import type { PatternDef, Point } from '../data/schemas';
import type { Arena } from './arena';
import type { Muzzle } from './patterns';
import { clearRun, isClear } from './sight';
import { touchesSolid } from './solid';

/**
 * Where a bullet begins when it is not at the barrel (Phase 12: a pattern's
 * `begins`): at the wall it would have reached, flying back to where it was
 * fired from, or on a ring round the shooter.
 */

/** Where one bullet starts, which way it heads, and how far it may fly. */
export interface Start extends Point {
  readonly angle: number;
  readonly range: number;
}

type Begun = Pick<PatternDef, 'bulletsPerVolley' | 'bulletRadius' | 'range' | 'hollow'>;

/** The start of bullet i, which would have flown at `angle`. `turn` is how far round the ring the volley begins. Null for one with no room to start. */
export function startOf(
  pattern: Begun & { readonly begins: NonNullable<PatternDef['begins']> },
  i: number,
  angle: number,
  turn: number,
  muzzle: Muzzle,
  arena: Arena,
): Start | null {
  const { begins } = pattern;
  if (begins.at === 'wall') return atWall(pattern, angle, muzzle, arena);
  return onRing(pattern, begins.radius, i, angle, turn, muzzle, arena);
}

/** The last clear place on its way, and back from there. A hollow one goes by the outer walls alone, as cover would not have stopped it. */
function atWall(
  { bulletRadius, range = Infinity, hollow }: Begun,
  angle: number,
  muzzle: Muzzle,
  arena: Arena,
): Start {
  const open = hollow ? { ...arena, cover: [] } : arena;
  // clearRun lets a body touch what it is beside, by a hair less than this. A bullet may not.
  const run = clearRun(muzzle, angle, bulletRadius + 1, arena.width + arena.height, open);
  return {
    x: muzzle.x + Math.cos(angle) * run,
    y: muzzle.y + Math.sin(angle) * run,
    angle: angle + Math.PI,
    range: Math.min(range, run),
  };
}

/** One of the volley's places, spread evenly round the shooter. It heads for the target, or as it would have with none. */
function onRing(
  { bulletsPerVolley, bulletRadius, range = Infinity, hollow }: Begun,
  radius: number,
  i: number,
  angle: number,
  turn: number,
  { x, y, target }: Muzzle,
  arena: Arena,
): Start | null {
  const round = turn + (2 * Math.PI * i) / bulletsPerVolley;
  const at = { x: x + Math.cos(round) * radius, y: y + Math.sin(round) * radius };
  // As from the end of a gun: one with cover between it and the shooter is lost.
  const free =
    hollow ||
    (isClear({ x, y }, at, bulletRadius, arena) && !touchesSolid(at.x, at.y, bulletRadius, arena));
  if (!free) return null;
  const heading = target ? Math.atan2(target.y - at.y, target.x - at.x) : angle;
  return { ...at, angle: heading, range };
}
