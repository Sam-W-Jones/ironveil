import type { Enemy } from './enemy';
import { flare } from './gear';
import { isSmall } from './stagger';
import { stepsIn } from './time';
import type { World } from './world';

/**
 * Hard frost (Phase 12: a coupling's `frost` on a maul). What the ring staggers
 * stands frozen, and the next hit on it, whatever it comes from, shatters the
 * ice: it does so much more, and the enemy is free again. See hurt in
 * enemyHits.ts, which cannot tell the room of it: settleFrost does.
 */
export interface FrostSettings {
  readonly ms: number;
  readonly shatters: number;
}

/** Freezes one that a ring has just struck, unless that very ring broke the ice on it. `scale` is how hard you hit now. */
export function freezeOver(
  world: World,
  enemy: Enemy,
  { ms, shatters }: FrostSettings,
  scale: number,
): void {
  if (!isSmall(enemy) || enemy.shattered) return;
  enemy.frozen = Math.max(enemy.frozen, Math.ceil(stepsIn(ms)));
  enemy.brittle = shatters * scale;
  flare(world, 'freeze', enemy, enemy.def.radius * 1.7);
}

/** What the ice adds to a hit, which breaks it. */
export function breakIce(enemy: Enemy): number {
  const { brittle, frozen } = enemy;
  if (brittle <= 0 || frozen <= 0) return 0;
  enemy.brittle = 0;
  enemy.frozen = 0;
  enemy.shattered = true;
  return brittle;
}

/** Shows and counts the ice that broke in this step, on the living and the dead. */
export function settleFrost(world: World): void {
  for (const enemy of [...world.enemies, ...world.dead]) {
    if (!enemy.shattered) continue;
    enemy.shattered = false;
    flare(world, 'shatter', enemy, enemy.def.radius * 2.4, enemy.id);
  }
}
