import type { MechStats } from '../../src/sim/build';
import { looseShare } from '../../src/sim/heat';
import { pulseCharge } from '../../src/sim/pulse';
import { aegisCharge } from '../../src/sim/aegis';
import type { Rng } from '../../src/sim/rng';
import { GEAR_SLOTS } from '../../src/sim/slots';
import type { World } from '../../src/sim/world';
import type { Verdict } from './check';
import type { Hazards } from './hazards';
import { rushWanted } from './pilotMelee';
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
  // Q uses every back part that is ready, so one good moment for any of them is enough.
  const wanted = GEAR_SLOTS.some((slot) => {
    const has = stats.backs[slot];
    const back = player.backs[slot];
    if (has.pulse) {
      // A pulse clears bullets only: it helps if some are close.
      const near = bulletsWithin(hz, player.x, player.y, has.pulse.radius + 40) > 0;
      return bad && near && pulseCharge(back.pulse, has.pulse) >= 1;
    }
    if (has.aegis) return bad && back.aegis.up === null && aegisCharge(back.aegis, has.aegis) >= 1;
    if (has.stillness) return bad && hz.n > 6 && pulseCharge(back.still, has.stillness) >= 1;
    if (has.rush) return rushWanted(world, stats, bad);
    if (has.vent) {
      const { radius } = has.vent;
      const near = enemies.some((e) => Math.hypot(e.x - player.x, e.y - player.y) < radius);
      const hot = looseShare(player.weapon.heat, stats.heat) > 0.6;
      return near && hot && pulseCharge(back.vent, has.vent) >= 1;
    }
    return false;
  });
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
