import { Vector3 } from 'three';
import type { Mech } from '../models/mech';
import { placeOutlet } from '../models/part';
import { reachOf } from '../sim/armed';
import { aimTargets, droneOf, markFor, type Aimed } from '../sim/aiming';
import { armMount } from '../sim/mounts';
import { isDown } from '../sim/armour';
import { fillOf } from '../sim/bank';
import { isTarget, type Enemy } from '../sim/enemy';
import { nearestTo } from '../sim/gear';
import { isLifted } from '../sim/lift';
import { roundsIn } from '../sim/rack';
import { clearRun } from '../sim/sight';
import { GEAR_SLOTS, type GearSlot } from '../sim/slots';
import { backAs, headAs, servedBy } from '../sim/worn';
import { ringOf } from './looks';
import type { Moment } from './moment';
import { place } from './space';
import { hotLooks } from './tone';
import { MODEL_SLOT } from './wear';
import { yourLooks } from './yourLooks';

const at = new Vector3();
const way = new Vector3();

/** How long the lines of a laser sight are with nothing to stop them. */
const LINE = 900;

/**
 * What the heads and back parts of Phase 12 show for as long as they are at
 * work: a laser sight's lines, what a fire director has marked, the cells of a
 * rack that are full, a bank as it fills. gearFlares.ts draws their moments.
 */
export class FamilyMarks {
  private readonly looks = yourLooks();
  private readonly hot = hotLooks();

  /** Draws it all round a mech shown at (x, y). */
  draw(mech: Mech | null, x: number, y: number, moment: Moment): void {
    const { world, stats } = moment;
    this.enemies(moment);
    if (!mech || isDown(world.player.armour)) return;
    if (headAs(stats, 'laser') && !isLifted(world.player)) this.lines(x, y, moment);
    if (headAs(stats, 'near')) this.reach(x, y, moment);
    this.called(x, y, moment);
    for (const slot of GEAR_SLOTS) {
      this.rack(slot, mech, moment);
      this.bank(slot, x, y, moment);
    }
    if (world.player.gear.cold > 0) this.cold(x, y, moment);
  }

  /** A line from each beam arm to what it has found, or from every arm to where it points. */
  private lines(x: number, y: number, moment: Moment): void {
    const { world, stats, marks, tuning, time } = moment;
    const { player, arena } = world;
    const { line, core } = this.looks(tuning);
    const laser = headAs(stats, 'laser')!;
    const beams = servedBy(laser, stats);
    const targets = aimTargets(world, stats);
    const seen = new Set<Aimed>();
    for (const slot of GEAR_SLOTS) {
      const gun = stats.guns[slot];
      if (gun?.patternId === undefined || (beams.length > 0 && !beams.includes(slot))) continue;
      const mount = armMount(player, slot, tuning.arms);
      const [fromX, fromY] = [mount.x - player.x + x, mount.y - player.y + y];
      const target = targets[slot];
      const { aimAt } = player.gear;
      const to = target ?? aimAt;
      const angle = to ? Math.atan2(to.y - fromY, to.x - fromX) : player.aim;
      const reach = Math.min(LINE, reachOf(gun, world.content));
      const run = clearRun(mount, angle, 1, reach, arena);
      // A target with no id is a mere way to point: cover stops the line on that as on any other.
      const found = target?.id !== undefined;
      const length = found ? Math.hypot(target.x - fromX, target.y - fromY) : run;
      marks.band(fromX, fromY, angle, length, found ? 2.6 : 1.8, line, found ? 0.95 : 0.5);
      const [endX, endY] = [fromX + Math.cos(angle) * length, fromY + Math.sin(angle) * length];
      place(at, moment.space, endX, endY, moment.space.plane);
      marks.inAir(at, found ? 4 : 2.6, core, 0.9);
      if (found) seen.add(target);
    }
    // Four corners that close on what it has picked.
    for (const target of seen) this.corners(target, 24, 0.95, time * 0.6, moment);
  }

  /** What a drone calls the shells down on: its corners, and a broken line from the drone that runs to it. */
  private called(x: number, y: number, moment: Moment): void {
    const { world, stats, marks, tuning, time } = moment;
    const drone = droneOf(stats);
    if (drone === undefined || !GEAR_SLOTS.some((slot) => stats.guns[slot]?.calledIn)) return;
    const target = aimTargets(world, stats)[drone];
    if (!target) return;
    const { player } = world;
    const mount = armMount(player, drone, tuning.arms);
    const [fromX, fromY] = [mount.x - player.x + x, mount.y - player.y + y];
    const [dx, dy] = [target.x - fromX, target.y - fromY];
    const [angle, length] = [Math.atan2(dy, dx), Math.hypot(dx, dy)];
    for (let far = (time * 90) % 22; far < length - 10; far += 22) {
      const [cos, sin] = [Math.cos(angle) * far, Math.sin(angle) * far];
      marks.band(fromX + cos, fromY + sin, angle, 10, 2.4, this.looks(tuning).line, 0.8);
    }
    this.corners(target, 26, 0.95, 0, moment);
  }

  /** With a near sight, the edge of where an arm will strike by itself, on the side something is coming from. */
  private reach(x: number, y: number, { world, stats, marks, tuning }: Moment): void {
    const { edge, fill } = this.looks(tuning);
    const near = headAs(stats, 'near')!;
    const foes = world.enemies.filter((enemy) => isTarget(enemy, tuning.enemies));
    const one = nearestTo(foes, world.player);
    if (!one) return;
    const gap = Math.hypot(one.x - x, one.y - y) - one.def.radius;
    const angle = Math.atan2(one.y - y, one.x - x);
    for (const slot of servedBy(near, stats)) {
      const radius = stats.guns[slot]!.auto?.range;
      if (radius === undefined) continue;
      // It comes up as they come near, and fills once they are inside.
      const share = 1 - (gap - radius) / (radius * 1.6);
      if (share <= 0) continue;
      const strength = Math.min(1, share);
      marks.arc(x, y, angle, 0.75, radius, ringOf(edge, 3, radius), 0.95 * strength);
      // Fainter the more floor it covers, so that a long arm does not paint over half the fight.
      if (gap < radius) marks.arc(x, y, angle, 0.75, radius, fill, 0.3 * Math.min(1, 80 / radius));
    }
  }

  /** Four short arcs round a place: the sign that an arm of yours has it. */
  private corners(
    place_: { readonly x: number; readonly y: number },
    radius: number,
    strength: number,
    turn: number,
    { marks, tuning }: Moment,
  ): void {
    const { edge } = this.looks(tuning);
    for (let k = 0; k < 4; k++) {
      const angle = turn + (k * Math.PI) / 2;
      marks.arc(place_.x, place_.y, angle, 0.38, radius, ringOf(edge, 3, radius), strength);
    }
  }

  /** What your head makes of each enemy: marked, open, or the one that every bullet goes to. And frost on a frozen one. */
  private enemies(moment: Moment): void {
    const { world, stats, marks, tuning, alpha, time, space } = moment;
    const { edge, line, frost, core } = this.looks(tuning);
    const spot = (enemy: Enemy) => ({
      x: enemy.prevX + (enemy.x - enemy.prevX) * alpha,
      y: enemy.prevY + (enemy.y - enemy.prevY) * alpha,
      radius: enemy.def.radius,
    });
    for (const enemy of world.enemies) {
      const { x, y, radius } = spot(enemy);
      if (enemy.weakness > 1) {
        const beat = 1 + 0.18 * Math.sin(time * 22);
        this.corners({ x, y }, (radius + 9) * beat, 1, Math.PI / 4, moment);
        marks.onPlane(x, y, radius * 0.8, ringOf(edge, 4, radius * 0.8), 0.9);
        place(at, space, x, y, space.plane + 14);
        marks.inAir(at, radius * 0.5 * beat, core, 0.85);
      }
      if (enemy.frozen <= 0) continue;
      const left = Math.min(1, enemy.frozen / 12);
      marks.onPlane(x, y, radius * 1.5, frost, 0.5 * left);
      marks.onPlane(x, y, radius * 1.5, ringOf(frost, 2, radius * 1.5), left);
      // Six splinters of ice.
      for (let k = 0; k < 6; k++) {
        const angle = (k * Math.PI) / 3 + enemy.id;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        marks.band(x + cos * radius, y + sin * radius, angle, radius * 0.9, 4, line, 0.8 * left);
      }
    }
    const marked = markFor(world, null, stats);
    if (marked) this.mark(spot(marked), moment);
    if (headAs(stats, 'tracker')?.fixes) {
      const foes = world.enemies.filter((enemy) => isTarget(enemy, tuning.enemies));
      const one = nearestTo(foes, world.player.gear.aimAt ?? world.player);
      if (one) this.corners(spot(one), one.def.radius + 12, 0.9, time * 1.4, moment);
    }
  }

  /** A fire director's mark: a ring that turns, and an arrow that stands over it. */
  private mark(one: { x: number; y: number; radius: number }, moment: Moment): void {
    const { marks, tuning, time, space } = moment;
    const { edge, glow, core } = this.looks(tuning);
    const radius = one.radius + 14;
    marks.onPlane(one.x, one.y, radius, ringOf(edge, 1.5, radius), 0.8);
    for (let k = 0; k < 3; k++) {
      const angle = time * 1.8 + (k * Math.PI * 2) / 3;
      marks.arc(one.x, one.y, angle, 0.34, radius + 7, ringOf(edge, 6, radius + 7), 1);
    }
    const bob = 5 * Math.sin(time * 5);
    place(at, space, one.x, one.y, space.plane + one.radius * 2 + 46 + bob);
    way.set(0, -1, 0);
    marks.jet(at, way, 26, 15, glow, 1);
    marks.inAir(at, 5, core, 1);
  }

  /** A light in every cell of a rack that has a round in it: half on each side. */
  private rack(slot: GearSlot, mech: Mech, moment: Moment): void {
    const { world, stats, marks, tuning, time } = moment;
    const settings = backAs(stats, slot, 'rack');
    const part = mech.partIn(MODEL_SLOT[slot]);
    if (!settings || !part) return;
    const { flame, core } = this.hot(tuning);
    const share = roundsIn(world, slot, settings) / settings.rounds;
    const each = part.muzzles.length / 2;
    const { held } = world.player.gear;
    const loading = !held && share < 1;
    part.muzzles.forEach((cell, i) => {
      // Both sides empty together, from the top.
      const full = (i % each) + 0.5 < share * each;
      const next = loading && Math.floor(share * each) === i % each;
      if (!full && !(next && Math.sin(time * 40) > 0)) return;
      placeOutlet(cell, at, way);
      marks.inAir(at, 2.6, flame, 0.9);
      marks.inAir(at, 1.2, core, 0.9);
    });
  }

  /** A bank as it fills: a ring that closes round you, and a glow that grows between its stacks. */
  private bank(slot: GearSlot, x: number, y: number, moment: Moment): void {
    const { world, stats, marks, tuning, time, space } = moment;
    const settings = backAs(stats, slot, 'bank');
    if (!settings || world.player.backs[slot].gear.store <= 0) return;
    const { edge, core, glow, pool } = this.looks(tuning);
    const share = fillOf(world, slot, settings);
    const full = share >= 1;
    const shiver = full ? 0.75 + 0.25 * Math.sin(time * 50) : 1;
    const radius = 34;
    marks.arc(
      x,
      y,
      world.player.aim,
      Math.PI * share,
      radius,
      ringOf(edge, full ? 5 : 3, radius),
      shiver,
    );
    marks.light(x, y, 40 + 70 * share, pool, 0.7 * share * shiver);
    place(at, space, x, y, space.plane + 26);
    marks.inAir(at, 6 + 18 * share, glow, 0.8 * share * shiver);
    marks.inAir(at, 2 + 7 * share, core, share * shiver);
    if (!full) return;
    // Past full it has nowhere to go: sparks run off it.
    for (let k = 0; k < 3; k++) {
      const angle = time * 11 + k * 2.1;
      way.set(Math.cos(angle), 0.5, Math.sin(angle)).normalize();
      marks.jet(at, way, 26 + 10 * Math.sin(time * 37 + k), 4, core, 0.8);
    }
  }

  /** The two seconds after a kill in which firing heats nothing. */
  private cold(x: number, y: number, { world, marks, tuning }: Moment): void {
    const { frost } = this.looks(tuning);
    const share = Math.min(1, world.player.gear.cold / 20);
    marks.onPlane(x, y, 26, ringOf(frost, 2.5, 26), share);
    marks.onPlane(x, y, 26, frost, 0.22 * share);
  }
}
