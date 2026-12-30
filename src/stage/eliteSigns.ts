import type { SignId } from '../data/modelIds';
import { healthOf, isElite, strideOf, type Enemy } from '../sim/enemy';
import { closed, turnBetween } from './footwork';
import { lookMaker, ringOf } from './looks';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';

/**
 * What an elite has at its feet (plan, Phase 7). Each trait's sign is told by
 * its shape and how it moves, since they all share one colour: elites.json
 * names the one a trait has. They lie on the floor, where no warning does, so
 * none can be taken for one.
 */

const TAU = Math.PI * 2;

/**
 * How far out each of an elite's two signs lies, as a share of the usual: one
 * close in and the other wide of it, so that neither lies on the other and
 * each still reads on its own.
 */
const [CLOSE, WIDE] = [0.62, 1.3];

/**
 * Which of two signs lies wide: the one with the higher number here, whichever
 * trait came first, so that the same two traits always look the same.
 */
const OUTWARD: Readonly<Record<SignId, number>> = {
  doubleRing: 0,
  crackle: 1,
  streaks: 2,
  heartbeat: 3,
};

/** What a sign remembers of its enemy between frames. */
interface Sway {
  /** The way it has been going, in radians, and how fast, as a share of its full speed. */
  way: number;
  pace: number;
  /** How far through a beat it is, from 0 to 1. */
  beat: number;
}

/** One enemy's sign, about to be drawn. */
interface Sign {
  readonly enemy: Enemy;
  readonly x: number;
  readonly y: number;
  readonly sway: Sway;
  readonly look: MarkLook;
  /** How far out it lies, and how thick its lines are, in pixels. */
  readonly reach: number;
  readonly width: number;
}

/** A number from 0 to 1 that is always the same for the same three. */
function scatter(a: number, b: number, c: number): number {
  const mixed = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return mixed - Math.floor(mixed);
}

const SIGNS: Readonly<Record<SignId, (sign: Sign, moment: Moment) => void>> = {
  /** Two heavy rings that never move: more armour. */
  doubleRing({ x, y, look, reach, width }, { marks }) {
    for (const [out, thick] of [
      [1.08, 1.5],
      [0.8, 1.1],
    ]) {
      const radius = reach * out;
      marks.onFloor(x, y, radius, ringOf(look, width * thick, radius));
    }
  },

  /** A jagged ring that jumps from one shape to the next, with gaps: too much current. */
  crackle({ enemy, x, y, look, reach, width }, { marks, time, tuning }) {
    const jump = Math.floor((time * 1000) / tuning.telegraph.crackleMs);
    const corners = 15;
    const corner = (i: number): readonly [number, number] => {
      const k = i % corners;
      const out = reach * (0.86 + 0.34 * scatter(enemy.id, jump, k));
      const angle = ((k + 0.5 * scatter(k, enemy.id, jump)) / corners) * TAU;
      return [Math.cos(angle) * out, Math.sin(angle) * out];
    };
    for (let i = 0; i < corners; i++) {
      const strength = scatter(jump, i, enemy.id);
      if (strength < 0.14) continue;
      const [ax, ay] = corner(i);
      const [bx, by] = corner(i + 1);
      marks.floorLine(x, y, ax, ay, bx, by, width, look, 0.45 + 0.55 * strength);
    }
  },

  /** Lines of speed that stream away behind it, the middle ones longest. */
  streaks({ enemy, x, y, sway, look, reach, width }, { marks, time, tuning }) {
    const { streakPx, streakRunPx } = tuning.telegraph;
    const [cos, sin] = [-Math.cos(sway.way), -Math.sin(sway.way)];
    const lines = 5;
    for (let i = 0; i < lines; i++) {
      const side = (2 * i) / (lines - 1) - 1;
      const length = (streakPx + streakRunPx * sway.pace) * (1 - 0.4 * Math.abs(side));
      const passed = (time * (1.6 + 0.6 * scatter(i, enemy.id, 1)) + i * 0.37) % 1;
      const from = reach * (0.75 - 0.35 * Math.abs(side)) + passed * length * 0.6;
      const [px, py] = [-sin * side * reach * 0.85, cos * side * reach * 0.85];
      marks.floorLine(
        x,
        y,
        px + cos * from,
        py + sin * from,
        px + cos * (from + length),
        py + sin * (from + length),
        width * 1.2,
        look,
        // Never quite gone, so that one standing still shows them too.
        0.45 + 0.55 * Math.sin(passed * Math.PI),
      );
    }
  },

  /** A ring in three pieces that beats, and faster as its health falls: it will burst. */
  heartbeat({ x, y, sway, look, reach, width }, { marks }) {
    const swell = Math.exp(-sway.beat * 4.5);
    const radius = reach * (0.9 + 0.24 * swell);
    const ring = ringOf(look, width * (1.1 + 0.9 * swell), radius);
    for (let i = 0; i < 3; i++) {
      marks.floorArc(x, y, -Math.PI / 2 + (i / 3) * TAU, 0.72, radius, ring, 0.7 + 0.3 * swell);
    }
  },
};

export class EliteSigns {
  private readonly sways = new WeakMap<Enemy, Sway>();
  private readonly looks = signLooks();

  /** Draws an elite's signs, one for each trait, round its feet at (x, y). A plain enemy has none. */
  draw(enemy: Enemy, x: number, y: number, moment: Moment): void {
    const { traits, def } = enemy;
    if (!isElite(enemy)) return;
    const { eliteReach, eliteWidth } = moment.tuning.telegraph;
    const sway = this.follow(enemy, moment);
    const look = this.looks(moment.tuning);
    const reach = def.radius * eliteReach;
    for (const { sign } of traits) {
      const isClose = traits.some((other) => OUTWARD[other.sign] > OUTWARD[sign]);
      const far = traits.length === 2 ? reach * (isClose ? CLOSE : WIDE) : reach;
      SIGNS[sign]({ enemy, x, y, sway, look, reach: far, width: eliteWidth }, moment);
    }
  }

  private follow(enemy: Enemy, { dt, tuning }: Moment): Sway {
    let sway = this.sways.get(enemy);
    if (!sway) {
      sway = { way: enemy.facing, pace: 0, beat: 0 };
      this.sways.set(enemy, sway);
    }
    const [dx, dy] = [enemy.x - enemy.prevX, enemy.y - enemy.prevY];
    const step = Math.hypot(dx, dy);
    const moves = step > 0.05;
    const full = Math.max(0.1, strideOf(enemy));
    const settle = closed(dt, 0.12);
    sway.pace += ((moves ? Math.min(1.5, step / full) : 0) - sway.pace) * settle;
    if (moves) sway.way += turnBetween(sway.way, Math.atan2(dy, dx)) * settle;
    const { beatSlow, beatFast } = tuning.telegraph;
    const lost = Math.min(1, enemy.harm / healthOf(enemy));
    sway.beat = (sway.beat + dt * (beatSlow + (beatFast - beatSlow) * lost)) % 1;
    return sway;
  }
}

const signLooks = (): ((tuning: Moment['tuning']) => MarkLook) =>
  lookMaker(
    ({ telegraph }) => telegraph.eliteColor,
    ({ telegraph }) => ({
      colour: markColour(telegraph.eliteColor, 1.1),
      alpha: 0.85,
      soft: 0.6,
      light: 0.4,
      band: true,
    }),
  );
