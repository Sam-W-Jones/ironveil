import type { MechStats } from './build';
import { circleMeetsArc } from './arc';
import { dashShare } from './dash';
import { isTarget } from './enemy';
import { harm, stopsFrom } from './enemyHits';
import { shoveEnemy } from './enemyShove';
import { hitScale } from './hitScale';
import { hurtId } from './pair';
import { GEAR_SLOTS } from './slots';
import { noteHit } from './struck';
import type { World } from './world';

/**
 * A shield that rams (Phase 12: a shield's `ram`): dash with it up and each
 * enemy it meets in front is struck and thrown, once a dash. A plate that
 * faces you stops it, as it would a blade. Returns how many it hurt.
 */
export function ramWithShield(world: World, stats: MechStats): number {
  const { player, enemies, tuning } = world;
  const { dash } = player;
  if (dashShare(dash, stats.dash) <= 0) return 0;
  let hits = 0;
  for (const slot of GEAR_SLOTS) {
    const shield = stats.guns[slot]?.shield;
    if (!shield?.ram || !player.weapon.guns[slot].up) continue;
    const { x, y, aim } = player;
    const arc = { x, y, reach: shield.radius + shield.ram.reach, heading: aim, half: shield.half };
    for (const enemy of enemies) {
      if (!isTarget(enemy, tuning.enemies) || dash.struck.includes(hurtId(enemy))) continue;
      if (!circleMeetsArc(enemy.x, enemy.y, enemy.def.radius, arc)) continue;
      dash.struck.push(hurtId(enemy));
      if (stopsFrom(enemy, player)) {
        enemy.sincePlateHit = 0;
        continue;
      }
      harm(enemy, shield.ram.damage * hitScale(player, stats), false, enemies);
      shoveEnemy(enemy, Math.atan2(enemy.y - y, enemy.x - x), shield.ram.shove);
      player.weapon.guns[slot].sinceShot = 0;
      noteHit(world, stats, enemy, slot, 0);
      hits += 1;
    }
  }
  world.tally.rams += hits;
  return hits;
}
