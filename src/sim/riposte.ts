import type { MechStats } from './build';
import { setMaker } from './bullets';
import { isTarget } from './enemy';
import { hurtNear } from './enemyHits';
import { flare, nearestTo } from './gear';
import { hurtId } from './pair';
import { fireVolley } from './patterns';
import { clearBullets } from './pulse';
import type { GearSlot } from './slots';
import type { World } from './world';

/** What an aegis does with the hit it takes: a blow to everything near, or missiles at whoever fired it. */
export function answerHit(
  world: World,
  slot: GearSlot,
  stats: MechStats,
  /** The type of enemy the hit came from, or null when nobody knows. */
  enemyId: string | null,
): void {
  const { player, enemies, enemyBullets, playerBullets, content, arena, rng, tuning } = world;
  const { riposte, reprisal } = stats.backs[slot].aegis ?? {};
  const { x, y } = player;
  if (riposte) {
    clearBullets(enemyBullets, x, y, riposte.radius);
    world.tally.enemyHits += hurtNear(enemies, x, y, riposte.radius, riposte.damage);
    flare(world, 'riposte', player, riposte.radius);
  }
  const missile = content.patterns.get(reprisal?.patternId ?? '');
  if (!reprisal || !missile) return;
  const foes = enemies.filter((enemy) => isTarget(enemy, tuning.enemies));
  const makers = foes.filter(({ def }) => def.id === enemyId);
  const target = nearestTo(makers.length > 0 ? makers : foes, player);
  if (!target) return;
  const at = Math.atan2(target.y - y, target.x - x);
  setMaker(playerBullets, 'reprisal');
  for (let k = 0; k < reprisal.count; k++) {
    const facing = at + (k - (reprisal.count - 1) / 2) * FAN;
    const muzzle = { x, y, facing, reach: 14, target, traits: { seeks: hurtId(target) } };
    fireVolley(missile, 0, missile.damage, muzzle, playerBullets, arena, rng, null);
  }
  setMaker(playerBullets, null);
  flare(world, 'reprisal', player, 1, at);
}

/** How far apart they leave, in radians. */
const FAN = 0.7;
