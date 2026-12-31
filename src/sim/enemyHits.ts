import type { Tuning } from '../config/tuning';
import type { Point } from '../data/schemas';
import { endBullet, hasHit, passThrough, type BulletStore } from './bullets';
import { healthOf, isDead, isTarget, phaseShareOf, plateOf, type Enemy } from './enemy';
import { burnDamage } from './burn';
import { breakIce } from './frost';
import { bulletMeets, meetingAngle } from './hits';
import { hurtId, isSecond, partnerOf } from './pair';
import { countOne } from './tally';

/**
 * What your shots do to enemies: health and the deaths that follow, a
 * Bulwark's plate, a Warden's shield, and a boss's next phase.
 */

/** What your bullets did in a step. */
export interface FireResult {
  readonly hits: number;
  readonly kills: number;
  /** Bullets a plate stopped. */
  readonly plateHits: number;
}

/**
 * Lets your bullets hit active enemies anywhere along their paths this step.
 * Each hit takes off the bullet's damage. A bullet is used up by its first
 * hit, or a piercing one by the hit after its last pierce; until then it
 * flies on, and never hits the same enemy twice. Of several enemies it meets
 * in one step, it hits the oldest first. A plate stops it whatever it
 * pierces, unless it pierces shields. Dead enemies are then removed, and
 * added to `dead`, with any they had called in. Returns how many hits there
 * were, and how many enemies your shots killed, which are added to `killsOf`
 * by type.
 */
export function takePlayerFire(
  enemies: Enemy[],
  bullets: BulletStore,
  settings: Tuning['enemies'],
  dead: Enemy[] = [],
  killsOf: Record<string, number> = {},
  /** Told of each hit, before the bullet is used up. */
  hit?: (enemy: Enemy, i: number) => void,
): FireResult {
  let hits = 0;
  let plateHits = 0;
  // From the end, so the bullet a removal moves into slot i has been checked.
  for (let i = bullets.count - 1; i >= 0; i--) {
    for (const enemy of enemies) {
      if (!isTarget(enemy, settings) || hasHit(bullets, i, hurtId(enemy))) continue;
      if (!bulletMeets(bullets, i, enemy, enemy.def.radius)) continue;
      const pierces = bullets.piercesShields[i] === 1;
      if (!pierces && meetsPlate(enemy, bullets, i)) {
        enemy.sincePlateHit = 0;
        plateHits += 1;
      } else {
        const burn = bullets.burns[i];
        const damage =
          burn > 0 ? bullets.damage[i] + burnDamage(enemy, burn, settings) : bullets.damage[i];
        harm(enemy, damage, pierces, enemies);
        hits += 1;
        hit?.(enemy, i);
        if (passThrough(bullets, i, hurtId(enemy))) continue;
      }
      endBullet(bullets, i, true);
      break;
    }
  }
  return { hits, plateHits, kills: bury(enemies, dead, killsOf) };
}

/**
 * Harms every one of `enemies` that reaches into a circle, as where your
 * shell lands, and a pair once. It comes from above, so no plate stops it.
 * `enemies` are all there are to hurt, and not only those near: the other of a
 * pair may be far off, and is found among them. Returns how many.
 */
export function hurtNear(
  enemies: readonly Enemy[],
  x: number,
  y: number,
  radius: number,
  damage: number,
  pierces = false,
): number {
  if (damage <= 0) return 0;
  const hurt = new Set<number>();
  for (const enemy of enemies) {
    if (Math.hypot(enemy.x - x, enemy.y - y) >= radius + enemy.def.radius) continue;
    if (hurt.has(hurtId(enemy))) continue;
    hurt.add(hurtId(enemy));
    harm(enemy, damage, pierces, enemies);
  }
  return hurt.size;
}

/**
 * Takes off an enemy's health, or the share of it a Warden's shield lets
 * through, and more from one that some melee arm holds staggered. A boss's harm stops at its next phase, so one great shot can
 * never skip any of it. A pair has one health, so what one loses its partner
 * among `enemies` loses too.
 */
export function harm(
  enemy: Enemy,
  damage: number,
  pierces: boolean,
  enemies: readonly Enemy[],
): void {
  hurt(enemy, damage, pierces);
  const partner = partnerOf(enemy, enemies);
  if (!partner) return;
  partner.harm = enemy.harm;
  partner.phaseDue = enemy.phaseDue;
}

function hurt(enemy: Enemy, damage: number, pierces: boolean): void {
  const dealt = damage + breakIce(enemy);
  enemy.harm += dealt * enemy.weakness * enemy.frail * (pierces ? 1 : enemy.damageShare);
  enemy.sinceHit = 0;
  const later = enemy.def.phases[enemy.phase];
  if (!later) return;
  const limit = healthOf(enemy) * (1 - phaseShareOf(enemy, enemy.phase));
  if (enemy.harm < limit) return;
  enemy.harm = limit;
  enemy.phaseDue = true;
}

/** Whether bullet i met the front of an enemy with a plate. */
function meetsPlate(enemy: Enemy, bullets: BulletStore, i: number): boolean {
  if (!plateOf(enemy)) return false;
  return covers(enemy, meetingAngle(bullets, i, enemy, enemy.def.radius));
}

/** Whether an enemy's plate is between it and a point, as when you swing at it from there. */
export const stopsFrom = (enemy: Enemy, from: Point): boolean =>
  covers(enemy, Math.atan2(from.y - enemy.y, from.x - enemy.x));

/** Whether an enemy has a plate that covers it in one direction, in radians. */
function covers(enemy: Enemy, angle: number): boolean {
  const plate = plateOf(enemy);
  if (!plate) return false;
  const off = angle - enemy.facing;
  // The same angle, from 0 for dead ahead to π for behind.
  const turn = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
  return turn <= (plate.arcDeg * Math.PI) / 360;
}

/**
 * Takes the dead away, and with each the enemies it called in. Returns how
 * many your shots killed, and adds them to `killsOf`: those that went with
 * their caller are not among them.
 */
function bury(enemies: Enemy[], dead: Enemy[], killsOf: Record<string, number>): number {
  let kills = 0;
  for (const enemy of enemies) {
    // The two of a pair are one.
    if (!isDead(enemy) || isSecond(enemy)) continue;
    kills += 1;
    countOne(killsOf, enemy.def.id);
  }
  if (kills === 0) return 0;
  for (const enemy of enemies) {
    if (!isDead(enemy)) continue;
    for (const other of enemies) if (other.owner === enemy.id) other.harm = healthOf(other);
  }
  for (let k = enemies.length - 1; k >= 0; k--) {
    if (isDead(enemies[k])) dead.push(...enemies.splice(k, 1));
  }
  return kills;
}
