import type { Point } from '../data/schemas';
import { removeBullet } from './bullets';
import { push } from './enemyMoves';
import { flare, type Ward } from './gear';
import { clearBullets } from './pulse';
import { stepsIn } from './time';
import type { World } from './world';

/**
 * Ground that stays where a back part made it (Phase 12): the ring of a
 * standing wave, which goes on clearing bullets, and an aegis's dome, which
 * nothing gets into. Your shots pass out of both.
 */

export function raiseWard(world: World, kind: Ward['kind'], radius: number, ms: number): void {
  const { x, y } = world.player;
  world.field.wards.push({ kind, x, y, radius, age: 0, steps: Math.ceil(stepsIn(ms)) });
}

/** Whether a point is under a dome. */
export const underDome = ({ field }: Pick<World, 'field'>, { x, y }: Point): boolean =>
  field.wards.some(
    (ward) => ward.kind === 'dome' && Math.hypot(ward.x - x, ward.y - y) <= ward.radius,
  );

/** Runs every ward for one step: after the bullets have moved, before any can hit you. */
export function stepWards(world: World): void {
  const { field, enemyBullets, enemies, arena } = world;
  let kept = 0;
  for (const ward of field.wards) {
    ward.age += 1;
    if (ward.age > ward.steps) continue;
    field.wards[kept] = ward;
    kept += 1;
    clearBullets(enemyBullets, ward.x, ward.y, ward.radius, (i) => {
      flare(world, 'eat', { x: enemyBullets.x[i], y: enemyBullets.y[i] });
      removeBullet(enemyBullets, i);
    });
    if (ward.kind !== 'dome') continue;
    for (const enemy of enemies) {
      const { def } = enemy;
      // A boss is too heavy to move, and what stands never does.
      if (def.rank === 'boss' || def.move.kind === 'stand') continue;
      const [dx, dy] = [enemy.x - ward.x, enemy.y - ward.y];
      const gap = Math.hypot(dx, dy);
      const over = ward.radius + def.radius - gap;
      if (over <= 0) continue;
      const [ux, uy] = gap > 0 ? [dx / gap, dy / gap] : [1, 0];
      const out = Math.min(over, PUSH);
      push(enemy, ux * out, uy * out, arena);
    }
  }
  field.wards.length = kept;
}

/** The most a dome moves an enemy in a step. */
const PUSH = 8;
