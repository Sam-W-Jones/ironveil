import type { Point } from '../data/schemas';
import type { MechStats } from './build';
import { dashStepDistance } from './dash';
import { MAX_SMOKE } from './limits';
import { stepsIn } from './time';
import type { World } from './world';

/**
 * A cloud of smoke (Phase 12), as a dash may leave behind it. While you stand
 * in it, enemies and their turning bullets go for the place you went in at,
 * the dash's start, and not for you. Nothing else is hidden: bullets already
 * flying go as they went, and what is aimed at where you are, as a charge, may
 * still find you. Of several clouds you are in, the newest.
 */
export interface Smoke extends Point {
  readonly radius: number;
  /** Where the dash that left it began. */
  readonly entry: Point;
  /** Steps since it was left, and the age it is gone at. */
  age: number;
  readonly steps: number;
}

/** Leaves one in the step a dash that does so begins, half way along the dash. */
export function leaveSmoke({ player, smoke }: World, stats: MechStats): void {
  const { leaves } = stats.dash;
  if (leaves?.what !== 'smoke' || player.dash.age !== 0) return;
  if (smoke.length >= MAX_SMOKE) smoke.shift();
  const half = (dashStepDistance(player.dash, stats.dash) * stepsIn(stats.dash.durationMs)) / 2;
  const { prevX: x, prevY: y } = player;
  const at = { x: x + player.dash.dirX * half, y: y + player.dash.dirY * half };
  smoke.push({ ...at, radius: leaves.radius, entry: { x, y }, age: 0, steps: stepsIn(leaves.ms) });
}

/** Ages the clouds, and takes away those that have blown away. */
export function ageSmoke({ smoke }: World): void {
  let kept = 0;
  for (const cloud of smoke) {
    cloud.age += 1;
    if (cloud.age >= cloud.steps) continue;
    smoke[kept] = cloud;
    kept += 1;
  }
  smoke.length = kept;
}

/** The place you went in at, if you stand in smoke: what the enemies go for in your stead. Else null. */
export function hiddenAt({ player, smoke }: Pick<World, 'player' | 'smoke'>): Point | null {
  for (let i = smoke.length - 1; i >= 0; i--) {
    const { x, y, radius, entry } = smoke[i];
    if (Math.hypot(player.x - x, player.y - y) < radius) return entry;
  }
  return null;
}
