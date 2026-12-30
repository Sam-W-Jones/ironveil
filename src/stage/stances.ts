import { machineOf, MACHINES } from '../models/machines';
import type { EnemyDef } from '../data/schemas';
import type { Enemy } from '../sim/enemies';
import type { Standing } from './enemyBody';
import type { Moment } from './moment';
import { depthOf, yawOf } from './space';

/**
 * How an enemy stands: where it is and which way it faces, and, for those
 * that have two bodies or arms that move, which body it wears and how it
 * holds its arms (plan, Phase 10).
 */

/** What an enemy with a gun and a blade has out. The Twain's model has these stances. */
export const STANCES = { blade: 0, gun: 1, lunge: 2 } as const;

/** Whether an enemy is one of a pair, with a body for each of the two. */
export function isPair({ model }: EnemyDef): boolean {
  const machine = machineOf(model);
  return machine !== null && MACHINES[machine].second !== undefined;
}

/** Whether an enemy is the second of a pair, which has a body of its own: the one of its type that came later. */
export const isSecond = (enemy: Enemy, enemies: readonly Enemy[]): boolean =>
  isPair(enemy.def) && enemies.some(({ id, def }) => def.id === enemy.def.id && id < enemy.id);

/**
 * The stance an enemy takes, after `last`. A boss's arms go by its phase. One
 * of a pair gets out what it is about to use, and keeps it out until it uses
 * the other: the blade before a lunge, and the gun before it fires.
 */
export function stanceOf(enemy: Enemy, last: number): number {
  const machine = machineOf(enemy.def.model);
  if (!machine || !MACHINES[machine].arms) return 0;
  if (!isPair(enemy.def)) return enemy.phase;
  const { charge, warning, attack } = enemy;
  if (charge) return STANCES.lunge;
  if (warning?.kind === 'lane') return STANCES.blade;
  if (attack?.kind === 'fire') return STANCES.gun;
  return last === STANCES.lunge ? STANCES.blade : last;
}

/** Where an enemy shown at (x, y) stands and faces, in its model's units. */
export function standingOf(
  enemy: Enemy,
  x: number,
  y: number,
  unit: number,
  stance: number,
  moment: Moment,
): Standing {
  return {
    ...standingAt(x, y, yawOf(moment.space, enemy.facing), unit, moment),
    stance,
    rooted: enemy.def.move.kind === 'stand',
    crouch: enemy.pause > 0 ? 0.8 : (enemy.warning?.share ?? 0) * 0.7,
  };
}

/** Standing still at (x, y), turned by `yaw`. */
export const standingAt = (
  x: number,
  y: number,
  yaw: number,
  unit: number,
  { space }: Moment,
): Standing => ({
  x: x / unit,
  z: depthOf(space, y) / unit,
  yaw,
  aim: yaw,
  rooted: false,
  crouch: 0,
});
