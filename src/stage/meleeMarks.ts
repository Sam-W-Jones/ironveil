import { Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import { isDown } from '../sim/armour';
import type { Blow } from '../sim/blows';
import { ballShare } from '../sim/ballWeights';
import { enemyBy, isHauled } from '../sim/haul';
import { maulShare } from '../sim/maul';
import { armMount } from '../sim/mounts';
import { sawShare } from '../sim/saw';
import { GEAR_SLOTS, type GearSlot } from '../sim/slots';
import { isStaggered } from '../sim/stagger';
import { stepsIn } from '../sim/time';
import { lookMaker, ringOf } from './looks';
import { markColour, type MarkLook } from './marks';
import { UP } from './mechShow';
import { scarBlow } from './scarWatch';
import type { Moment } from './moment';
import { depthOf, place } from './space';
import type { SparkBurst } from './sparks';

const RADIANS = Math.PI / 180;
/** The streaks behind a rush: how far to the side of the mech, how high and how long, in pixels. */
const STREAKS = [
  { side: 0, height: 44, long: 130 },
  { side: -13, height: 52, long: 90 },
  { side: 13, height: 52, long: 90 },
  { side: -9, height: 22, long: 70 },
  { side: 9, height: 22, long: 70 },
] as const;
/** How high over its place a maul's light begins to fall, in pixels. */
const FALL = 130;
const at = new Vector3();
const way = new Vector3();

/**
 * The light of the melee arms: the reach and trail of a weight, where a maul
 * will land, a saw's teeth at work, and the blows themselves. All of it is in
 * your bullets' colour, so that none of it looks like a warning.
 */
export class MeleeMarks {
  private readonly looks = meleeLooks();
  /** The step up to which blows have been seen, so that each throws its sparks once. One is a step old by the time it is drawn at all. */
  private seen = 0;
  /** Sparks a saw still owes, less than one. */
  private readonly owed: Partial<Record<GearSlot, number>> = {};

  /** Draws it all, with the mech shown at (x, y). */
  draw(x: number, y: number, moment: Moment): void {
    const { world } = moment;
    for (const blow of world.blows) this.blow(blow, world.tick - blow.age >= this.seen, moment);
    this.seen = world.tick;
    this.staggers(moment);
    if (isDown(world.player.armour)) return;
    for (const slot of GEAR_SLOTS) this.arm(slot, x, y, moment);
    this.rush(x, y, moment);
  }

  private arm(slot: GearSlot, x: number, y: number, moment: Moment): void {
    const { world, stats, marks, tuning, alpha, space } = moment;
    const arm = stats.guns[slot];
    if (!arm?.guards) return;
    const gun = world.player.weapon.guns[slot];
    const { edge, light, glow, flame } = this.looks(tuning);
    if (arm.ball && !gun.ball.thrown) {
      // The more of your own speed is in it, the longer and brighter.
      const share = ballShare(gun.ball, arm.ball) * (1 + 0.9 * gun.ball.carried);
      const trail = tuning.meleeLook.trailDeg * RADIANS * share;
      const back = slot === 'leftArm' ? 1 : -1;
      for (const weight of gun.ball.weights) {
        const atX = weight.prevX + (weight.x - weight.prevX) * alpha - x;
        const atY = weight.prevY + (weight.y - weight.prevY) * alpha - y;
        const reach = Math.hypot(atX, atY);
        if (reach < 1 || trail <= 0) continue;
        const angle = Math.atan2(atY, atX);
        const ring = ringOf(edge, arm.ball.radius * 1.7, reach + arm.ball.radius);
        // Two lengths of it, so that it is brightest at the weight.
        for (const long of [1, 0.45]) {
          const half = (trail * long) / 2;
          marks.arc(x, y, angle + back * half, half, reach + arm.ball.radius, ring, 0.2 * share);
        }
      }
    }
    if (arm.maul) {
      const share = maulShare(gun.maul, arm.maul);
      if (share !== null) {
        const { x: toX, y: toY } = gun.maul;
        const { radius } = arm.maul;
        marks.onPlane(toX, toY, radius, ringOf(edge, 1.5, radius), 0.35 + 0.35 * share);
        marks.onPlane(toX, toY, radius * share, light, 0.07 * share);
        marks.light(toX, toY, radius * (0.4 + 0.6 * share), light, 0.7 * share);
        // It comes down out of the air on that place, over its last third.
        const fall = Math.max(0, share * 3 - 2);
        if (fall > 0) {
          place(at, space, toX, toY, 14 + FALL * (1 - fall));
          marks.jet(at, UP, FALL * 0.9, 30, flame, 0.8 * fall);
          marks.inAir(at, 16, glow, fall);
        }
      }
    }
    if (arm.ball && gun.ball.thrown) this.flight(slot, moment);
    if (arm.pile) this.punch(slot, x, y, moment);
    if (arm.pile && gun.pile.extra > 0) this.weighed(slot, x, y, moment);
    if (arm.saw && gun.saw.on !== null) this.saw(slot, x, y, moment);
  }

  /** What a pile driver's blow goes through: a lance of light as far as it reaches, for a moment. One that meets nothing is only a thin streak, or you could not tell. */
  private punch(slot: GearSlot, x: number, y: number, moment: Moment): void {
    const { world, stats, marks, tuning, alpha, space } = moment;
    const arm = stats.guns[slot];
    const { age, angle } = world.player.weapon.guns[slot].pile;
    const share = ((age ?? Infinity) - 1 + alpha) / Math.max(1, stepsIn(tuning.meleeLook.punchMs));
    if (!arm?.pile || share >= 1) return;
    const { flame, glow, streak } = this.looks(tuning);
    const left = 1 - Math.max(0, share);
    const from = armMount({ x, y, aim: angle }, slot, tuning.arms);
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const out = arm.barrelLength;
    const [tipX, tipY] = [from.x + cos * out, from.y + sin * out];
    const far = Math.max(0, arm.pile.reach - out);
    if (!world.blows.some((blow) => blow.kind === 'pile' && blow.age <= (age ?? 0))) {
      marks.band(tipX, tipY, angle, far * 0.7, arm.pile.width * 0.2 * left, streak, 0.45 * left);
      return;
    }
    marks.band(tipX, tipY, angle, far, arm.pile.width * 0.55 * left, streak, 0.7 * left);
    place(at, space, tipX, tipY, space.plane);
    way.set(cos, 0, depthOf(space, sin)).normalize();
    marks.jet(at, way, far * 1.25, arm.pile.width * (0.6 + 0.6 * left), flame, left);
    marks.inAir(at, 13 * left, glow, left);
  }

  /** The streak of a weight on its way out, and a thinner one as it is hauled back, both along its chain. */
  private flight(slot: GearSlot, { world, marks, tuning, alpha }: Moment): void {
    const { streak, light } = this.looks(tuning);
    const { player } = world;
    for (const { x, y, prevX, prevY, back } of player.weapon.guns[slot].ball.weights) {
      const [dx, dy] = [x - prevX, y - prevY];
      const speed = Math.hypot(dx, dy);
      if (speed < 1) continue;
      const [atX, atY] = [prevX + dx * alpha, prevY + dy * alpha];
      const [homeX, homeY] = [player.x - atX, player.y - atY];
      const angle = Math.atan2(homeY, homeX) + (back ? Math.PI : 0);
      const long = Math.min(back ? Infinity : Math.hypot(homeX, homeY), speed * (back ? 3 : 6));
      const wide = tuning.meleeLook.flightWidth * (back ? 0.5 : 1);
      marks.band(atX, atY, angle, long, wide, streak, back ? 0.35 : 0.8);
      marks.light(atX, atY, wide * 3, light, back ? 0.3 : 0.7);
    }
  }

  /** What hits on you have added to the next blow: a hoop of light on the arm for each, and a glow that grows with them. */
  private weighed(slot: GearSlot, x: number, y: number, moment: Moment): void {
    const { world, stats, marks, tuning, space, time } = moment;
    const arm = stats.guns[slot];
    const { extra } = world.player.weapon.guns[slot].pile;
    const { perHit = 1, mostExtra } = arm?.pile ?? { mostExtra: 1 };
    const { edge, glow } = this.looks(tuning);
    const { aim } = world.player;
    const from = armMount({ x, y, aim }, slot, tuning.arms);
    const [cos, sin] = [Math.cos(aim), Math.sin(aim)];
    const beat = 0.85 + 0.15 * Math.sin(time * 12);
    for (let k = 0; k < Math.ceil(extra / perHit); k++) {
      const far = (arm?.barrelLength ?? 0) + 2 + 9 * k;
      const reach = 11 - 1.5 * k;
      marks.onPlane(from.x + cos * far, from.y + sin * far, reach, ringOf(edge, 3, reach), beat);
    }
    const tip = (arm?.barrelLength ?? 0) + 4;
    place(at, space, from.x + cos * tip, from.y + sin * tip, space.plane);
    // A hot tip, and a light round it faint enough to see the arm through.
    marks.inAir(at, 3 + (3 * extra) / mostExtra, glow, beat);
    marks.inAir(at, 10 + (10 * extra) / mostExtra, glow, 0.16 * beat);
  }

  /** Sparks off what a saw is in, more the deeper it bites, and the arc it turns bullets in. */
  private saw(slot: GearSlot, x: number, y: number, moment: Moment): void {
    const { world, stats, marks, tuning, dt, space } = moment;
    const def = stats.guns[slot]?.saw;
    const { saw } = world.player.weapon.guns[slot];
    const enemy = enemyBy(world, saw.on);
    if (!def || !enemy) return;
    const share = sawShare(saw, def);
    const angle = Math.atan2(enemy.y - y, enemy.x - x);
    const far = Math.max(0, Math.hypot(enemy.x - x, enemy.y - y) - enemy.def.radius * 0.8);
    const [toX, toY] = [x + Math.cos(angle) * far, y + Math.sin(angle) * far];
    const { edge, light, glow } = this.looks(tuning);
    marks.light(toX, toY, 40 + 30 * share, light, 0.4 + 0.5 * share);
    place(at, space, toX, toY, space.plane);
    marks.inAir(at, 5 + 6 * share, glow, 0.55 + 0.35 * share);
    if (def.wards) {
      const { radius, arcDeg } = def.wards;
      const half = (arcDeg / 2) * RADIANS;
      const { aim } = world.player;
      marks.arc(x, y, aim, half, radius, ringOf(edge, 3, radius), 0.85);
      marks.arc(x, y, aim, half, radius, light, 0.16);
    }
    if (dt <= 0) return;
    const due = (this.owed[slot] ?? 0) + dt * tuning.meleeLook.sawSparks * (0.35 + 0.65 * share);
    const count = Math.floor(due);
    this.owed[slot] = due - count;
    // Off to the side the teeth run to.
    const side = angle + (slot === 'leftArm' ? 1 : -1) * 1.9;
    way.set(Math.cos(side), 0.5, depthOf(space, Math.sin(side))).normalize();
    if (count > 0) marks.throw(at, { ...sparksOf(tuning, count, way), spread: 0.35 });
  }

  /** A streak behind a mech that rushes, and a mark on what it would go for. */
  private rush(x: number, y: number, moment: Moment): void {
    const { world, marks, tuning, space, time, stats } = moment;
    const { player } = world;
    const { edge, flame, light } = this.looks(tuning);
    if (player.haul?.by === 'rush' && isHauled(player.haul)) {
      const { angle } = player.haul;
      way.set(-Math.cos(angle), 0, -depthOf(space, Math.sin(angle))).normalize();
      for (const { side, height, long } of STREAKS) {
        const [atX, atY] = [x - Math.sin(angle) * side, y + Math.cos(angle) * side];
        marks.jet(place(at, space, atX, atY, height), way, long, 7, flame, 0.9);
      }
      marks.light(x, y, 80, light, 0.8);
    }
    for (const slot of GEAR_SLOTS) {
      if (!stats.backs[slot].rush) continue;
      const enemy = enemyBy(world, player.backs[slot].rush.ready);
      if (!enemy) continue;
      // Four short arcs that close on it, as sights do.
      const radius = enemy.def.radius * 1.5 + 4 + 2 * Math.sin(time * 5);
      for (let k = 0; k < 4; k++) {
        const angle = (k + 0.5) * (Math.PI / 2);
        marks.arc(enemy.x, enemy.y, angle, 0.32, radius, ringOf(edge, 2.5, radius), 0.75);
      }
    }
  }

  /** Two arcs that turn about each enemy a blow has staggered. */
  private staggers({ world, marks, tuning, time }: Moment): void {
    const { edge } = this.looks(tuning);
    const { staggerReach, staggerDeg } = tuning.meleeLook;
    for (const enemy of world.enemies) {
      if (!isStaggered(enemy)) continue;
      const strength = Math.min(1, enemy.stagger / 8);
      // One that anything now hurts more wears a heavier sign.
      const heavy = enemy.frail > 1 ? 2 : 1;
      const radius = enemy.def.radius * staggerReach + 3;
      const turn = time * staggerDeg * RADIANS + enemy.id;
      for (const half of [0, Math.PI]) {
        const ring = ringOf(edge, 2.2 * heavy, radius);
        marks.arc(enemy.x, enemy.y, turn + half, 0.62, radius, ring, 0.9 * strength);
      }
    }
  }

  private blow(blow: Blow, fresh: boolean, moment: Moment): void {
    const { marks, tuning, alpha, space, dt } = moment;
    const { x, y, kind, angle } = blow;
    const { edge, light, glow, flame } = this.looks(tuning);
    const quick = kind === 'ring' || kind === 'burst' ? 1 : 0.6;
    const share = (blow.age + alpha) / Math.max(1, stepsIn(tuning.meleeLook.ringMs) * quick);
    if (share >= 1) return;
    const left = 1 - share;
    place(at, space, x, y, space.plane);
    const wide = kind === 'slam' || kind === 'pile' ? blow.radius * 2 : blow.radius;
    const reach = wide * (0.35 + 0.65 * (1 - left ** 3));
    marks.onPlane(x, y, reach, ringOf(edge, 2 + 6 * left, reach), left);
    marks.light(x, y, wide * 1.3, light, left);
    if (kind === 'ring' || kind === 'burst') marks.onPlane(x, y, reach, light, 0.12 * left);
    if (kind !== 'arrive') marks.inAir(at, 14 * left, glow, left);
    if (kind === 'pile') {
      // The way the ram went through, out of the far side.
      way.set(Math.cos(angle), 0, depthOf(space, Math.sin(angle))).normalize();
      marks.jet(at, way, 70 + 40 * share, 26 * left, flame, left);
    }
    if (!fresh || dt <= 0 || kind === 'arrive') return;
    scarBlow(moment, blow);
    const burst = sparksOf(tuning, tuning.meleeLook.sparks, kind === 'pile' ? way : UP);
    marks.throw(at, kind === 'pile' ? { ...burst, spread: 0.3, speed: burst.speed * 1.6 } : burst);
  }
}

const sparksOf = ({ sparks, bullets }: Tuning, count: number, along: Vector3): SparkBurst => ({
  ...{ count, along, spread: 0.9, speed: sparks.speed, life: (sparks.lifeMs / 1000) * 0.7 },
  ...{ width: sparks.size, colour: bullets.playerColor, strength: 2.2 },
});

interface MeleeLooks {
  readonly edge: MarkLook;
  /** A soft fill, and light thrown on the floor. */
  readonly light: MarkLook;
  readonly glow: MarkLook;
  readonly flame: MarkLook;
  readonly streak: MarkLook;
}

const meleeLooks = (): ((tuning: Tuning) => MeleeLooks) =>
  lookMaker(
    ({ bullets }) => bullets.playerColor,
    ({ bullets: { playerColor: colour } }) => ({
      edge: { colour: markColour(colour, 1.6), alpha: 0.9, light: 0.6 },
      light: { colour: markColour(colour, 0.9), alpha: 1, soft: 0.6, light: 0.9 },
      glow: { colour: markColour(colour, 2.4), alpha: 1, soft: 1, light: 1 },
      flame: { colour: markColour(colour, 1.3), alpha: 1, soft: 1, light: 1 },
      streak: { colour: markColour(colour, 1.3), alpha: 1, soft: 1, light: 1, band: true },
    }),
  );
