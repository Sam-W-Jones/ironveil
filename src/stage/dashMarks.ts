import { Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import { hiddenAt } from '../sim/smoke';
import { stepsIn } from '../sim/time';
import { lookMaker, ringOf } from './looks';
import { markColour, type MarkLook } from './marks';
import { UP } from './mechShow';
import type { Moment } from './moment';
import { place } from './space';

const at = new Vector3();

/** A decoy's shape, from the feet up: how far to the side and how high the middle of each glow is, and how big, in pixels. */
const FIGURE = [
  { side: -10, height: 8, radius: 7 },
  { side: 10, height: 8, radius: 7 },
  { side: -8, height: 24, radius: 8 },
  { side: 8, height: 24, radius: 8 },
  { side: 0, height: 42, radius: 13 },
  { side: -15, height: 58, radius: 9 },
  { side: 15, height: 58, radius: 9 },
  { side: 0, height: 62, radius: 12 },
  { side: 0, height: 80, radius: 7 },
] as const;

/** Where a dash came down, a moment ago. */
interface Landing {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  age: number;
}

/**
 * What a dash leaves behind it, and the blow it ends in: floor that burns, a
 * mech of light, and a ring as wide as what it hurts. All in your bullets'
 * colour, so that none of it looks like something to keep away from.
 */
export class DashMarks {
  private readonly looks = dashLooks();
  private readonly landings: Landing[] = [];
  /** How many had landed when it last drew, or null before it has. */
  private landed: number | null = null;

  draw(moment: Moment): void {
    this.fires(moment);
    this.decoys(moment);
    this.land(moment);
  }

  private fires({ world, marks, tuning, space, alpha, time }: Moment): void {
    const { floor, flame, light } = this.looks(tuning);
    const { fireHeight, fireFadeMs } = tuning.gear;
    const fade = Math.max(1, stepsIn(fireFadeMs));
    world.fires.forEach(({ x, y, radius, age, steps }, i) => {
      const strength = Math.min(1, (age + alpha) / 6, (steps - age - alpha) / fade);
      if (strength <= 0) return;
      marks.light(x, y, radius * 1.5, light, strength * 0.6);
      marks.onFloor(x, y, radius, floor, strength * 0.5);
      // Two tongues to a patch, each at its own pace.
      for (const side of [-1, 1]) {
        const beat = time * 9 + i * 2.4 + side;
        const tall = fireHeight * (0.7 + 0.3 * Math.sin(beat)) * strength;
        place(at, space, x + side * radius * 0.4, y + Math.sin(beat * 0.7) * radius * 0.3, 1);
        marks.jet(at, UP, tall, radius * 0.5, flame, strength * 0.7);
      }
    });
  }

  private decoys(moment: Moment): void {
    const { world, tuning, alpha } = moment;
    const fade = Math.max(1, stepsIn(tuning.gear.fireFadeMs));
    for (const { x, y, aim, age, steps } of world.decoys) {
      this.figure(x, y, aim, Math.min(1, (steps - age - alpha) / fade), moment);
    }
    // The same light stands where enemies look for you while smoke hides you.
    const entry = world.decoys.length === 0 && hiddenAt(world);
    if (entry) this.figure(entry.x, entry.y, world.player.aim, 0.8, moment);
  }

  /** A mech of light, at what they aim at in your place. */
  private figure(x: number, y: number, aim: number, strength: number, moment: Moment): void {
    if (strength <= 0) return;
    const { marks, tuning, space, time } = moment;
    const { edge, flame, light } = this.looks(tuning);
    const flicker = strength * (0.75 + 0.25 * Math.sin(time * 31 + x));
    marks.light(x, y, 60, light, strength * 0.8);
    marks.onFloor(x, y, 17, ringOf(edge, 1.5, 17), strength);
    for (const { side, height, radius } of FIGURE) {
      place(at, space, x + side, y, height);
      marks.inAir(at, radius, flame, flicker * 0.7);
    }
    // Its gun arm, the way the mech was aiming.
    marks.band(x, y, aim, 28, 3, edge, flicker * 0.7);
  }

  private land({ world, stats, marks, tuning, dt }: Moment): void {
    const { player, tally } = world;
    const { land } = stats.dash;
    if (this.landed !== null && tally.dashLandings > this.landed && land) {
      this.landings.push({ x: player.x, y: player.y, radius: land.radius, age: 0 });
    }
    this.landed = tally.dashLandings;
    const { edge, light } = this.looks(tuning);
    const lasts = Math.max(1, tuning.gear.landMs) / 1000;
    for (let i = this.landings.length - 1; i >= 0; i--) {
      const landing = this.landings[i];
      const share = landing.age / lasts;
      if (share >= 1) {
        this.landings.splice(i, 1);
        continue;
      }
      const { x, y, radius } = landing;
      const reach = radius * (1 - (1 - share) ** 3);
      marks.onPlane(x, y, reach, ringOf(edge, 2 + 7 * (1 - share), reach), 1 - share);
      marks.light(x, y, radius * 1.3, light, 1 - share);
      landing.age += dt;
    }
  }
}

interface DashLooks {
  readonly edge: MarkLook;
  readonly floor: MarkLook;
  readonly flame: MarkLook;
  /** Light thrown on the floor: for `marks.light`. */
  readonly light: MarkLook;
}

const dashLooks = (): ((tuning: Tuning) => DashLooks) =>
  lookMaker(
    ({ bullets }) => bullets.playerColor,
    ({ bullets: { playerColor: colour } }) => ({
      edge: { colour: markColour(colour, 1.6), alpha: 0.9, light: 0.6 },
      floor: { colour: markColour(colour, 0.5), alpha: 1, soft: 0.6, light: 0.8 },
      flame: { colour: markColour(colour, 1.4), alpha: 1, soft: 1, light: 1 },
      light: { colour: markColour(colour, 1.2), alpha: 1, soft: 1 },
    }),
  );
