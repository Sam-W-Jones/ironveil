import type { BulletStore } from '../sim/bullets';
import { burningShare } from '../sim/burn';
import { makerOf } from '../sim/makers';
import { clearRun } from '../sim/sight';
import { GEAR_SLOTS, type GearSlot } from '../sim/slots';
import { TURNED } from '../sim/turned';
import { frameLooks } from './frameLooks';
import { ringOf } from './looks';
import type { Moment } from './moment';

/** A bullet that goes on through at least this many is a slug, and not a round that happens to pierce. */
const HEAVY = 8;
/** How long the light where a shot sprang off something lasts, in steps. */
const GLINT = 6;

/**
 * What makes some of your bullets unlike others (Phase 12), drawn on the
 * bullets themselves: the line a beam leaves where it bounces, how hot one
 * runs that has stayed on an enemy, the jaws of a pellet that eats, and the
 * tail of a slug. Each shows only while the bullet can still do it.
 */
export class ShotMarks {
  private readonly looks = frameLooks();

  /** Draws them for a mech shown at (x, y). */
  draw(x: number, y: number, moment: Moment): void {
    const { stats, world } = moment;
    for (const slot of GEAR_SLOTS) {
      const settings = stats.guns[slot];
      if (settings?.patternId === undefined || settings.orbit) continue;
      const pattern = world.content.patterns.get(settings.patternId);
      if (!pattern) continue;
      if (pattern.bounces > 0) {
        this.lines(slot, x, y, 2.6, moment);
        this.glints(moment);
      }
      if (pattern.burns > 0) this.lines(slot, x, y, 1.6 + 6 * hottest(moment), moment);
      if (pattern.eats > 0) this.jaws(slot, moment);
      if ((settings.kick ?? 0) > 0) this.slugs(slot, x, y, moment);
    }
    this.turned(moment);
  }

  /** The short, broad tail of a bullet that was an enemy's, so that one sent back is not taken for one that got through. */
  private turned(moment: Moment): void {
    const { marks, tuning } = moment;
    const { slab, flame } = this.looks(tuning);
    each(TURNED, moment, (x, y, way, i, { radius }) => {
      const { turnedTail } = tuning.gear;
      marks.band(x, y, way + Math.PI, turnedTail, radius[i] * 4, flame, 0.6);
      marks.band(x, y, way + Math.PI, turnedTail, radius[i], slab, 0.9);
    });
  }

  /** A line behind each shot, long enough to meet the next, so that a beam shows where it goes. No wall is in it. */
  private lines(slot: GearSlot, x: number, y: number, width: number, moment: Moment): void {
    const { world, marks, tuning } = moment;
    const { slab, flame } = this.looks(tuning);
    each(slot, moment, (atX, atY, way) => {
      const back = way + Math.PI;
      const from = Math.hypot(atX - x, atY - y);
      const most = Math.min(tuning.gear.beamTail, from);
      const length = clearRun({ x: atX, y: atY }, back, 1, most, world.arena);
      marks.band(atX, atY, back, length, width * 3, flame, 0.35);
      marks.band(atX, atY, back, length, width, slab, 0.95);
    });
  }

  /** A spark of your own light where one sprang off a wall. */
  private glints({ world, marks, tuning, alpha }: Moment): void {
    const { edge, flame } = this.looks(tuning);
    for (const { x, y, side, age } of world.impacts) {
      const left = 1 - (age + alpha) / GLINT;
      if (side !== 'player' || left <= 0) continue;
      const reach = 6 + 12 * (1 - left);
      marks.onPlane(x, y, reach, ringOf(edge, 3 * left, reach), left);
      marks.onPlane(x, y, 15, flame, 0.8 * left);
    }
  }

  /** Open jaws before each pellet that can still eat a bullet. */
  private jaws(slot: GearSlot, moment: Moment): void {
    const { marks, tuning } = moment;
    const { edge } = this.looks(tuning);
    each(slot, moment, (x, y, way, i, { eats, radius }) => {
      if (eats[i] <= 0) return;
      const reach = radius[i] * 2.6;
      marks.arc(x, y, way, 1.15, reach, ringOf(edge, 3, reach), 0.95);
    });
  }

  /** The long tail of one heavy round. */
  private slugs(slot: GearSlot, x: number, y: number, moment: Moment): void {
    const { marks, tuning } = moment;
    const { slab, flame } = this.looks(tuning);
    each(slot, moment, (atX, atY, way, i, { pierce, hits, radius, range }) => {
      if (pierce[i] + hits[i] < HEAVY) return;
      const { slugTail } = tuning.gear;
      const back = way + Math.PI;
      const length = Math.min(slugTail, Math.hypot(atX - x, atY - y));
      const strength = Math.min(1, range[i] / slugTail);
      marks.band(atX, atY, back, length, radius[i] * 4, flame, 0.5 * strength);
      marks.band(atX, atY, back, length, radius[i] * 0.5, slab, 0.6 * strength);
      marks.band(atX, atY, back, length * 0.45, radius[i] * 1.5, slab, strength);
    });
  }
}

/** Calls `draw` for each bullet of one maker that is on its way: where it is, which way it goes, and its place in the store. */
function each(
  maker: GearSlot | typeof TURNED,
  { world: { playerBullets: store }, alpha }: Moment,
  draw: (x: number, y: number, way: number, i: number, store: BulletStore) => void,
): void {
  const { count, x, y, prevX, prevY, vx, vy } = store;
  for (let i = 0; i < count; i++) {
    if (makerOf(store, i) !== maker || (vx[i] === 0 && vy[i] === 0)) continue;
    const atX = prevX[i] + (x[i] - prevX[i]) * alpha;
    const atY = prevY[i] + (y[i] - prevY[i]) * alpha;
    draw(atX, atY, Math.atan2(vy[i], vx[i]), i, store);
  }
}

/** How far the enemy that has burnt longest has got, from 0 to 1. */
function hottest({ world, tuning }: Moment): number {
  let most = 0;
  for (const enemy of world.enemies) most = Math.max(most, burningShare(enemy, tuning.enemies));
  return most;
}
