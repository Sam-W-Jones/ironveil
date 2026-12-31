import type { PatternDef } from '../data/schemas';
import { isDown } from '../sim/armour';
import { makerOf } from '../sim/makers';
import { armMount } from '../sim/mounts';
import { GEAR_SLOTS, perSlot } from '../sim/slots';
import { chargeShare, type ArmSlot, type GunSettings } from '../sim/weapon';
import { frameLooks } from './frameLooks';
import { ringOf } from './looks';
import type { Moment } from './moment';

/** A charge that grows by more than this in one frame was filled, and not held. */
const LEAP = 0.3;
/** How many studs stand round a charge that will burst. */
const STUDS = 8;

/**
 * What the charge of an upgraded lance shows (Phase 12): the rings that close
 * on you as a dash fills it, and the studs round one that will burst into a
 * ring, on the gun, on the bolt, and as the ring itself.
 */
export class ChargeMarks {
  private readonly looks = frameLooks();
  /** Each arm's charge when last drawn, and the seconds since a dash filled it. */
  private readonly last = perSlot(() => ({ share: 0, since: Infinity }));

  /** Draws them for a mech shown at (x, y). */
  draw(x: number, y: number, moment: Moment): void {
    const { world, stats } = moment;
    const { player, content } = world;
    for (const slot of GEAR_SLOTS) {
      const settings = stats.guns[slot];
      if (!settings?.charge) continue;
      const share = isDown(player.armour) ? 0 : chargeShare(player.weapon.guns[slot], settings);
      if (settings.onDash === 'charge') this.filled(slot, settings, share, x, y, moment);
      const full = content.patterns.get(settings.charge.full ?? '');
      if (full?.burst === undefined) continue;
      if (share >= 1) this.studs(...this.muzzle(slot, settings, x, y, moment), 11, moment);
      this.bolts(slot, full, moment);
    }
  }

  /** Where an arm's barrel ends, on a mech shown at (x, y). */
  private muzzle(
    slot: ArmSlot,
    { barrelLength }: GunSettings,
    x: number,
    y: number,
    { world: { player }, tuning }: Moment,
  ): [number, number] {
    const { x: atX, y: atY } = armMount({ x, y, aim: player.aim }, slot, tuning.arms);
    const [cos, sin] = [Math.cos(player.aim), Math.sin(player.aim)];
    return [atX + cos * barrelLength, atY + sin * barrelLength];
  }

  /** Two rings that close on you as the dash fills it, and a point of light ahead for as long as it is full. */
  private filled(
    slot: ArmSlot,
    settings: GunSettings,
    share: number,
    x: number,
    y: number,
    moment: Moment,
  ): void {
    const { world, marks, tuning, dt, time } = moment;
    const { edge, flame, slab } = this.looks(tuning);
    const last = this.last[slot];
    last.since = share >= 1 && share - last.share > LEAP ? 0 : last.since + dt;
    last.share = share;
    const through = (last.since * 1000) / Math.max(1, tuning.gear.fillMs);
    for (const late of [0, 0.3]) {
      const s = (through - late) / (1 - late);
      if (s < 0 || s >= 1) continue;
      const reach = 14 + 62 * (1 - s) ** 2;
      marks.onPlane(x, y, reach, ringOf(edge, 3 + 3 * s, reach), 0.4 + 0.6 * s);
    }
    if (share < 1) return;
    const [atX, atY] = this.muzzle(slot, settings, x, y, moment);
    const shiver = 0.8 + 0.2 * Math.sin(time * 50);
    marks.band(atX, atY, world.player.aim, 46, 4 * shiver, slab, 0.95);
    marks.onPlane(atX, atY, 16, flame, shiver);
  }

  /** Studs in a ring, turning. */
  private studs(x: number, y: number, radius: number, { marks, tuning, time }: Moment): void {
    const { edge } = this.looks(tuning);
    for (let k = 0; k < STUDS; k++) {
      const angle = time * 5 + (k * 2 * Math.PI) / STUDS;
      marks.arc(x, y, angle, 0.22, radius, ringOf(edge, 4, radius), 1);
    }
  }

  /** The studs on each bolt that will burst, and the ring that runs out with what it burst into. */
  private bolts(slot: ArmSlot, full: PatternDef, moment: Moment): void {
    const { world, marks, tuning, alpha } = moment;
    const ring = world.content.patterns.get(full.burst ?? '');
    const { count, x, y, prevX, prevY, vx, vy, range, burst } = world.playerBullets;
    const { edge, flame } = this.looks(tuning);
    for (let i = 0; i < count; i++) {
      if (makerOf(world.playerBullets, i) !== slot) continue;
      const atX = prevX[i] + (x[i] - prevX[i]) * alpha;
      const atY = prevY[i] + (y[i] - prevY[i]) * alpha;
      if (burst[i] >= 0) this.studs(atX, atY, full.bulletRadius * 2.4, moment);
      if (!ring?.range || range[i] > ring.range) continue;
      // Each carries its own part of the ring, so where a wall stops one there is a gap.
      const way = Math.atan2(vy[i], vx[i]);
      const out = Math.max(6, ring.range - range[i]);
      const [midX, midY] = [atX - Math.cos(way) * out, atY - Math.sin(way) * out];
      const left = 1 - out / ring.range;
      const half = Math.PI / ring.bulletsPerVolley;
      marks.arc(midX, midY, way, half, out, ringOf(edge, 2 + 6 * left, out), 0.3 + 0.7 * left);
      marks.arc(midX, midY, way, half, out, flame, 0.5 * left * left);
    }
  }
}
