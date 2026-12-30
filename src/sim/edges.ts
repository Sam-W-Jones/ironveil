import type { PatternDef } from '../data/schemas';
import type { EnemyContext } from './enemy';
import type { Muzzle } from './patterns';

/**
 * Where a volley starts when it comes from the room's edges (plan, Phase 4:
 * the Loom's last phase): somewhere along one of the four, picked by the
 * seed, facing straight in. A wall of bullets comes from the middle of its
 * edge. An edge close to you is swapped for the one across the room, so
 * nothing appears on top of you.
 */
export function edgeMuzzle(pattern: PatternDef, context: EnemyContext): Muzzle {
  const { arena, rng, target, settings } = context;
  const { x, y, w, h } = arena.floor;
  let edge = rng.int(0, 3);
  const gaps = [target.y - y, x + w - target.x, y + h - target.y, target.x - x];
  if (gaps[edge] < settings.edgeClear) edge = (edge + 2) % 4;
  const along = pattern.wall ? 0.5 : 0.04 + 0.92 * rng.next();
  // Just inside, so the first bullets are clear of the wall they come from.
  const inset = pattern.bulletRadius + 1;
  const spots = [
    { x: x + w * along, y: y + inset, facing: Math.PI / 2 },
    { x: x + w - inset, y: y + h * along, facing: Math.PI },
    { x: x + w * along, y: y + h - inset, facing: -Math.PI / 2 },
    { x: x + inset, y: y + h * along, facing: 0 },
  ];
  return { ...spots[edge], reach: 0, target };
}
