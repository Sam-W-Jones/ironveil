import { Vector3 } from 'three';
import { isDown, pipsLeft } from '../sim/armour';
import { atLimit, snapShare, stillAir } from '../sim/heatQuirks';
import { stepsIn } from '../sim/time';
import { frameLooks } from './frameLooks';
import { LegMarks } from './legMarks';
import { ringOf } from './looks';
import { UP } from './mechShow';
import type { Moment } from './moment';
import { place } from './space';

const at = new Vector3();

/** How far out the marks round the mech are, clear of an aegis and of each other. */
const COUNT_RADIUS = 38;
const LIMIT_RADIUS = 33;
const SNAP_RADIUS = 36;
/** The most bullets that are given a mark of their own in one frame. */
const MOST_MARKED = 200;

/** A spray thrown from the mech a moment ago. */
interface Plume {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  age: number;
}

/**
 * What the core shows of its upgrade (Phase 12), and the ring of any blow: how
 * hard your shots hit now, the heat at its limit or thrown off, the volleys a
 * core owes, the air held still, plates, and what is being counted toward
 * something. The legs' are in legMarks.ts.
 */
export class FrameMarks {
  private readonly looks = frameLooks();
  private readonly legs = new LegMarks();
  private readonly plumes: Plume[] = [];
  /** How many sprays there had been when it last drew, or null before it has. */
  private sprays: number | null = null;

  draw(moment: Moment): void {
    this.rings(moment);
    this.plume(moment);
    if (!isDown(moment.world.player.armour)) {
      const { player } = moment.world;
      const x = player.prevX + (player.x - player.prevX) * moment.alpha;
      const y = player.prevY + (player.y - player.prevY) * moment.alpha;
      this.heat(x, y, moment);
      this.air(x, y, moment);
      this.counts(x, y, moment);
    }
    this.plates(moment);
    this.legs.draw(moment);
  }

  /** A ring spreads from each blow, as it does from a dash that lands, and a streak comes from whatever gave it to you. */
  private rings({ world, marks, tuning, alpha }: Moment): void {
    const { edge, light, slab } = this.looks(tuning);
    const lasts = Math.max(1, stepsIn(tuning.gear.landMs));
    for (const { x, y, radius, from, age } of world.blasts) {
      const share = Math.min(1, (age + alpha) / lasts);
      const reach = Math.max(4, radius * (1 - (1 - share) ** 3));
      marks.onPlane(x, y, reach, ringOf(edge, 2 + 7 * (1 - share), reach), 1 - share);
      marks.light(x, y, radius * 1.3, light, 1 - share);
      if (!from) continue;
      // Its far end leaves what fell and runs in to you.
      const far = Math.hypot(from.x - x, from.y - y) * (1 - share);
      const way = Math.atan2(from.y - y, from.x - x);
      marks.band(x, y, way, far, 5 * (1 - share), slab, 1 - share * 0.6);
    }
  }

  /** The heat a core throws off in a dash: a fan of it behind you, under the shots. */
  private plume({ world, stats, marks, tuning, dt }: Moment): void {
    const { player, tally } = world;
    const { dashSpray } = stats.quirks;
    if (this.sprays !== null && tally.sprays > this.sprays && dashSpray) {
      const { dirX, dirY } = player.dash;
      const { prevX: x, prevY: y } = player;
      this.plumes.push({ x, y, angle: Math.atan2(-dirY, -dirX), age: 0 });
    }
    this.sprays = tally.sprays;
    const { flame } = this.looks(tuning);
    const lasts = Math.max(1, tuning.gear.landMs) / 1000;
    for (let i = this.plumes.length - 1; i >= 0; i--) {
      const { x, y, angle, age } = this.plumes[i];
      const share = age / lasts;
      if (share >= 1) {
        this.plumes.splice(i, 1);
        continue;
      }
      const reach = tuning.gear.plumeReach * (1 - (1 - share) ** 2);
      marks.arc(x, y, angle, 0.7, Math.max(6, reach), flame, 0.8 * (1 - share));
      this.plumes[i].age += dt;
    }
  }

  /** What the heat does for you now. */
  private heat(x: number, y: number, moment: Moment): void {
    const { world, stats, marks, tuning, space, time, alpha } = moment;
    const { player } = world;
    const { quirks } = stats;
    const { edge, floor, tongue } = this.looks(tuning);
    const { heat } = player.weapon;
    if (quirks.heatDamage !== undefined) {
      const share = Math.min(1, heat.value / stats.heat.capacity);
      marks.onFloor(x, y, 20 + 26 * share, floor, share);
      this.harder(share, moment);
    }
    if (quirks.redline !== undefined && atLimit(heat, stats.heat)) {
      // It blows off as it runs: broken arcs that shake, and heat out of both shoulders.
      const shake = 0.7 + 0.3 * Math.sin(time * 43);
      marks.onFloor(x, y, 44, floor, shake);
      const ring = ringOf(edge, 4, LIMIT_RADIUS);
      for (let k = 0; k < 3; k++) {
        const turn = player.aim + (k * 2 * Math.PI) / 3 + time * 2.5;
        marks.arc(x, y, turn, 0.62, LIMIT_RADIUS, ring, shake);
      }
      for (const side of [-1, 1]) {
        const tall = tuning.gear.limitFlame * (0.75 + 0.25 * Math.sin(time * 31 + side * 2));
        place(at, space, x + side * 9, y, space.plane + 6);
        marks.jet(at, UP, tall, 13, tongue, 0.9);
      }
    }
    const share = snapShare(world, stats);
    if (share === null) return;
    // Three bars before the guns fill as it cools, and stay lit until the volleys are fired.
    const owed = share >= 1;
    const beat = owed ? 0.85 + 0.15 * Math.sin((world.tick + alpha) * 0.5) : 0.8;
    for (let k = 0; k < 3; k++) {
      const radius = SNAP_RADIUS + 8 * k;
      const lit = share * 3 >= k + 1;
      const ring = ringOf(edge, lit ? 4 : 1.5, radius);
      marks.arc(x, y, player.aim, 0.42, radius, ring, lit ? beat : 0.3);
    }
  }

  /** A halo on each of your bullets, wider the harder they hit now. */
  private harder(share: number, { world, marks, tuning, alpha }: Moment): void {
    if (share < 0.05) return;
    const { count, x, y, prevX, prevY, radius } = world.playerBullets;
    const { flame } = this.looks(tuning);
    const wide = 1.5 + tuning.gear.hardHalo * share;
    for (let i = 0; i < Math.min(count, MOST_MARKED); i++) {
      const atX = prevX[i] + (x[i] - prevX[i]) * alpha;
      const atY = prevY[i] + (y[i] - prevY[i]) * alpha;
      marks.onPlane(atX, atY, radius[i] * wide, flame, 0.3 + 0.7 * share);
    }
  }

  /** The air a cool core holds still, and an arc before each bullet it is holding. */
  private air(x: number, y: number, { world, stats, marks, tuning, alpha }: Moment): void {
    const field = stillAir(world, stats);
    if (!field) return;
    const { edge, sheet } = this.looks(tuning);
    marks.onPlane(x, y, field.radius, sheet, 0.13);
    marks.onPlane(x, y, field.radius, ringOf(edge, 2, field.radius), 0.55);
    const { enemyBullets: bullets } = world;
    let marked = 0;
    for (let i = 0; i < bullets.count && marked < MOST_MARKED; i++) {
      const dx = bullets.x[i] - bullets.prevX[i];
      const dy = bullets.y[i] - bullets.prevY[i];
      const atX = bullets.prevX[i] + dx * alpha;
      const atY = bullets.prevY[i] + dy * alpha;
      if ((dx === 0 && dy === 0) || Math.hypot(atX - x, atY - y) >= field.radius) continue;
      marked += 1;
      // Clear of the bullet's own glow, which is drawn over all of this.
      const radius = bullets.radius[i] * 2 + 4;
      marks.arc(atX, atY, Math.atan2(dy, dx), 0.8, radius, ringOf(edge, 2.5, radius), 0.9);
    }
  }

  /** What is being counted toward something, as a ring of so many parts that light one by one. */
  private counts(x: number, y: number, moment: Moment): void {
    const { world, stats } = moment;
    const { armour, frame } = world.player;
    const { rebuild, wager } = stats.quirks;
    // With no pip missing there is nothing to count toward.
    if (rebuild && pipsLeft(armour, stats.armour) < stats.armour.pips) {
      this.count(x, y, frame.clean, rebuild.kills, moment);
    }
    if (wager && frame.misses > 0) {
      this.count(x, y, frame.misses, wager.most, moment);
      this.harder(frame.misses / wager.most, moment);
    }
  }

  private count(x: number, y: number, n: number, of: number, { marks, tuning }: Moment): void {
    const { edge } = this.looks(tuning);
    const each = (2 * Math.PI) / of;
    for (let k = 0; k < of; k++) {
      const lit = k < n;
      const ring = ringOf(edge, lit ? 4.5 : 1.5, COUNT_RADIUS);
      const turn = -Math.PI / 2 + (k + 0.5) * each;
      marks.arc(x, y, turn, each / 2 - 0.09, COUNT_RADIUS, ring, lit ? 0.95 : 0.35);
    }
  }

  /** The plates a pip throws as it goes: each a slab that rocks as it flies. */
  private plates({ world, stats, marks, tuning, alpha, time }: Moment): void {
    const { shedPlate } = stats.quirks;
    if (!shedPlate) return;
    const own = world.content.patterns.get(shedPlate.patternId)?.bulletRadius;
    const { count, x, y, prevX, prevY, radius, eats } = world.playerBullets;
    const { slab } = this.looks(tuning);
    for (let i = 0; i < count; i++) {
      if (eats[i] <= 0 || radius[i] !== own) continue;
      const dx = x[i] - prevX[i];
      const dy = y[i] - prevY[i];
      const across = Math.atan2(dy, dx) + Math.PI / 2 + 0.4 * Math.sin(time * 14 + i);
      const long = radius[i] * 4;
      const atX = prevX[i] + dx * alpha - (Math.cos(across) * long) / 2;
      const atY = prevY[i] + dy * alpha - (Math.sin(across) * long) / 2;
      marks.band(atX, atY, across, long, radius[i], slab, 1);
    }
  }
}
