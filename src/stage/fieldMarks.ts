import { Vector3 } from 'three';
import { crossing } from '../sim/crossing';
import { discIn } from '../sim/discus';
import type { Beam, Ward } from '../sim/gear';
import { makerOf } from '../sim/makers';
import { stepsIn } from '../sim/time';
import { ringOf } from './looks';
import type { Moment } from './moment';
import { place } from './space';
import { hotLooks } from './tone';
import { yourLooks } from './yourLooks';

const at = new Vector3();
const UP = new Vector3(0, 1, 0);
/** The lengths a thrown shield's tail is drawn in. */
const TAIL = 7;

/**
 * What your heads and back parts have put in the room (Phase 12): rings and
 * domes that stay, wide beams, the wave off a blade, scrap on the floor, and
 * the places an echo will come from. All of it is drawn to the size the fight
 * goes by.
 */
export class FieldMarks {
  private readonly looks = yourLooks();
  private readonly hot = hotLooks();

  draw(x: number, y: number, moment: Moment): void {
    const { wards, beams } = moment.world.field;
    for (const ward of wards) this.ward(ward, moment);
    for (const beam of beams) {
      if (beam.who === 0) {
        this.beam(beam, x, y, moment);
        continue;
      }
      // It moves with the one of your mechs that let it go.
      const from = moment.world.player.strange.doubles[beam.who - 1];
      if (!from) continue;
      const fromX = from.prevX + (from.x - from.prevX) * moment.alpha;
      const fromY = from.prevY + (from.y - from.prevY) * moment.alpha;
      this.beam(beam, fromX, fromY, moment);
    }
    this.waves(moment);
    this.disc(moment);
    this.cross(moment);
    this.heaps(moment);
    this.places(moment);
  }

  private ward({ kind, x, y, radius, age, steps }: Ward, moment: Moment): void {
    const { marks, tuning, alpha, time } = moment;
    const { edge, fill, pool } = this.looks(tuning);
    const left = steps - age - alpha;
    // It flickers through its last half second, as an aegis does.
    const steady = left > 30 || Math.sin(time * 45) > 0 ? 1 : 0.35;
    const share = Math.min(1, (age + alpha) / 8) * steady;
    const width = tuning.gear.shieldWidth;
    marks.light(x, y, radius * 1.25, pool, 0.5 * share);
    marks.onPlane(x, y, radius, ringOf(edge, width, radius), 0.9 * share);
    if (kind === 'dome') {
      // Its height shows as rings that draw in as they rise.
      marks.onPlane(x, y, radius, fill, 0.3 * share);
      for (const rise of [0.36, 0.66, 0.9]) {
        const inner = radius * Math.sqrt(1 - rise * rise);
        const lifted = y - radius * rise * 0.55;
        marks.onPlane(x, lifted, inner, ringOf(edge, 1.2, inner), 0.4 * share);
      }
      return;
    }
    // A wave runs out to its edge again and again: it is still clearing.
    marks.onPlane(x, y, radius, fill, 0.14 * share);
    const run = (time * 0.9) % 1;
    for (const beat of [run, (run + 0.5) % 1]) {
      const reach = radius * beat;
      marks.onPlane(x, y, reach, ringOf(edge, 2.5 * beat, reach), 0.7 * beat * share);
    }
  }

  private beam(beam: Beam, x: number, y: number, moment: Moment): void {
    const { marks, tuning, alpha, time } = moment;
    const { line, heart, pool, core, glow } = this.looks(tuning);
    const share = (beam.age + alpha) / (beam.steps + 1);
    // At full width at once, and then it thins.
    const strength = beam.turn === 0 ? 1 - share * share : 1;
    const angle = beam.angle + beam.turn * alpha;
    const wide = beam.halfWidth * 2 * (0.35 + 0.65 * strength);
    const shiver = 1 + 0.06 * Math.sin(time * 90);
    const { length } = beam;
    marks.band(x, y, angle, length, wide * 1.7, line, 0.45 * strength);
    marks.band(x, y, angle, length, wide * shiver, line, strength);
    marks.band(x, y, angle, length, wide * 0.45, heart, strength);
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    for (let far = 40; far < length; far += 90) {
      marks.light(x + cos * far, y + sin * far, 40 + wide * 1.6, pool, 0.8 * strength);
    }
    const [endX, endY] = [x + cos * length, y + sin * length];
    place(at, moment.space, endX, endY, moment.space.plane);
    marks.inAir(at, 10 + wide, glow, strength);
    marks.inAir(at, 5 + wide * 0.4, core, strength);
    place(at, moment.space, x, y, moment.space.plane);
    marks.inAir(at, 12 + wide * 0.9, core, strength * 0.7);
  }

  /** The wave off a blade, which the bullets' own view leaves to this: an arc as wide as what it hurts. */
  private waves({ world, marks, tuning, alpha }: Moment): void {
    const { playerBullets: store } = world;
    const { edge, fill, pool } = this.looks(tuning);
    for (let i = 0; i < store.count; i++) {
      if (makerOf(store, i) !== 'wave') continue;
      const angle = Math.atan2(store.vy[i], store.vx[i]);
      const radius = store.radius[i];
      const x = store.prevX[i] + (store.x[i] - store.prevX[i]) * alpha;
      const y = store.prevY[i] + (store.y[i] - store.prevY[i]) * alpha;
      // Bent round a point behind it, so its front is where its bullet's is.
      const [backX, backY] = [x - Math.cos(angle) * radius, y - Math.sin(angle) * radius];
      const reach = radius * 2;
      const fade = Math.min(1, store.range[i] / 120);
      marks.arc(backX, backY, angle, 0.62, reach, ringOf(edge, 9, reach), fade);
      marks.arc(backX, backY, angle, 0.62, reach, ringOf(edge, 26, reach), 0.4 * fade);
      marks.arc(backX, backY, angle, 0.5, reach * 0.86, fill, 0.2 * fade);
      marks.light(x, y, radius * 2.2, pool, fade);
    }
  }

  /** Round a thrown shield, as wide as what it hurts: a turning rim, and the light it draws behind it. */
  private disc({ world, marks, tuning, space, alpha, time }: Moment): void {
    const { playerBullets: store } = world;
    const i = discIn(world);
    if (i < 0) return;
    const { edge, line, glow, pool } = this.looks(tuning);
    const [dx, dy] = [store.x[i] - store.prevX[i], store.y[i] - store.prevY[i]];
    const [x, y] = [store.prevX[i] + dx * alpha, store.prevY[i] + dy * alpha];
    const radius = store.radius[i] * 1.15;
    for (const turn of [0, 1, 2]) {
      const angle = time * 22 + (turn * 2 * Math.PI) / 3;
      marks.arc(x, y, angle, 0.8, radius, ringOf(edge, 4, radius), 1);
    }
    // Its tail thins as it goes, in short lengths that each end where the next begins.
    const [speed, back] = [Math.hypot(dx, dy), Math.atan2(-dy, -dx)];
    for (let k = 0; k < TAIL; k++) {
      const left = 1 - k / TAIL;
      const far = k * speed * 1.4;
      const [fromX, fromY] = [x + Math.cos(back) * far, y + Math.sin(back) * far];
      marks.band(fromX, fromY, back, speed * 1.4, radius * 1.2 * left, line, 0.5 * left);
    }
    marks.light(x, y, radius * 3.2, pool, 1);
    place(at, space, x, y, space.plane);
    marks.inAir(at, radius * 1.2, glow, 0.35);
  }

  /** A star where two beams cross, and the beams to it. */
  private cross(moment: Moment): void {
    const { world, stats, marks, tuning, space, time } = moment;
    const point = crossing(world, stats);
    if (!point) return;
    const { x, y } = point.at;
    const { edge, core, glow, pool, line, heart } = this.looks(tuning);
    const radius = stats.guns[point.slots[0]]?.crosses?.radius ?? 0;
    const beat = 0.85 + 0.15 * Math.sin(time * 60);
    for (const from of point.from) {
      const angle = Math.atan2(y - from.y, x - from.x);
      const length = Math.hypot(x - from.x, y - from.y);
      marks.band(from.x, from.y, angle, length, 7 * beat, line, 0.6);
      marks.band(from.x, from.y, angle, length, 2, heart, 0.8);
    }
    marks.light(x, y, radius * 3, pool, 1);
    marks.onPlane(x, y, radius, ringOf(edge, 2.5, radius), 0.9);
    place(at, space, x, y, space.plane);
    marks.inAir(at, radius * 1.1 * beat, glow, 0.9);
    marks.inAir(at, radius * 0.5 * beat, core, 1);
  }

  /** Scrap where a kill fell: warm, like the bay's figure for it, with a light that stands over it. */
  private heaps({ world, marks, tuning, space, time }: Moment): void {
    const { flame, core, pool } = this.hot(tuning);
    world.floor.heaps.forEach(({ x, y }, i) => {
      const beat = 0.75 + 0.25 * Math.sin(time * 4 + i);
      marks.light(x, y, 34, pool, 0.5 * beat);
      marks.onFloor(x, y, 13, ringOf(flame, 1.5, 13), 0.7 * beat);
      for (const [dx, dy] of PILE) {
        place(at, space, x + dx, y + dy, 3);
        marks.inAir(at, 3, flame, 0.8);
        marks.inAir(at, 1.4, core, beat);
      }
      place(at, space, x, y, 2);
      marks.jet(at, UP, 34, 9, flame, 0.35 * beat);
    });
  }

  /** A mech's height of light at each place you dashed from, while an echo would come from it. */
  private places({ world, stats, marks, tuning, space, alpha }: Moment): void {
    const lasts = Math.max(0, ...Object.values(stats.guns).map((gun) => gun?.echoesFromMs ?? 0));
    if (lasts === 0) return;
    const { edge, glow } = this.looks(tuning);
    for (const { x, y, age } of world.player.gear.dashes) {
      const share = 1 - (age + alpha) / stepsIn(lasts);
      if (share <= 0) continue;
      const strength = Math.min(1, share * 3) * 0.75;
      marks.onFloor(x, y, 15, ringOf(edge, 1.5, 15), strength);
      for (const [height, radius] of GHOST) {
        place(at, space, x, y, height);
        marks.inAir(at, radius, glow, strength * 0.4);
      }
    }
  }
}

/** Where the pieces of a heap lie. */
const PILE = [
  [0, 0],
  [6, 3],
  [-6, 2],
  [2, -4],
] as const;

/** A ghost's glows: how high, and how big. */
const GHOST = [
  [12, 9],
  [32, 12],
  [52, 13],
] as const;
