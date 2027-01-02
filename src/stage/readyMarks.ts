import { isDown } from '../sim/armour';
import { lockLeft } from '../sim/heat';
import { makerOf } from '../sim/makers';
import { armMount } from '../sim/mounts';
import { GEAR_SLOTS, perSlot } from '../sim/slots';
import { stepsIn } from '../sim/time';
import { readyShare, waitOf, type ArmSlot } from '../sim/weapon';
import type { Tuning } from '../config/tuning';
import { frameLooks } from './frameLooks';
import { ringOf } from './looks';
import type { Moment } from './moment';

/** How many studs stand round a beam that will burst. */
const STUDS = 8;

/**
 * How brightly the coil of a slow arm is lit, this far on its way back to ready:
 * dark when it has just fired, coming up after that, and fully lit at ready.
 */
export function coilOf(share: number, { from, most }: Tuning['readyLook']): number {
  if (share >= 1) return 1;
  const up = Math.max(0, (share - from) / Math.max(0.01, 1 - from));
  return most * up * up;
}

/**
 * How a slow gun says that it is ready (Phase 12 and after): its barrel fills
 * with light from the stock to the muzzle, and a ring closes on that. Neither
 * comes while heat has it locked. With it, the rings that close on you as a dash
 * makes it ready, and the studs of a beam that will burst, and that burst's own
 * ring. The same wait is shown where you aim: see aimMarks.ts.
 */
export class ReadyMarks {
  private readonly looks = frameLooks();
  /** Whether a dash had made each arm's next shot wide when last drawn, and the seconds since one did. */
  private readonly last = perSlot(() => ({ wide: false, dashed: Infinity }));

  /** Draws them for a mech shown at (x, y). */
  draw(x: number, y: number, moment: Moment): void {
    const { world, stats, tuning, dt } = moment;
    const { player, content } = world;
    const locked = lockLeft(player.weapon.heat, stats.heat);
    for (const slot of GEAR_SLOTS) {
      const settings = stats.guns[slot];
      const gun = player.weapon.guns[slot];
      const last = this.last[slot];
      const share = readyShare(gun, settings, locked);
      const pattern = content.patterns.get(settings?.patternId ?? '');
      if (share === null || !settings || !pattern || isDown(player.armour)) {
        Object.assign(last, { wide: false, dashed: Infinity });
        continue;
      }
      last.dashed = gun.wide && !last.wide ? 0 : last.dashed + dt;
      last.wide = gun.wide;
      const { x: fromX, y: fromY } = armMount({ x, y, aim: player.aim }, slot, tuning.arms);
      const long = settings.barrelLength;
      const [atX, atY] = [fromX + Math.cos(player.aim) * long, fromY + Math.sin(player.aim) * long];
      this.barrel(fromX, fromY, long, share, moment);
      const wait = waitOf(gun, settings, locked);
      const soon = wait / Math.max(1, stepsIn(settings.ready?.aheadMs ?? 0));
      this.closes(atX, atY, soon, gun.wide, moment);
      this.closing(x, y, last.dashed, moment);
      if (pattern.ray && pattern.burst !== undefined) {
        if (share >= 1) this.studs(atX, atY, 11, moment);
        this.ring(slot, pattern.burst, moment);
      }
    }
  }

  /** The light in the barrel, as far along it as it is on its way, with a brighter head while it runs. */
  private barrel(
    x: number,
    y: number,
    long: number,
    share: number,
    { world, marks, tuning }: Moment,
  ): void {
    const { flame, slab } = this.looks(tuning);
    const { barrelPx, lightPx } = tuning.readyLook;
    const { aim } = world.player;
    const reach = long * share;
    if (reach < 1) return;
    marks.band(x, y, aim, reach, barrelPx, slab, 0.35 + 0.6 * coilOf(share, tuning.readyLook));
    if (share >= 1) return;
    const [headX, headY] = [x + Math.cos(aim) * reach, y + Math.sin(aim) * reach];
    marks.onPlane(headX, headY, lightPx, flame, 0.5 + 0.5 * share);
  }

  /** The ring that closes on the muzzle in the last of its wait, `soon` from 1 to 0. A shot that a dash has made wide shows a broad light ahead. */
  private closes(
    x: number,
    y: number,
    soon: number,
    wide: boolean,
    { world, marks, tuning, time }: Moment,
  ): void {
    const { edge, flame, slab } = this.looks(tuning);
    const { lightPx, ringPx } = tuning.readyLook;
    if (soon > 0 && soon < 1) {
      const reach = lightPx + (ringPx - lightPx) * soon;
      marks.onPlane(x, y, reach, ringOf(edge, 2.5, reach), 0.95 - 0.6 * soon);
    }
    if (!wide) return;
    const shiver = 0.8 + 0.2 * Math.sin(time * 50);
    marks.band(x, y, world.player.aim, 46, 4 * shiver, slab, 0.95);
    marks.onPlane(x, y, 16, flame, shiver);
  }

  /** Two rings that close on you as a dash makes the next shot ready. */
  private closing(x: number, y: number, since: number, { marks, tuning }: Moment): void {
    const { edge } = this.looks(tuning);
    const through = (since * 1000) / Math.max(1, tuning.gear.fillMs);
    for (const late of [0, 0.3]) {
      const s = (through - late) / (1 - late);
      if (s < 0 || s >= 1) continue;
      const reach = 14 + 62 * (1 - s) ** 2;
      marks.onPlane(x, y, reach, ringOf(edge, 3 + 3 * s, reach), 0.4 + 0.6 * s);
    }
  }

  /** Studs in a ring, turning. */
  private studs(x: number, y: number, radius: number, { marks, tuning, time }: Moment): void {
    const { edge } = this.looks(tuning);
    for (let k = 0; k < STUDS; k++) {
      const angle = time * 5 + (k * 2 * Math.PI) / STUDS;
      marks.arc(x, y, angle, 0.22, radius, ringOf(edge, 4, radius), 1);
    }
  }

  /** The ring that runs out with what a beam has burst into. */
  private ring(slot: ArmSlot, id: string, moment: Moment): void {
    const { world, marks, tuning, alpha } = moment;
    const ring = world.content.patterns.get(id);
    const { count, x, y, prevX, prevY, vx, vy, range } = world.playerBullets;
    const { edge, flame } = this.looks(tuning);
    if (!ring?.range) return;
    for (let i = 0; i < count; i++) {
      if (makerOf(world.playerBullets, i) !== slot || range[i] > ring.range) continue;
      const atX = prevX[i] + (x[i] - prevX[i]) * alpha;
      const atY = prevY[i] + (y[i] - prevY[i]) * alpha;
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
