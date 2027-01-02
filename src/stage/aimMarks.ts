import { isDown } from '../sim/armour';
import { lockLeft } from '../sim/heat';
import { GEAR_SLOTS, perSlot } from '../sim/slots';
import { readyShare } from '../sim/weapon';
import { frameLooks } from './frameLooks';
import { ringOf } from './looks';
import type { Moment } from './moment';

/** Left clear between the arcs of two arms, in radians. */
const GAP = 0.22;

/**
 * The wait of your slow arms, round the point you aim at, as that is where you
 * look: each has its part of a ring, the left arm's on the left. It closes as
 * the arm comes back to ready, flares as it is, and is gone until the next shot.
 * While heat has the arms locked it stays open.
 */
export class AimMarks {
  private readonly looks = frameLooks();
  /** Seconds since each arm was last seen to come ready. */
  private readonly since = perSlot(() => Infinity);
  private readonly last = perSlot(() => 1);

  draw({ world, stats, tuning, marks, dt, staging }: Moment): void {
    const { player, refit } = world;
    const at = player.gear.aimAt;
    if (!at || staging || refit || isDown(player.armour)) return;
    const { aimRingPx: radius, aimRingWidth: width, aimFlareMs, aimRingAlpha } = tuning.readyLook;
    if (radius <= 0) return;
    const { edge } = this.looks(tuning);
    const locked = lockLeft(player.weapon.heat, stats.heat);
    const slow = GEAR_SLOTS.filter((slot) => stats.guns[slot]?.ready);
    for (const [k, slot] of slow.entries()) {
      const share = readyShare(player.weapon.guns[slot], stats.guns[slot], locked) ?? 1;
      this.since[slot] = share >= 1 && this.last[slot] < 1 ? 0 : this.since[slot] + dt;
      this.last[slot] = share;
      // One alone closes from above, and two have a side each.
      const middle = slow.length === 1 ? -Math.PI / 2 : Math.PI + (k * 2 * Math.PI) / slow.length;
      const whole = Math.PI / slow.length - (slow.length > 1 ? GAP / 2 : 0);
      if (share < 1) {
        marks.arc(at.x, at.y, middle, whole, radius, ringOf(edge, 1, radius), 0.12);
        const half = Math.max(0.05, whole * share);
        const lit = aimRingAlpha * (0.5 + 0.5 * share);
        marks.arc(at.x, at.y, middle, half, radius, ringOf(edge, width, radius), lit);
        continue;
      }
      const left = 1 - (this.since[slot] * 1000) / Math.max(1, aimFlareMs);
      if (left <= 0) continue;
      const reach = radius + 2 * left;
      marks.arc(at.x, at.y, middle, whole, reach, ringOf(edge, width + 2 * left, reach), left);
    }
  }
}
