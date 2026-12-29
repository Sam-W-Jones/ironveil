import { isDead, type Enemy } from '../sim/enemies';
import { stepsIn } from '../sim/time';

/**
 * The sums behind the hit flashes, the spawn warning and the death burst
 * (plan, task 9), kept apart from Phaser so they can be tested alone. All of
 * them count simulation steps, so they hold still while the game is paused
 * and keep time with it when it slows down.
 */

/**
 * How strong a flash is, `since` steps after the hit that started it: 1 in
 * the hit's step, falling evenly to nothing once `flashMs` has passed. 0
 * before any hit.
 */
export function flashStrength(since: number | null, flashMs: number): number {
  const steps = stepsIn(flashMs);
  if (since === null || since >= steps) return 0;
  return 1 - since / steps;
}

/**
 * The spawn warning's radius, for an enemy `age` steps old: `scale` times its
 * radius when it appears, closing evenly to its edge at the moment it warms
 * up.
 */
export function warningRadius(
  age: number,
  warmupMs: number,
  radius: number,
  scale: number,
): number {
  const steps = stepsIn(warmupMs);
  const left = steps > 0 ? Math.max(0, 1 - age / steps) : 0;
  return radius * (1 + (scale - 1) * left);
}

/** Where an enemy died, and the step its burst began. */
export interface Burst {
  readonly x: number;
  readonly y: number;
  /** The enemy's radius: the burst starts at its edge. */
  readonly radius: number;
  readonly born: number;
}

/** How far through a burst is at step `tick`, from 0 when it begins to 1 when it is over. */
export function burstShare(burst: Burst, tick: number, deathMs: number): number {
  const steps = stepsIn(deathMs);
  // It is drawn a moment before the step it began in has ended.
  return steps > 0 ? Math.min(1, Math.max(0, (tick - burst.born) / steps)) : 1;
}

/** A colour `share` of the way from `from` to `to`, both as 0xrrggbb. */
export function mixColor(from: number, to: number, share: number): number {
  let mixed = 0;
  for (const shift of [16, 8, 0]) {
    const a = (from >> shift) & 0xff;
    const b = (to >> shift) & 0xff;
    mixed |= Math.round(a + (b - a) * share) << shift;
  }
  return mixed;
}

/**
 * Notices enemies that were killed since it last looked. The simulation
 * removes an enemy in the step it dies, so a killed one is simply gone from
 * the list, with its damage at or past its health. Those a room reset removes
 * are not dead, so they make no burst.
 */
export class DeathWatch {
  private readonly seen: Enemy[] = [];

  /** Calls `died` for each enemy that was here last time and has since been killed. */
  look(enemies: readonly Enemy[], died: (enemy: Enemy) => void): void {
    for (const enemy of this.seen) {
      if (isDead(enemy) && !enemies.includes(enemy)) died(enemy);
    }
    this.seen.length = 0;
    this.seen.push(...enemies);
  }
}
