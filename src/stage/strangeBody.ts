import { hurtId } from '../sim/pair';
import { heatShare } from '../sim/heat';
import { airPace } from '../sim/sidePace';
import { speedShareOf } from '../sim/drift';
import { stepsIn } from '../sim/time';
import { ringOf } from './looks';
import { Bursts, Watch, type StrangeLooks } from './strangeLooks';
import type { Moment } from './moment';

/** Under this the mech has no way to leave a streak along, in pixels a step. */
const STILL = 0.05;
/** The three streaks behind you: how far to the side each is, and how long beside the middle one. */
const STREAKS = [
  { aside: 0, long: 1 },
  { aside: 11, long: 0.62 },
  { aside: -11, long: 0.62 },
] as const;

/** The most of your shots that are given a tail. */
const TAILS = 60;

/**
 * What your strange core, legs and head show round you: a ring that holds as
 * the room is held, the reach of the near misses that cool you, the mark a
 * dash left, the wake of your speed, what a head has taken in, and the point
 * your shots turn to.
 */
export class StrangeBody {
  private readonly bursts = new Bursts();
  private readonly folds = new Watch();
  private readonly rams = new Watch();
  /** Where the mark was when it was last drawn, for the moment it is used. */
  private mark: { readonly x: number; readonly y: number } | null = null;

  draw(x: number, y: number, moment: Moment, looks: StrangeLooks): void {
    this.held(x, y, moment, looks);
    this.near(x, y, moment, looks);
    this.fold(x, y, moment, looks);
    this.wake(x, y, moment, looks);
    this.intake(x, y, moment, looks);
    this.guide(moment, looks);
    this.bursts.draw(moment, looks);
  }

  /** While the room is held, a ring stands round you like the rim of a stopped clock; it opens and goes as you move. */
  private held(x: number, y: number, moment: Moment, { edge }: StrangeLooks): void {
    const { stats, world, marks, tuning } = moment;
    if (!stats.held) return;
    const stopped = (1 - airPace(world.player, stats)) / Math.max(0.01, 1 - stats.held.share);
    if (stopped <= 0) return;
    const radius = 46 + 60 * (1 - stopped);
    const share = tuning.strangeLook.heldRing * stopped;
    marks.onPlane(x, y, radius, ringOf(edge, 2.6, radius), share);
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const long = i % 3 === 0 ? 11 : 6;
      marks.band(x + cos * (radius - long), y + sin * (radius - long), angle, long, 3, edge, share);
    }
  }

  /** How near a bullet must pass to cool you: hardly there while you are cool, and plain once you are hot. */
  private near(x: number, y: number, moment: Moment, { edge }: StrangeLooks): void {
    const { stats, world, marks, tuning } = moment;
    const { coolsByGraze } = stats;
    if (!coolsByGraze) return;
    const { nearRing, nearRingHot } = tuning.strangeLook;
    const radius = stats.player.hitboxRadius + tuning.graze.reachPx * coolsByGraze.reachScale;
    const heat = heatShare(world.player.weapon.heat, stats.heat);
    const last = world.grazes.at(-1);
    const struck = last ? Math.max(0, 1 - last.age / 12) : 0;
    const share = nearRing + (nearRingHot - nearRing) * heat + 0.4 * struck;
    marks.onPlane(x, y, radius, ringOf(edge, 2.2 + 3 * struck, radius), share);
  }

  /** The mark a dash left: a square corner by corner on the floor, and a thread to it. */
  private fold(x: number, y: number, moment: Moment, { edge, light }: StrangeLooks): void {
    const { world, marks, tuning, time } = moment;
    const { mark } = world.player.strange;
    const { markRadius: r } = tuning.strangeLook;
    if (this.folds.rose(world.tally.strange.folds) && this.mark) {
      this.bursts.add(this.mark.x, this.mark.y, r * 2.6);
      this.bursts.add(x, y, r * 2);
    }
    this.mark = mark;
    if (!mark) return;
    const beat = 0.75 + 0.25 * Math.sin(time * 5);
    marks.light(mark.x, mark.y, r * 2.8, light, beat);
    // The two halves of a folded square: one lies flat, and the other lifts and falls.
    const lift = r * 0.5 * (1 + Math.sin(time * 2.2));
    for (const [ax, ay, bx, by] of [
      [-r, 0, 0, -r],
      [0, -r, r, 0],
      [r, 0, 0, r],
      [0, r, -r, 0],
      [-r, 0, r, 0],
      [-r, 0, 0, -lift],
      [0, -lift, r, 0],
    ] as const)
      marks.floorLine(mark.x, mark.y, ax, ay, bx, by, 3.6, edge, beat);
    const dx = mark.x - x;
    const dy = mark.y - y;
    const far = Math.hypot(dx, dy);
    if (far > r * 2) marks.band(x, y, Math.atan2(dy, dx), far - r, 2.2, edge, 0.5);
  }

  /** The wake of legs that nothing slows, and the edge before you once you go fast enough to hurt what you meet. */
  private wake(x: number, y: number, moment: Moment, { edge, streak }: StrangeLooks): void {
    const { stats, world, marks, tuning } = moment;
    const { drift } = stats.player;
    const { player, tally, enemies } = world;
    if (this.rams.rose(tally.strange.rams)) {
      for (const { id, left } of player.strange.rammed) {
        // The newest are those with nearly all of their time left.
        if (!drift?.ram || left < stepsIn(drift.ram.everyMs) - 3) continue;
        const struck = enemies.find((enemy) => hurtId(enemy) === id);
        if (struck) this.bursts.add(struck.x, struck.y, struck.def.radius + 26);
      }
    }
    const dx = player.x - player.prevX;
    const dy = player.y - player.prevY;
    if (!drift || Math.hypot(dx, dy) < STILL) return;
    const share = speedShareOf(player, drift);
    const angle = Math.atan2(dy, dx);
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const long = tuning.strangeLook.streak * share;
    for (const { aside, long: part } of STREAKS) {
      const fromX = x - sin * aside - cos * 8;
      const fromY = y + cos * aside - sin * 8;
      marks.band(fromX, fromY, angle + Math.PI, long * part, 5, streak, 0.7 * share);
    }
    if (!drift.ram || share < drift.ram.fromShare) return;
    const radius = stats.player.bodyRadius + 16;
    marks.arc(x, y, angle, 0.95, radius, ringOf(edge, 4, radius), 0.9);
  }

  /** The arc a head takes bullets in from, each on its way in, and all it holds, packed round you. */
  private intake(x: number, y: number, moment: Moment, { edge, fill, bright }: StrangeLooks): void {
    const { stats, world, marks, tuning, time } = moment;
    const { intake } = stats;
    if (!intake) return;
    const { aim, strange } = world.player;
    const { held, gulps, open } = strange.intake;
    const { radius, half, holds } = intake;
    if (open) {
      marks.arc(x, y, aim, half, radius, fill, 0.07);
      // Two rims that close on you, one after the other, as breath is drawn.
      for (const turn of [0, 0.5]) {
        const share = (time * 1.4 + turn) % 1;
        const at = radius * (1 - 0.8 * share);
        marks.arc(x, y, aim, half * (1 - 0.35 * share), at, ringOf(edge, 2, at), 0.5 * share);
      }
    }
    for (const gulp of gulps) {
      const share = Math.min(1, gulp.age / Math.max(1, stepsIn(tuning.strange.gulpMs)));
      const atX = gulp.x + (x - gulp.x) * share;
      const atY = gulp.y + (y - gulp.y) * share;
      const angle = Math.atan2(gulp.y - y, gulp.x - x);
      marks.band(atX, atY, angle, 16 * (1 - share), 3, edge, 1 - share);
    }
    const out = stats.player.bodyRadius + 9;
    held.forEach((_, i) => {
      const angle = aim + (i - (held.length - 1) / 2) * (Math.PI / holds) * 1.3;
      marks.onPlane(x + Math.cos(angle) * out, y + Math.sin(angle) * out, 3.6, bright, 1);
    });
  }

  /** Where your shots turn to: a ring and four ticks round the point, drawn in as they come round. Each has a tail, so that its turning shows. */
  private guide({ stats, world, marks, time, alpha }: Moment, looks: StrangeLooks): void {
    const { edge, streak } = looks;
    const { playerBullets: store, player } = world;
    const { aimAt } = player.strange;
    if (stats.turnDeg <= 0 || !aimAt || store.count === 0) return;
    const flying = Math.min(1, store.count / 6);
    const radius = 17 - 5 * flying;
    marks.onPlane(aimAt.x, aimAt.y, radius, ringOf(edge, 1.8, radius), 0.4 + 0.4 * flying);
    for (let i = 0; i < 4; i++) {
      const angle = time * 1.5 + (i * Math.PI) / 2;
      const atX = aimAt.x + Math.cos(angle) * radius;
      const atY = aimAt.y + Math.sin(angle) * radius;
      marks.band(atX, atY, angle, 10, 3, edge, 0.5 + 0.5 * flying);
    }
    for (let i = 0; i < Math.min(TAILS, store.count); i++) {
      if (store.orbit[i] > 0) continue;
      const x = store.prevX[i] + (store.x[i] - store.prevX[i]) * alpha;
      const y = store.prevY[i] + (store.y[i] - store.prevY[i]) * alpha;
      const back = Math.atan2(store.vy[i], store.vx[i]) + Math.PI;
      // Bent the way it came, which is from the side the point is not on.
      const off = Math.atan2(aimAt.y - y, aimAt.x - x) - back - Math.PI;
      const bend = Math.sin(off) * 0.5;
      const midX = x + Math.cos(back) * 16;
      const midY = y + Math.sin(back) * 16;
      marks.band(x, y, back, 18, 4, streak, 0.8);
      marks.band(midX, midY, back - bend, 18, 3, streak, 0.5);
    }
  }
}
