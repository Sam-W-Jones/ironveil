import { Vector3 } from 'three';
import { isDown } from '../sim/armour';
import { dashShare, dashStepDistance } from '../sim/dash';
import { plantedRate } from '../sim/standQuirks';
import { stepsIn } from '../sim/time';
import { frameLooks } from './frameLooks';
import { leapOf } from './leap';
import { ringOf } from './looks';
import type { Moment } from './moment';
import { place } from './space';

const at = new Vector3();

/** How many puffs make a cloud of smoke. */
const PUFFS = 14;
/** How long the line of a cut and the arc of a kick stay, in seconds. */
const LINGER = 0.28;
/** How many marks of light a skate leaves behind it, and how far apart they are, in pixels. */
const TRAIL = 24;
const TRAIL_GAP = 13;

/** The way a dash that cuts has gone. */
interface Cut {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly length: number;
  age: number;
}

/** A dash that sprang off something. */
interface Kick {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  age: number;
}

/**
 * What the legs show of their upgrade (Phase 12): the weight of standing, a
 * skate, a dash that strikes or springs, where a jump will land, and smoke.
 */
export class LegMarks {
  private readonly looks = frameLooks();
  private readonly kicks: Kick[] = [];
  private readonly trail: { readonly x: number; readonly y: number }[] = [];
  private cut: Cut | null = null;
  /** How many times this dash had sprung when it last drew, or null before it has. */
  private sprung: number | null = null;

  draw(moment: Moment): void {
    const { player } = moment.world;
    const x = player.prevX + (player.x - player.prevX) * moment.alpha;
    const y = player.prevY + (player.y - player.prevY) * moment.alpha;
    if (!isDown(player.armour)) {
      this.planted(x, y, moment);
      this.skate(x, y, moment);
      this.ram(x, y, moment);
    }
    this.kick(moment);
    this.smoke(moment);
    this.jump(x, y, moment);
  }

  /** The floor lights as the legs settle, and four claws of light hold on once they have. */
  private planted(x: number, y: number, { world, stats, marks, tuning }: Moment): void {
    const { planted } = stats.quirks;
    if (!planted) return;
    const share = (plantedRate(world.player, stats.quirks) - 1) / (planted.rate - 1);
    if (share <= 0) return;
    const { edge, floor } = this.looks(tuning);
    // It closes in as it settles, so that you see how long is left.
    const radius = 46 + 26 * (1 - share);
    marks.onFloor(x, y, radius, floor, share);
    const ring = ringOf(edge, share >= 1 ? 6 : 2.5, radius);
    for (let k = 0; k < 4; k++) {
      marks.floorArc(x, y, (k + 0.5) * (Math.PI / 2), 0.45, radius, ring, 0.3 + 0.7 * share);
    }
  }

  /** Two lines of light on the floor behind a mech that skates on. */
  private skate(x: number, y: number, { world, marks, tuning, dt }: Moment): void {
    const { dash } = world.player;
    const { trail } = this;
    const last = trail.at(-1);
    if (dash.skating) {
      if (!last || Math.hypot(last.x - x, last.y - y) >= TRAIL_GAP) trail.push({ x, y });
      if (trail.length > TRAIL) trail.shift();
    } else if (dt > 0 && last) trail.shift();
    if (trail.length === 0) return;
    const { floor, slab, light } = this.looks(tuning);
    for (let k = 0; k < trail.length; k++) {
      const share = (k + 1) / trail.length;
      const from = trail[k];
      const to = trail[k + 1] ?? (dash.skating ? { x, y } : from);
      const [dx, dy] = [to.x - from.x, to.y - from.y];
      const length = Math.hypot(dx, dy);
      if (length < 0.5) continue;
      const [sideX, sideY] = [(-dy / length) * 11, (dx / length) * 11];
      for (const side of [-1, 1]) {
        // A little past both ends, so that the pieces run together.
        const [ox, oy] = [sideX * side - dx * 0.1, sideY * side - dy * 0.1];
        marks.floorLine(from.x, from.y, ox, oy, ox + dx * 1.2, oy + dy * 1.2, 7, slab, share);
      }
    }
    if (!dash.skating) return;
    marks.onFloor(x, y, 26, floor, 0.9);
    marks.light(x, y, 70, light, 1);
  }

  /** The bow of a dash that strikes, and the line of one that cuts, which stays a moment. */
  private ram(x: number, y: number, { world, stats, marks, tuning, alpha, dt }: Moment): void {
    const { ram } = stats.dash;
    const { dash } = world.player;
    const { edge, flame, slab } = this.looks(tuning);
    if (ram && dash.age !== null && dashShare(dash, stats.dash) > 0) {
      const angle = Math.atan2(dash.dirY, dash.dirX);
      const reach = ram.breaks ? 34 : 30;
      const ring = ringOf(edge, ram.breaks ? 11 : 4, reach);
      marks.arc(x, y, angle, ram.breaks ? 1.05 : 0.8, reach, ring, 1);
      if (ram.breaks) marks.arc(x, y, angle, 1.05, reach + 8, flame, 0.55);
      const length = dashStepDistance(dash, stats.dash) * (dash.age + alpha);
      this.cut = ram.breaks ? null : { x, y, angle: angle + Math.PI, length, age: 0 };
    }
    const { cut } = this;
    if (!cut) return;
    const left = 1 - cut.age / LINGER;
    if (left <= 0) {
      this.cut = null;
      return;
    }
    marks.band(cut.x, cut.y, cut.angle, cut.length, 6 * left, slab, left);
    marks.band(cut.x, cut.y, cut.angle, cut.length, 26 * left, flame, 0.5 * left);
    cut.age += dt;
  }

  /** What a dash sprang off, as an arc thrown out from it the way you go now. */
  private kick({ world, marks, tuning, dt }: Moment): void {
    const { dash, x, y } = world.player;
    if (this.sprung !== null && dash.sprung > this.sprung) {
      this.kicks.push({ x, y, angle: Math.atan2(dash.dirY, dash.dirX), age: 0 });
    }
    this.sprung = dash.sprung;
    const { edge, floor } = this.looks(tuning);
    for (let i = this.kicks.length - 1; i >= 0; i--) {
      const { x: fromX, y: fromY, angle, age } = this.kicks[i];
      const share = age / LINGER;
      if (share >= 1) {
        this.kicks.splice(i, 1);
        continue;
      }
      marks.onFloor(fromX, fromY, 44, floor, 1 - share);
      for (const late of [0, 0.3]) {
        const reach = 14 + 50 * Math.max(0, share - late);
        marks.arc(fromX, fromY, angle, 0.9, reach, ringOf(edge, 6, reach), 1 - share);
      }
      this.kicks[i].age += dt;
    }
  }

  /** Clouds of smoke, drifting in place, with the edge of what they hide. */
  private smoke({ world, marks, tuning, space, time }: Moment): void {
    const { edge, haze } = this.looks(tuning);
    const fade = Math.max(1, stepsIn(tuning.gear.fireFadeMs));
    world.smoke.forEach(({ x, y, radius, age, steps }, n) => {
      const strength = Math.min(1, (age + 1) / 8, (steps - age) / fade);
      if (strength <= 0) return;
      marks.onPlane(x, y, radius, ringOf(edge, 2, radius), strength * 0.6);
      for (let k = 0; k < PUFFS; k++) {
        // Spread evenly over the cloud, each wandering a little at its own pace.
        const turn = k * 2.4 + time * 0.2 + n;
        const reach = radius * 0.72 * Math.sqrt((k + 0.5) / PUFFS) + 4 * Math.sin(time + k * 1.7);
        const height = space.plane + 8 * Math.sin(time * 1.1 + k);
        place(at, space, x + Math.cos(turn) * reach, y + Math.sin(turn) * reach, height);
        marks.inAir(at, radius * (0.5 + 0.08 * Math.sin(k * 3.1)), haze, strength * 0.45);
      }
    });
  }

  /**
   * Where a jump comes down: a ring that closes on the spot as the mech falls
   * to it. With it goes a mark of what the mech is over now, and the fire under it.
   */
  private jump(overX: number, overY: number, moment: Moment): void {
    const leap = leapOf(moment);
    if (!leap) return;
    const { marks, tuning, space } = moment;
    const { edge, floor, flame } = this.looks(tuning);
    marks.onFloor(overX, overY, 14, ringOf(edge, 6, 14), 0.8);
    place(at, space, overX, overY, leap.height);
    marks.inAir(at, 9, flame, 0.7);
    const { x, y } = leap.to;
    marks.onFloor(x, y, 24, floor, 0.8);
    marks.onFloor(x, y, 24, ringOf(edge, 3, 24), 1);
    const wide = 24 + 44 * (1 - leap.done);
    marks.onFloor(x, y, wide, ringOf(edge, 2, wide), 0.8);
  }
}
