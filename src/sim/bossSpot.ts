import type { Point } from '../data/schemas';
import { bodyFits } from './body';
import type { EnemyContext } from './enemy';
import type { Enemy } from './enemy';

/**
 * Where a boss is set down (plan, Phase 7): in view, so you see it come. The
 * view is 960 by 540 round you, held inside the room as the camera holds it.
 */

/** The view's size: tuning.view, which is fixed. */
const VIEW_W = 960;
const VIEW_H = 540;
/** How many places are tried. */
const TRIES = 96;

/** The edge of the view along one axis, when you stand at `at` in a room of `size`. */
function viewAlong(at: number, size: number, span: number): [number, number] {
  const from = size <= span ? (size - span) / 2 : Math.min(size - span, Math.max(0, at - span / 2));
  return [from, from + span];
}

/** How far a body at `p` reaches out of the view, summed over both axes. 0 when it is wholly in. */
function overhang(p: Point, radius: number, you: Point, width: number, height: number): number {
  const [left, right] = viewAlong(you.x, width, VIEW_W);
  const [top, bottom] = viewAlong(you.y, height, VIEW_H);
  return (
    Math.max(0, left - (p.x - radius)) +
    Math.max(0, p.x + radius - right) +
    Math.max(0, top - (p.y - radius)) +
    Math.max(0, p.y + radius - bottom)
  );
}

/**
 * A seeded spot for a boss of `radius` between bossNear and bossFar from
 * you, whole in the view and clear of cover and of others. If none of its
 * tries is all that, it takes the one that falls least short: of the view
 * first, then of the distances. Null if none fits the floor at all.
 */
export function findBossSpot(radius: number, context: EnemyContext): Point | null {
  const { arena, rng, target, settings, enemies } = context;
  const near = Math.min(settings.bossNear, settings.bossFar);
  const far = Math.max(settings.bossNear, settings.bossFar);
  let best: Point | null = null;
  let bestShort = Infinity;
  for (let k = 0; k < TRIES; k++) {
    const angle = rng.next() * 2 * Math.PI;
    const away = near + rng.next() * (far - near);
    const spot = { x: target.x + Math.cos(angle) * away, y: target.y + Math.sin(angle) * away };
    if (!bodyFits(spot, radius, arena) || crowds(spot, radius, enemies)) continue;
    const out = overhang(spot, radius, target, arena.width, arena.height);
    const short = out > 0 ? out + 1 : 0;
    if (short === 0) return spot;
    if (short < bestShort) {
      best = spot;
      bestShort = short;
    }
  }
  return best;
}

/** Whether a body at `spot` would overlap an enemy already there. */
function crowds(spot: Point, radius: number, enemies: readonly Enemy[]): boolean {
  return enemies.some(
    (enemy) => Math.hypot(enemy.x - spot.x, enemy.y - spot.y) < enemy.def.radius + radius,
  );
}
