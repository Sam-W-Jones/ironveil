import type { PileDef } from '../data/meleeSchemas';
import { noteBlow } from './blows';
import type { MechStats } from './build';
import { isTarget, type Enemy } from './enemy';
import { throwEnemy } from './enemyShove';
import { guardOnce, meleeHit } from './meleeHit';
import { hurtId } from './pair';
import { isClear } from './sight';
import { GEAR_SLOTS, type GearSlot } from './slots';
import { shotDamage, type GunSettings } from './weapon';
import type { World } from './world';

/**
 * A pile driver (plan, Phase 12): the trigger draws it back, as any charge,
 * and let go it strikes the nearest enemy straight in front, very hard. What
 * it hits is thrown, and a wall or cover behind that hurts it again: see
 * enemyShove.ts.
 */
export interface Pile {
  /** Steps since the last blow: 0 in the step it falls. Null before the first. */
  age: number | null;
  /** The way it went, in radians, and with what share of its full force. */
  angle: number;
  share: number;
  /** What hits on you have added to the blow being drawn back. */
  extra: number;
}

export const createPile = (): Pile => ({ age: null, angle: 0, share: 0, extra: 0 });

/** It is let go, with this much of its full force. */
export function startPile(pile: Pile, angle: number, share: number): void {
  pile.age = 0;
  pile.angle = angle;
  pile.share = share;
}

/** You were hit: some pile drivers being drawn back take it into the blow. */
export function weighDown({ player }: World, stats: MechStats): void {
  for (const slot of GEAR_SLOTS) {
    const gun = player.weapon.guns[slot];
    const def = stats.guns[slot]?.pile;
    if (def?.perHit === undefined || gun.charge === 0) continue;
    gun.pile.extra = Math.min(def.mostExtra, gun.pile.extra + def.perHit);
  }
}

/** Runs the pile driver on one arm for one step: the blow, in the step it is let go. */
export function stepPile(
  world: World,
  slot: GearSlot,
  arm: GunSettings,
  def: PileDef,
  stats: MechStats,
): void {
  const { player, tally } = world;
  const gun = player.weapon.guns[slot];
  const { pile } = gun;
  if (pile.age !== 0) {
    if (gun.charge === 0) pile.extra = 0;
    if (pile.age !== null) pile.age += 1;
    return;
  }
  const { angle, share, extra } = pile;
  pile.age += 1;
  pile.extra = 0;
  const force = share + extra;
  const damage = shotDamage(arm, 1, force);
  const line = inLine(world, def, angle);
  for (const [i, enemy] of (def.through ? line : line.slice(0, 1)).entries()) {
    if (!meleeHit(world, arm, enemy, damage, player, stats, guardOnce(i === 0))) break;
    tally.pileHits += 1;
    throwEnemy(enemy, angle, def.throws * share, Math.round(def.slamDamage * force));
    noteBlow(world, 'pile', enemy, enemy.def.radius, angle);
  }
}

/** What stands in its line and in the clear, the nearest first. */
function inLine({ player, enemies, arena, tuning }: World, def: PileDef, angle: number): Enemy[] {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const found: { enemy: Enemy; at: number }[] = [];
  for (const enemy of enemies) {
    if (!isTarget(enemy, tuning.enemies)) continue;
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    const along = dx * cos + dy * sin;
    const { radius } = enemy.def;
    if (along < 0 || Math.abs(dy * cos - dx * sin) >= def.width / 2 + radius) continue;
    if (along - radius >= def.reach || !isClear(player, enemy, 0, arena)) continue;
    found.push({ enemy, at: along - radius });
  }
  found.sort((a, b) => a.at - b.at || a.enemy.id - b.enemy.id);
  const known = new Set<number>();
  // The two of a pair are one.
  return found
    .map(({ enemy }) => enemy)
    .filter((enemy) => !known.has(hurtId(enemy)) && known.add(hurtId(enemy)));
}
