import { Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import type { Beam } from '../sim/gear';
import { stepsIn } from '../sim/time';
import type { Moment } from './moment';
import { depthOf, place } from './space';
import type { SparkBurst } from './sparks';
import { yourLooks, type YourLooks } from './yourLooks';

const at = new Vector3();
const way = new Vector3();
/** The light round a beam: how wide each sheet of it is, and how bright. */
const SHEETS = [
  [1, 0.07],
  [0.7, 0.1],
  [0.42, 0.18],
] as const;

/**
 * Your beams, drawn to the width they hurt: the wide one of a bank, and the
 * thin hard one of a gun, with a flash at its muzzle and on everything it
 * strikes, and a trace that thins where it was. All of it is your bullets'
 * colour, and white at its heart.
 */
export class BeamMarks {
  private readonly looks = yourLooks();
  /** How many of a beam's strikes have thrown their sparks, for each that has been drawn. */
  private readonly sparked = new WeakMap<Beam, number>();

  /** Draws them all, your own from a mech shown at (x, y). */
  draw(x: number, y: number, moment: Moment): void {
    const { world, alpha } = moment;
    const { player, field } = world;
    for (const beam of field.beams) {
      const from = beam.who === 0 ? player : player.strange.doubles[beam.who - 1];
      if (!from) continue;
      // One that is held goes with the mech as that is drawn, between two steps.
      const held = beam.hold !== null && beam.age <= beam.steps;
      const shownX = beam.who === 0 ? x : from.prevX + (from.x - from.prevX) * alpha;
      const shownY = beam.who === 0 ? y : from.prevY + (from.y - from.prevY) * alpha;
      const atX = beam.x + (held ? shownX - from.x : 0);
      const atY = beam.y + (held ? shownY - from.y : 0);
      if (beam.thin) this.thin(beam, atX, atY, moment);
      else this.wide(beam, atX, atY, moment);
    }
  }

  private wide(beam: Beam, x: number, y: number, moment: Moment): void {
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
    place(at, moment.space, x + cos * length, y + sin * length, moment.space.plane);
    marks.inAir(at, 10 + wide, glow, strength);
    marks.inAir(at, 5 + wide * 0.4, core, strength);
    place(at, moment.space, x, y, moment.space.plane);
    marks.inAir(at, 12 + wide * 0.9, core, strength * 0.7);
    this.met(beam, moment);
  }

  /** One gun's: hard and bright while it stands, and then only a thread of it. */
  private thin(beam: Beam, x: number, y: number, moment: Moment): void {
    const { marks, tuning, alpha, time, space } = moment;
    const { beamLook: look } = tuning;
    const looks = this.looks(tuning);
    const { angle, barrel, age, steps, fade } = beam;
    const length = Math.max(0, beam.length - barrel);
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const [fromX, fromY] = [x + cos * barrel, y + sin * barrel];
    const over = age + alpha - steps;
    if (over > 0) {
      this.trace(beam, fromX, fromY, length, over / Math.max(1, fade + 1), moment);
      return;
    }
    const share = Math.max(0, (age + alpha - 1) / steps);
    // It strikes at full strength, and settles a little before it goes.
    const strength = 1 - 0.45 * share;
    const width = beam.halfWidth * 2 * (1 + 0.5 * Math.max(0, 1 - share * 5));
    const shiver = 1 + 0.09 * Math.sin(time * 110);
    // Soft sheets of light, the wider the fainter, so that none of them shows an edge.
    for (const [wide, faint] of SHEETS) {
      const across = width * look.halo * wide;
      marks.band(fromX, fromY, angle, length, across, looks.halo, faint * strength);
    }
    marks.band(fromX, fromY, angle, length, width * shiver, looks.line, strength);
    marks.band(fromX, fromY, angle, length, width * look.heart, looks.heart, 1);
    for (let far = 20; far < length; far += look.poolEvery) {
      const [onX, onY] = [fromX + cos * far, fromY + sin * far];
      marks.light(onX, onY, 26 + width * 2.2, looks.pool, look.pool * strength);
    }
    // At the muzzle it bursts out along the beam, and a little to both sides.
    const flash = Math.max(0, 1 - share * 1.6);
    place(at, space, fromX, fromY, space.plane);
    way.set(cos, 0, depthOf(space, sin)).normalize();
    marks.jet(at, way, look.muzzlePx * 1.5, look.muzzlePx * 0.5, looks.glow, flash);
    for (const side of [-1, 1]) {
      const turn = angle + side * 1.05;
      way.set(Math.cos(turn), 0, depthOf(space, Math.sin(turn))).normalize();
      marks.jet(at, way, look.muzzlePx * 0.6 * flash, look.muzzlePx * 0.2, looks.glow, flash);
    }
    marks.inAir(at, look.muzzlePx * 0.24, looks.core, 0.35 + 0.65 * flash);
    // Where it ends it goes on burning for as long as it stands.
    this.strike(x + cos * beam.length, y + sin * beam.length, look.endPx, strength, looks, moment);
    this.met(beam, moment);
  }

  /** What is left of it: a thread that thins from both sides, and motes of it that drift off. */
  private trace(
    beam: Beam,
    x: number,
    y: number,
    length: number,
    share: number,
    { marks, tuning, space }: Moment,
  ): void {
    if (share >= 1) return;
    const { beamLook: look } = tuning;
    const { line, glow, heart } = this.looks(tuning);
    const left = 1 - share;
    const { angle } = beam;
    const width = beam.halfWidth * 2 * look.trace * left * left;
    marks.band(x, y, angle, length, Math.max(1.2, width), line, 0.75 * left);
    marks.band(x, y, angle, length, Math.max(0.8, width * 0.3), heart, 0.7 * left * left);
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    for (let k = 1, far = look.moteEvery / 2; far < length; k++, far += look.moteEvery) {
      // To one side and the other by turns, no two as far.
      const aside = Math.sin(k * 2.4) * 11 * share;
      const [onX, onY] = [x + cos * far - sin * aside, y + sin * far + cos * aside];
      place(at, space, onX, onY, space.plane + 10 * share * (1 + Math.sin(k * 1.7)));
      marks.inAir(at, 3.4 * left, glow, left);
    }
  }

  /** The flash on each thing it has gone into, and the sparks off it, which fly once. */
  private met(beam: Beam, moment: Moment): void {
    const { tuning, space, dt, alpha } = moment;
    const looks = this.looks(tuning);
    const { beamLook: look } = tuning;
    // Each burns for as long as a gun's beam stands, from when it was struck: a sweep is long past by then.
    const stands = Math.min(beam.steps, stepsIn(look.metMs));
    for (const { x, y, age } of beam.marks) {
      const left = 1 - Math.max(0, beam.age + alpha - age) / stands;
      this.strike(x, y, look.metPx + beam.halfWidth, left, looks, moment);
    }
    const done = this.sparked.get(beam) ?? 0;
    if (dt <= 0 || done >= beam.marks.length + 1) return;
    way.set(Math.cos(beam.angle), 0.35, depthOf(space, Math.sin(beam.angle))).normalize();
    for (const { x, y } of beam.marks.slice(Math.max(0, done - 1))) {
      // Out of the far side of what it went through, as it goes on.
      moment.marks.throw(place(at, space, x, y, space.plane), sparksOf(tuning, way, 0.4));
    }
    if (done === 0) {
      const [cos, sin] = [Math.cos(beam.angle), Math.sin(beam.angle)];
      const far = Math.max(0, beam.length - 3);
      place(at, space, beam.x + cos * far, beam.y + sin * far, space.plane);
      way.set(-cos * 0.5, 0.8, -depthOf(space, sin) * 0.5).normalize();
      moment.marks.throw(at, sparksOf(tuning, way, 0.8));
    }
    this.sparked.set(beam, beam.marks.length + 1);
  }

  private strike(
    x: number,
    y: number,
    size: number,
    strength: number,
    { glow, core, pool }: YourLooks,
    { marks, space, time, tuning }: Moment,
  ): void {
    if (strength <= 0) return;
    const beat = 0.88 + 0.12 * Math.sin(time * 75 + x);
    marks.light(x, y, size * 1.6, pool, tuning.beamLook.pool * strength);
    place(at, space, x, y, space.plane);
    marks.inAir(at, size * beat, glow, 0.8 * strength);
    marks.inAir(at, size * 0.36 * beat, core, strength);
    for (let k = 0; k < 4; k++) {
      const turn = time * 9 + (k * Math.PI) / 2;
      way.set(Math.cos(turn), 0.5, Math.sin(turn)).normalize();
      marks.jet(at, way, size * 1.1 * beat, size * 0.2, glow, 0.7 * strength);
    }
  }
}

const sparksOf = (
  { sparks, bullets, beamLook }: Tuning,
  along: Vector3,
  spread: number,
): SparkBurst => ({
  ...{ count: beamLook.sparks, along, spread, speed: sparks.speed * 1.7 },
  ...{ life: (sparks.lifeMs / 1000) * 0.9, width: sparks.size * 1.3 },
  ...{ colour: bullets.playerColor, strength: 3 },
});
