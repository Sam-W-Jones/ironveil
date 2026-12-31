import { machineOf, MACHINES } from '../models/machines';
import type { EnemyDef } from '../data/schemas';
import type { Enemy } from '../sim/enemies';
import type { Standing } from './enemyBody';
import type { Moment } from './moment';
import { depthOf, roundYawOf, yawOf } from './space';
import type { StagedEnemy } from './staging';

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

/**
 * The stance an enemy takes. A boss's arms go by its phase. Of a pair, the
 * one that comes close has its blade out and the other its gun, unless it is
 * about to use what the other has.
 */
export function stanceOf(enemy: Enemy): number {
  const machine = machineOf(enemy.def.model);
  if (!machine || !MACHINES[machine].arms) return 0;
  const { id, pair, charge, warning, attack } = enemy;
  if (!pair) return enemy.phase;
  if (charge) return STANCES.lunge;
  if (warning?.kind === 'lane') return STANCES.blade;
  if (attack?.kind === 'fire') return STANCES.gun;
  return (id === pair.id) === pair.firstNear ? STANCES.blade : STANCES.gun;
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
    ...standingAt(enemy.def, x, y, enemy.facing, unit, moment),
    stance,
    flight: moment,
    rooted: enemy.def.move.kind === 'stand',
    crouch: enemy.pause > 0 ? 0.8 : (enemy.warning?.share ?? 0) * 0.7,
  };
}

/**
 * Standing still at (x, y) and facing one way. One that is fixed to the floor
 * fires all round it, so it is stretched as the room is: turned as a whole,
 * its side arms would point as much as 17 degrees off their own shots.
 */
export function standingAt(
  { model }: EnemyDef,
  x: number,
  y: number,
  facing: number,
  unit: number,
  { space }: Moment,
): Standing {
  const machine = machineOf(model);
  const fixed = machine !== null && MACHINES[machine].fixed === true;
  const yaw = fixed ? roundYawOf(facing) : yawOf(space, facing);
  return {
    x: x / unit,
    z: depthOf(space, y) / unit,
    yaw,
    aim: yaw,
    rooted: false,
    crouch: 0,
    deep: fixed ? depthOf(space, 1) : 1,
  };
}

/** The same as a scripted scene has it: on its feet, whatever it flies on. */
export function stagedStanding(usual: Standing, staged: StagedEnemy): Standing {
  const { deep = 1 } = usual;
  // A scene's turns are true ones, and one that is stretched has to be turned by what they are in its own shape.
  const own = (yaw: number): number =>
    deep === 1 ? yaw : Math.atan2(Math.sin(yaw), Math.cos(yaw) / deep);
  return {
    ...usual,
    flight: undefined,
    yaw: own(staged.yaw),
    aim: own(staged.yaw + staged.head),
    rooted: !staged.walks,
    crouch: staged.crouch,
    staged,
  };
}
