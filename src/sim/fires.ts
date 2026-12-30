import type { MechStats } from './build';
import { dashShare } from './dash';
import { isTarget } from './enemy';
import { harm } from './enemyHits';
import { MAX_FIRES } from './limits';
import { hurtId } from './pair';
import { stepsIn } from './time';
import type { World } from './world';

/**
 * Burning floor (Phase 12), as a dash may leave behind it: patches that hurt
 * the enemies who stand in them, every so often for as long as they burn, and
 * never you. However many patches one stands in, it burns once. A flier is
 * over it, and a patch burns on whatever becomes of the part that lit it.
 */
export interface Fire {
  readonly x: number;
  readonly y: number;
  /** In pixels. */
  readonly radius: number;
  /** Steps since it was lit, and the age it goes out at. */
  age: number;
  readonly steps: number;
  /** What each enemy in it loses, every `every` steps. */
  readonly damage: number;
  readonly every: number;
}

/** What a dash that leaves the floor burning says of it. */
export interface FireSettings {
  readonly radius: number;
  readonly ms: number;
  readonly damage: number;
  readonly everyMs: number;
}

/** A patch is lit once the mech is this share of its radius from the last, so that they run into one another. */
const APART = 0.8;

/** Lights a patch where a dash has just been, if it leaves fire. */
export function lightFire({ player, fires }: World, stats: MechStats): void {
  const { leaves } = stats.dash;
  if (leaves?.what !== 'fire' || dashShare(player.dash, stats.dash) === 0) return;
  const { radius, ms, damage, everyMs } = leaves;
  const { prevX: x, prevY: y } = player;
  const last = fires.at(-1);
  if (last && last.age < last.steps && Math.hypot(last.x - x, last.y - y) < radius * APART) return;
  // The oldest makes way.
  if (fires.length >= MAX_FIRES) fires.shift();
  const every = Math.max(1, Math.round(stepsIn(everyMs)));
  fires.push({ x, y, radius, age: 0, steps: stepsIn(ms), damage, every });
}

/** Burns what stands in the fires, and puts out those that are over. Returns how many enemies it hurt. */
export function burn({ fires, enemies, tuning, tick }: World): number {
  let hits = 0;
  if (fires.length === 0) return hits;
  const burnt = new Set<number>();
  for (const enemy of enemies) {
    if (enemy.def.flies || burnt.has(hurtId(enemy)) || !isTarget(enemy, tuning.enemies)) continue;
    let most = 0;
    for (const { x, y, radius, damage, every } of fires) {
      if (tick % every !== 0 || damage <= most) continue;
      if (Math.hypot(enemy.x - x, enemy.y - y) < radius + enemy.def.radius) most = damage;
    }
    if (most === 0) continue;
    burnt.add(hurtId(enemy));
    harm(enemy, most, false, enemies);
    hits += 1;
  }
  let kept = 0;
  for (const fire of fires) {
    fire.age += 1;
    if (fire.age >= fire.steps) continue;
    fires[kept] = fire;
    kept += 1;
  }
  fires.length = kept;
  return hits;
}
