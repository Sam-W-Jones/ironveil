import type { Arena } from './arena';
import { circleMeetsArc, type Arc } from './arc';
import { isPhantom, removeBullet, type BulletStore } from './bullets';
import { isTarget, type Enemy } from './enemies';
import { harm, stopsFrom } from './enemyHits';
import { hurtId } from './pair';
import { isClear } from './sight';
import type { Tuning } from '../config/tuning';
import { stepsIn } from './time';

/** A blade's sweep (plan, Phase 4: the arc blade): what one does. */
export interface SweepSettings {
  /** How far it reaches from the mech's centre, in pixels. */
  readonly radius: number;
  /** Half of its arc, in radians. */
  readonly half: number;
  /** What each enemy in it loses, once. */
  readonly damage: number;
  /** How long it goes on cutting. It moves with the mech, but keeps the way it was swung. */
  readonly ms: number;
  /** Whether it destroys the enemy bullets in it: an offline blade does not. */
  readonly cuts: boolean;
  /** Whether those it destroys go back as yours: see turned.ts. */
  readonly turns?: boolean;
}

/** A blade's last sweep. */
export interface Sweep {
  /** Steps since it began: 0 in the step it does. It counts on once the cut is over. Null before the first. */
  age: number | null;
  /** The way the middle of the arc points, in radians. */
  angle: number;
  /** The ids of the enemies it has hurt, so it hurts each once. */
  readonly struck: number[];
  /** The share of a charge that went into it: see edge.ts. */
  charge: number;
}

export const createSweep = (): Sweep => ({ age: null, angle: 0, struck: [], charge: 0 });

export function startSweep(sweep: Sweep, angle: number): void {
  sweep.age = 0;
  sweep.angle = angle;
  sweep.struck.length = 0;
  sweep.charge = 0;
}

/** Whether the sweep is cutting in the current step. */
export const isSweeping = (sweep: Sweep, settings: SweepSettings): boolean =>
  sweep.age !== null && sweep.age < stepsIn(settings.ms);

/**
 * Hurts every enemy in the arc that is not in `struck`, and adds it there. It
 * must be able to be hurt, and not be behind cover. A plate that faces the
 * middle of the arc stops it, as it would a bullet. `lands` is told of each it
 * hurts. Returns how many.
 * The dead are taken away by takePlayerFire, later in the same step.
 */
export function strikeArc(
  enemies: readonly Enemy[],
  arc: Arc,
  damage: number,
  struck: number[],
  arena: Arena,
  settings: Tuning['enemies'],
  lands: (enemy: Enemy) => void = () => undefined,
): number {
  let hits = 0;
  for (const enemy of enemies) {
    if (!isTarget(enemy, settings) || struck.includes(hurtId(enemy))) continue;
    if (!circleMeetsArc(enemy.x, enemy.y, enemy.def.radius, arc)) continue;
    if (!isClear(arc, enemy, 0, arena)) continue;
    struck.push(hurtId(enemy));
    if (stopsFrom(enemy, arc)) {
      enemy.sincePlateHit = 0;
      continue;
    }
    harm(enemy, damage, false, enemies);
    lands(enemy);
    hits += 1;
  }
  return hits;
}

/**
 * Destroys every bullet with any part in the arc, but for phantoms, which a
 * blade goes through. `take` is what is done with each, which takes it out of
 * the store. Returns how many.
 */
export function cutBullets(
  bullets: BulletStore,
  arc: Arc,
  take: (i: number) => void = (i) => removeBullet(bullets, i),
): number {
  let cut = 0;
  // From the end, so the bullet a removal moves into slot i has been checked.
  for (let i = bullets.count - 1; i >= 0; i--) {
    if (isPhantom(bullets, i)) continue;
    if (!circleMeetsArc(bullets.x[i], bullets.y[i], bullets.radius[i], arc)) continue;
    take(i);
    cut += 1;
  }
  return cut;
}
