import type { ChargeDef } from '../data/schemas';
import { noCrates } from './arena';
import { setMaker, type BulletStore } from './bullets';
import { smashUnder } from './crates';
import type { Charge, Enemy, EnemyContext } from './enemy';
import { harm } from './enemyHits';
import { push } from './enemyMoves';
import { laneOf, stopOf, trailOf } from './lanes';
import { fireVolley } from './patterns';
import { doubleVolley } from './phantoms';
import { STEPS_PER_SECOND, stepsIn } from './time';
import { finishAttack, patternOf, prepare } from './windups';

/**
 * Charges (plan, Phases 4 and 10): the run down the lane the warning showed,
 * what it leaves behind it, what comes of it where it ends, and the next of
 * a chain.
 */

/** The windup is over: it is off, in this very step. */
export function beginCharge(enemy: Enemy, attack: ChargeDef, { arena, tally }: EnemyContext): void {
  const angle = enemy.facing + enemy.skew;
  const left = laneOf(enemy, attack, angle, arena);
  enemy.facing = angle;
  enemy.charge = {
    dirX: Math.cos(angle),
    dirY: Math.sin(angle),
    left,
    trailLeft: trailOf(enemy),
    toNext: attack.trail?.everyPx ?? Infinity,
  };
  tally.charges += 1;
}

/**
 * Carries a charge one step on, and then the time it stands there. Returns
 * how many volleys it fired.
 */
export function stepCharge(enemy: Enemy, bullets: BulletStore, context: EnemyContext): number {
  const { arena, crates } = context;
  const { charge, attack } = enemy;
  if (attack?.kind !== 'charge') return 0;
  if (!charge) {
    enemy.stun -= 1;
    if (enemy.stun <= 0) finishAttack(enemy);
    return 0;
  }
  const length = Math.min(charge.left, attack.speed / STEPS_PER_SECOND);
  charge.left -= length;
  // It goes through crates, breaking each it meets, and stops at real cover.
  const blocked = push(enemy, charge.dirX * length, charge.dirY * length, noCrates(arena));
  // A flier goes over them instead.
  if (!enemy.def.flies) smashUnder(crates, enemy, enemy.def.radius);
  leaveTrail(enemy, charge, length, attack, bullets, context);
  if (charge.left > 0 && !blocked) return 0;
  return endCharge(enemy, charge, attack, bullets, context);
}

/** Leaves a bullet under it each time it has gone far enough. */
function leaveTrail(
  enemy: Enemy,
  charge: Charge,
  length: number,
  { trail }: ChargeDef,
  bullets: BulletStore,
  { content, arena, rng }: EnemyContext,
): void {
  charge.toNext -= length;
  charge.trailLeft -= length;
  if (!trail || charge.toNext > 0 || charge.trailLeft < 0) return;
  // Just where the lane showed it, which the step may have gone a little past.
  const x = enemy.x + charge.dirX * charge.toNext;
  const y = enemy.y + charge.dirY * charge.toNext;
  charge.toNext += trail.everyPx;
  const pattern = patternOf(trail, content.patterns);
  const { facing } = enemy;
  setMaker(bullets, enemy.def.id);
  const muzzle = { x, y, facing, reach: 0, target: null };
  fireVolley(pattern, 0, pattern.damage, muzzle, bullets, arena, rng, null);
  setMaker(bullets, null);
}

/** Where it stops: what comes back off it, what it does to itself, and then the next charge or the stand. */
function endCharge(
  enemy: Enemy,
  { dirX, dirY }: Charge,
  attack: ChargeDef,
  bullets: BulletStore,
  context: EnemyContext,
): number {
  const { again = [], burst, crash, stunMs } = attack;
  const stop = stopOf(enemy, dirX, dirY, context.arena);
  enemy.charge = null;
  if (stop && burst !== undefined) comeBack(enemy, burst, bullets, context);
  const crashed = crash !== undefined && stop === 'cover';
  if (crashed) harm(enemy, crash.damage, true, context.enemies);
  if (!crashed && enemy.chain < again.length) {
    enemy.chain += 1;
    prepare(enemy, attack, context);
  } else {
    enemy.stun = Math.ceil(stepsIn(crashed ? crash.stunMs : stunMs));
    if (enemy.stun === 0) finishAttack(enemy);
  }
  return stop && burst !== undefined ? 1 : 0;
}

/** Fires a pattern back the way the charge came. */
function comeBack(
  enemy: Enemy,
  patternId: string,
  bullets: BulletStore,
  { content, arena, rng, phantoms }: EnemyContext,
): void {
  const pattern = patternOf({ patternId }, content.patterns);
  const { x, y, facing, def } = enemy;
  const muzzle = { x, y, facing: facing + Math.PI, reach: def.radius, target: null };
  const from = bullets.count;
  setMaker(bullets, def.id);
  fireVolley(pattern, 0, pattern.damage, muzzle, bullets, arena, rng, null);
  setMaker(bullets, null);
  doubleVolley(bullets, from, muzzle, arena, phantoms);
}
