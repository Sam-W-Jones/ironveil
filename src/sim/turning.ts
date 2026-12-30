import { moveOf, type Enemy } from './enemy';
import { STEPS_PER_SECOND, stepsIn } from './time';

/**
 * Bodies that turn by themselves (plan, Phase 10: the Turnstile). One turns
 * at its own rate whatever you do, so its plate and what it fires go round
 * with it. Some turn back the other way now and then, after a sign.
 */

/** How it turns by itself in the phase it is in, or null for one that faces you. */
function turnOf(enemy: Enemy): { radians: number; every: number; sign: number } | null {
  const move = moveOf(enemy);
  if (move.kind !== 'stand' || !move.turn) return null;
  const { degPerSec, back } = move.turn;
  return {
    radians: (degPerSec * Math.PI) / 180 / STEPS_PER_SECOND,
    every: back ? Math.max(1, Math.round(stepsIn(back.everyMs))) : 0,
    sign: back ? stepsIn(back.signMs) : 0,
  };
}

/** How fast it turns by itself, in radians a second: 0 for one that faces you. */
export const turnRateOf = (enemy: Enemy): number =>
  (turnOf(enemy)?.radians ?? 0) * STEPS_PER_SECOND;

export const turnsItself = (enemy: Enemy): boolean => turnOf(enemy) !== null;

/**
 * Turns it for one step. `legLeft` counts the steps until it turns back.
 * Returns whether its sign that it will has just begun.
 */
export function turnBody(enemy: Enemy): boolean {
  const turn = turnOf(enemy);
  if (!turn) return false;
  enemy.facing += enemy.turn * turn.radians;
  if (turn.every === 0) return false;
  // Its first stretch, or one that a change of the numbers has cut short.
  if (enemy.legLeft <= 0 || enemy.legLeft > turn.every) enemy.legLeft = turn.every;
  enemy.legLeft -= 1;
  if (enemy.legLeft > 0) return enemy.legLeft === turn.sign;
  enemy.turn = enemy.turn === 1 ? -1 : 1;
  enemy.legLeft = turn.every;
  return false;
}

/** How far through the sign that it is about to turn back it is, from 0 to 1, or null outside one. */
export function backShare(enemy: Enemy): number | null {
  const turn = turnOf(enemy);
  if (!turn || turn.every === 0 || enemy.legLeft <= 0 || enemy.legLeft > turn.sign) return null;
  return 1 - enemy.legLeft / turn.sign;
}

/** Which way it will face in `steps` steps, for the scanner. One that does not turn by itself faces as it does now. */
export function facingAfter(enemy: Enemy, steps: number): number {
  const turn = turnOf(enemy);
  if (!turn) return enemy.facing;
  const { every, radians } = turn;
  // Steps until it turns back, and then every so often again.
  let left = every === 0 ? Infinity : enemy.legLeft > 0 ? enemy.legLeft : every;
  let [facing, way, rest] = [enemy.facing, enemy.turn as number, steps];
  while (rest > 0) {
    const part = Math.min(rest, left);
    facing += way * radians * part;
    rest -= part;
    way = -way;
    left = every;
  }
  return facing;
}
