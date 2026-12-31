import type { Tuning } from '../config/tuning';
import type { Arena } from './arena';
import { isLocked, isRooted, stepAttacks } from './attacks';
import type { BulletStore } from './bullets';
import { letDie } from './burn';
import { stepCharge } from './charges';
import { isActive, isTarget, plateOf, type Enemy, type EnemyContext } from './enemy';
import { stepShove } from './enemyShove';
import { moveEnemy, push } from './enemyMoves';
import { isSigning, stepPairs } from './pair';
import { stepStagger } from './stagger';
import { STEPS_PER_SECOND } from './time';
import { turnBody, turnsItself } from './turning';

/**
 * Enemies, one step at a time. Each moves in its own way (enemyMoves.ts),
 * turns to face you, and goes through its attacks (attacks.ts), all of it
 * said by its data. Walkers find their way round cover (flow.ts).
 *
 * A new enemy warms up first: for warmupMs it does nothing, and it can
 * neither hurt nor be hurt. The game draws it being built.
 */

export * from './enemy';
export { hurtNear, takePlayerFire } from './enemyHits';

/**
 * Ages, moves, turns and fires every enemy for one step. Their bullets go in
 * `bullets`. Returns how many volleys they fired. In a step they do not `act`
 * in, as while a core holds the room (see sidePace.ts), only what you do to
 * them goes on.
 */
export function stepEnemies(
  enemies: Enemy[],
  bullets: BulletStore,
  context: EnemyContext,
  act = true,
): number {
  for (const enemy of enemies) {
    enemy.prevX = enemy.x;
    enemy.prevY = enemy.y;
    if (enemy.sinceHit !== null) enemy.sinceHit += 1;
    letDie(enemy, context.settings);
    if (enemy.sincePlateHit !== null) enemy.sincePlateHit += 1;
    stepShove(enemy, context.arena, context.shove);
  }
  if (!act) return 0;
  for (const enemy of enemies) enemy.age += 1;
  stepPairs(context);
  let volleys = 0;
  // Any called in during the step join the end, and wait until the next.
  const count = enemies.length;
  for (let k = 0; k < count; k++) volleys += stepEnemy(enemies[k], bullets, context);
  separate(enemies, context.arena, context.settings);
  shield(enemies, context.settings);
  return volleys;
}

function stepEnemy(enemy: Enemy, bullets: BulletStore, context: EnemyContext): number {
  if (enemy.frozen > 0) {
    enemy.frozen -= 1;
    if (enemy.frozen === 0) enemy.brittle = 0;
    return 0;
  }
  if (enemy.pause > 0) {
    enemy.pause -= 1;
    return 0;
  }
  // One a shell has just killed is gone by the end of the step.
  if (!isTarget(enemy, context.settings)) return 0;
  if (stepStagger(enemy)) return 0;
  if (enemy.charge || enemy.stun > 0) {
    return stepCharge(enemy, bullets, context);
  }
  if (!isRooted(enemy) && !isSigning(enemy)) moveEnemy(enemy, context);
  look(enemy, context);
  return stepAttacks(enemy, bullets, context);
}

/** Aims at you and faces you, unless its aim is locked. One with a plate turns only so fast, and some turn by themselves. */
function look(enemy: Enemy, { target, tally }: EnemyContext): void {
  if (isLocked(enemy)) return;
  enemy.aimX = target.x;
  enemy.aimY = target.y;
  if (turnsItself(enemy)) {
    // Its sign is a warning like any other, and is heard as one.
    if (turnBody(enemy)) tally.warnings += 1;
    return;
  }
  const dx = target.x - enemy.x;
  const dy = target.y - enemy.y;
  if (dx === 0 && dy === 0) return;
  const most = ((plateOf(enemy)?.turnDegPerSec ?? Infinity) * Math.PI) / 180 / STEPS_PER_SECOND;
  if (most === Infinity) {
    enemy.facing = Math.atan2(dy, dx);
    return;
  }
  const cos = Math.cos(enemy.facing);
  const sin = Math.sin(enemy.facing);
  const off = Math.atan2(cos * dy - sin * dx, cos * dx + sin * dy);
  enemy.facing += Math.min(most, Math.max(-most, off));
}

/** Works out which enemies a Warden shields now. A Warden never shields another, nor half of a pair. */
function shield(enemies: readonly Enemy[], settings: Tuning['enemies']): void {
  for (const enemy of enemies) {
    enemy.damageShare = 1;
    if (enemy.def.aura || enemy.pair) continue;
    for (const warden of enemies) {
      const { aura } = warden.def;
      if (!aura || !isTarget(warden, settings)) continue;
      if (Math.hypot(warden.x - enemy.x, warden.y - enemy.y) > aura.radius) continue;
      enemy.damageShare = Math.min(enemy.damageShare, aura.damageScale);
    }
  }
}

/** How much an enemy gives way when another is in its place: 0 for one that must stay where it is. */
function give(enemy: Enemy, settings: Tuning['enemies']): number {
  const { def, windup, charge, pause } = enemy;
  if (def.move.kind === 'stand' || windup !== null || charge || pause > 0) return 0;
  // A boss does not move until it has warmed up.
  if (def.rank === 'boss' && !isActive(enemy, settings)) return 0;
  return 1 / (def.radius * def.radius);
}

/**
 * Pushes overlapping enemies apart, so two never stack into what looks like
 * one: two of a size half each, a bigger one less, and one that is charging
 * or about to fire not at all. Fliers pass over walkers. Two exactly on top
 * of each other part along x.
 */
function separate(enemies: Enemy[], arena: Arena, settings: Tuning['enemies']): void {
  for (let a = 0; a < enemies.length; a++) {
    for (let b = a + 1; b < enemies.length; b++) {
      const one = enemies[a];
      const two = enemies[b];
      if (one.def.flies !== two.def.flies) continue;
      const dx = two.x - one.x;
      const dy = two.y - one.y;
      const distance = Math.hypot(dx, dy);
      const overlap = one.def.radius + two.def.radius - distance;
      if (overlap <= 0) continue;
      const first = give(one, settings);
      const total = first + give(two, settings);
      if (total === 0) continue;
      const ux = distance > 0 ? dx / distance : 1;
      const uy = distance > 0 ? dy / distance : 0;
      const back = (overlap * first) / total;
      const forth = overlap - back;
      if (back > 0) push(one, -ux * back, -uy * back, arena);
      if (forth > 0) push(two, ux * forth, uy * forth, arena);
    }
  }
}
