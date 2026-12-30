import type { MechStats } from '../../src/sim/build';
import { looseShare } from '../../src/sim/heat';
import { pulseCharge } from '../../src/sim/pulse';
import { aegisCharge } from '../../src/sim/aegis';
import type { Rng } from '../../src/sim/rng';
import type { World } from '../../src/sim/world';
import type { Verdict } from './check';
import type { Hazards } from './hazards';
import type { Skill } from './skills';

/**
 * When to use the back part, which has a best moment for each kind: a pulse
 * when bullets are on the mech, an aegis or a stillness when a hit is coming
 * and nothing else will stop it, a vent when the gun is hot and enemies are
 * close. It presses at a moment, not for ever.
 */
export function backWanted(
  world: World,
  stats: MechStats,
  hz: Hazards,
  verdict: Verdict,
  skill: Skill,
  rng: Rng,
): boolean {
  const { player, enemies } = world;
  const soon = (skill.backWithinMs * 60) / 1000;
  const bad = verdict.hits > 0.4 && verdict.first <= soon;
  let wanted = false;
  if (stats.pulse) {
    if (pulseCharge(player.pulse, stats.pulse) < 1) return false;
    // A pulse clears bullets only: it helps if some are close.
    wanted = bad && bulletsWithin(hz, player.x, player.y, stats.pulse.radius + 40) > 0;
  } else if (stats.aegis) {
    wanted = bad && player.aegis.up === null && aegisCharge(player.aegis, stats.aegis) >= 1;
  } else if (stats.stillness) {
    wanted = bad && pulseCharge(player.still, stats.stillness) >= 1 && hz.n > 6;
  } else if (stats.vent) {
    const near = enemies.some(
      (e) => Math.hypot(e.x - player.x, e.y - player.y) < stats.vent!.radius,
    );
    wanted =
      near &&
      looseShare(player.weapon.heat, stats.heat) > 0.6 &&
      pulseCharge(player.vent, stats.vent) >= 1;
  }
  return wanted && rng.next() >= skill.backForgets;
}

/** How many of the bullets in the list are within `radius` of a point, now. */
function bulletsWithin(hz: Hazards, x: number, y: number, radius: number): number {
  let n = 0;
  for (let i = 0; i < hz.n; i++) {
    if (hz.warp[i] === 0) continue;
    if (Math.hypot(hz.x[i] - x, hz.y[i] - y) < radius) n += 1;
  }
  return n;
}
