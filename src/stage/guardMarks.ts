import { Vector3 } from 'three';
import { isDown } from '../sim/armour';
import { drainShare } from '../sim/guard';
import { stepsIn } from '../sim/time';
import type { Tuning } from '../config/tuning';
import { flashStrength } from './effects';
import { lookMaker } from './looks';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';
import { depthOf, place } from './space';

const PANES = 3;
/** Half the thickness of a plate's bright edges, in pixels. */
const RIM = new Vector3(0, 1.3, 0);
const at = new Vector3();
const wide = new Vector3();
const tall = new Vector3();

/** A plate flying off, broken: the way it stood. */
interface Shard {
  readonly angle: number;
  age: number;
}

/**
 * Your guard: a plate of light for each segment, standing round the mech and
 * turning slowly. A new one closes in from outside, a broken one is thrown
 * off, and one that is draining away goes faint. The aegis is a whole ring, so
 * the two are told apart by shape.
 */
export class GuardMarks {
  private readonly looks = guardLooks();
  private readonly shards: Shard[] = [];
  /** How far round they have turned, in radians. */
  private turn = 0;
  private segments = 0;
  private broken: number | null = null;
  private high = 0;

  /** Round a mech shown at (x, y), and so high over the floor. */
  draw(x: number, y: number, high: number, moment: Moment): void {
    const { world, stats, tuning, dt } = moment;
    this.high = high;
    const { guard, armour } = world.player;
    const look = tuning.guardLook;
    const { segments } = guard;
    this.turn += dt * ((look.turnDeg * Math.PI) / 180);
    const { guardBroken } = world.tally;
    if (this.broken !== null && guardBroken > this.broken && this.segments > 0) {
      this.shards.push({ angle: this.angleOf(this.segments - 1, this.segments), age: 0 });
    }
    this.broken = guardBroken;
    this.segments = segments;
    if (!isDown(armour)) {
      const coming = 1 - flashStrength(guard.sinceGained, look.closeMs);
      const going = drainShare(guard, stats.guard);
      for (let i = 0; i < segments; i++) {
        const last = i === segments - 1;
        const near = last ? coming : 1;
        const out = 1 + 1.3 * (1 - near) ** 2;
        const fading = last ? 0.25 + 0.75 * going : 1;
        this.plate(x, y, this.angleOf(i, segments), out, fading * (0.4 + 0.6 * near), moment);
      }
    }
    const lasts = Math.max(1, stepsIn(look.breakMs)) / 60;
    for (let k = this.shards.length - 1; k >= 0; k--) {
      const shard = this.shards[k];
      const share = shard.age / lasts;
      if (share >= 1) this.shards.splice(k, 1);
      else this.plate(x, y, shard.angle, 1 + 1.6 * share, 1 - share, moment);
      shard.age += dt;
    }
  }

  /** Which way plate i of so many stands. Two always stand on opposite sides. */
  private angleOf(i: number, of: number): number {
    return this.turn + (i * 2 * Math.PI) / Math.max(1, of);
  }

  /**
   * One plate, standing on end and bent round the mech: three panes with a
   * bright edge along the top and the foot. `out` is how far it has been
   * thrown, or has still to come, as a multiple of where it belongs.
   */
  private plate(
    x: number,
    y: number,
    angle: number,
    out: number,
    strength: number,
    { marks, tuning, space }: Moment,
  ): void {
    const { radius, wideDeg, foot, top } = tuning.guardLook;
    const { edge, fill } = this.looks(tuning);
    const each = ((wideDeg / PANES) * Math.PI) / 180;
    const middle = (foot + top) / 2;
    tall.set(0, (top - foot) / 2, 0);
    for (let i = 0; i < PANES; i++) {
      const turn = angle + (i - (PANES - 1) / 2) * each;
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      const half = radius * Math.tan(each / 2);
      const [atX, atY] = [x + cos * radius * out, y + sin * radius * out];
      wide.set(-sin * half, 0, depthOf(space, cos * half));
      marks.pane(place(at, space, atX, atY, this.high + middle), wide, tall, fill, strength * 0.17);
      for (const height of [foot, top]) {
        marks.pane(place(at, space, atX, atY, this.high + height), wide, RIM, edge, strength * 0.9);
      }
    }
  }
}

const guardLooks = (): ((tuning: Tuning) => { edge: MarkLook; fill: MarkLook }) =>
  lookMaker(
    ({ bullets }) => bullets.playerColor,
    ({ bullets: { playerColor: colour } }) => ({
      edge: { colour: markColour(colour, 1.8), alpha: 1, soft: 0.02, light: 0.7, band: true },
      fill: { colour: markColour(colour, 0.7), alpha: 1, soft: 0.02, light: 0.7, band: true },
    }),
  );
