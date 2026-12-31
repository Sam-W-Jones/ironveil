import { Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import { atLimit, stillAir } from '../sim/heatQuirks';
import { plantedRate } from '../sim/standQuirks';
import { stepsIn } from '../sim/time';
import { lookMaker, ringOf } from './looks';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';
import { place } from './space';

const at = new Vector3();

/** How many puffs make a cloud of smoke. */
const PUFFS = 8;

/**
 * What the core and legs show of themselves (Phase 12: their upgrades): the
 * ring of a blow, the heat at its limit, the air held still, the weight of
 * standing, a skate's streak, a cloud of smoke and where a jump will land. All
 * in your bullets' colour, so none looks like something to keep away from.
 */
export class FrameMarks {
  private readonly looks = frameLooks();

  draw(moment: Moment): void {
    this.rings(moment);
    this.glows(moment);
    this.smoke(moment);
    this.jump(moment);
  }

  /** A ring spreads from each blow, as it does from a dash that lands. */
  private rings({ world, marks, tuning }: Moment): void {
    const { edge, light } = this.looks(tuning);
    const lasts = Math.max(1, stepsIn(tuning.gear.landMs));
    for (const { x, y, radius, age } of world.blasts) {
      const share = Math.min(1, age / lasts);
      const reach = Math.max(4, radius * (1 - (1 - share) ** 3));
      marks.onPlane(x, y, reach, ringOf(edge, 2 + 7 * (1 - share), reach), 1 - share);
      marks.light(x, y, radius * 1.3, light, 1 - share);
    }
  }

  /** What the mech is carrying, as light round it and on the floor under it. */
  private glows(moment: Moment): void {
    const { world, stats, marks, tuning, alpha, time } = moment;
    const { player } = world;
    const { quirks } = stats;
    const x = player.prevX + (player.x - player.prevX) * alpha;
    const y = player.prevY + (player.y - player.prevY) * alpha;
    const { edge, floor, flame, light } = this.looks(tuning);
    const { heat } = player.weapon;
    const pulse = 0.75 + 0.25 * Math.sin(time * 24);
    if (quirks.redline !== undefined && atLimit(heat, stats.heat)) {
      marks.light(x, y, 80, light, pulse);
      marks.onFloor(x, y, 30, ringOf(edge, 3, 30), pulse);
    }
    if (quirks.heatDamage !== undefined) {
      const share = Math.min(1, heat.value / stats.heat.capacity);
      marks.light(x, y, 30 + 50 * share, light, share);
    }
    if (quirks.wager) {
      const share = Math.min(1, player.frame.misses / quirks.wager.most);
      for (let k = 0; k < player.frame.misses; k++) {
        marks.onFloor(x, y, 24 + 4 * k, ringOf(edge, 1.2, 24 + 4 * k), 0.35 + 0.4 * share);
      }
    }
    const air = stillAir(world, stats);
    if (air) marks.onPlane(x, y, air.radius, ringOf(edge, 1.5, air.radius), 0.3);
    if (quirks.planted) {
      const share = (plantedRate(player, quirks) - 1) / (quirks.planted.rate - 1);
      if (share > 0) marks.onFloor(x, y, 26, floor, share * 0.9);
      if (share >= 1) marks.onFloor(x, y, 30, ringOf(edge, 2, 30), 0.8);
    }
    if (player.dash.skating) {
      const { dirX, dirY } = player.dash;
      const back = Math.atan2(dirY, dirX) + Math.PI;
      marks.band(x, y, back, 52, 7, flame, 0.8);
      marks.light(x, y, 50, light, 0.8);
    }
  }

  /** Clouds of smoke, drifting in place, with the edge of each on the floor. */
  private smoke({ world, marks, tuning, space, time }: Moment): void {
    const { edge, floor, haze } = this.looks(tuning);
    const fade = Math.max(1, stepsIn(tuning.gear.fireFadeMs));
    world.smoke.forEach(({ x, y, radius, age, steps }, n) => {
      const strength = Math.min(1, (age + 1) / 8, (steps - age) / fade);
      if (strength <= 0) return;
      marks.onFloor(x, y, radius, floor, strength * 0.35);
      marks.onPlane(x, y, radius, ringOf(edge, 1.5, radius), strength * 0.5);
      for (let k = 0; k < PUFFS; k++) {
        const turn = (k / PUFFS) * 2 * Math.PI + time * 0.25 + n;
        const reach = radius * 0.55 * (0.6 + 0.4 * Math.sin(time * 0.8 + k * 1.7));
        const height = 14 + 10 * Math.sin(time * 1.1 + k);
        place(at, space, x + Math.cos(turn) * reach, y + Math.sin(turn) * reach, height);
        marks.inAir(at, radius * 0.42, haze, strength * 0.5);
      }
    });
  }

  /** Where a jump will land, and the jump itself, a glow that rises and falls over the way it goes. */
  private jump({ world, stats, marks, tuning, space, alpha }: Moment): void {
    const { dash, x, y } = world.player;
    if (!stats.dash.aimed || dash.age === null || dash.reach === null) return;
    const steps = Math.max(1, stepsIn(stats.dash.durationMs));
    const done = (dash.age + alpha) / steps;
    if (done >= 1) return;
    const { edge, flame, light } = this.looks(tuning);
    const left = dash.reach * (1 - done);
    const [toX, toY] = [x + dash.dirX * left, y + dash.dirY * left];
    marks.onPlane(toX, toY, 22, ringOf(edge, 2, 22), 0.9);
    marks.light(toX, toY, 40, light, 0.8);
    // The mech's own shadow stays on the floor while the glow goes over.
    marks.onFloor(x, y, 14, ringOf(edge, 6, 14), 0.8);
    place(at, space, x, y, 14 + 46 * Math.sin(Math.PI * Math.min(1, done)));
    marks.inAir(at, 12, flame, 0.9);
  }
}

interface FrameLooks {
  readonly edge: MarkLook;
  readonly floor: MarkLook;
  readonly flame: MarkLook;
  readonly light: MarkLook;
  /** Smoke: wide, dim and soft. */
  readonly haze: MarkLook;
}

const frameLooks = (): ((tuning: Tuning) => FrameLooks) =>
  lookMaker(
    ({ bullets }) => bullets.playerColor,
    ({ bullets: { playerColor: colour } }) => ({
      edge: { colour: markColour(colour, 1.6), alpha: 0.9, light: 0.6 },
      floor: { colour: markColour(colour, 0.5), alpha: 1, soft: 0.6, light: 0.8 },
      flame: { colour: markColour(colour, 1.4), alpha: 1, soft: 1, light: 1 },
      light: { colour: markColour(colour, 1.2), alpha: 1, soft: 1 },
      haze: { colour: markColour(colour, 0.45), alpha: 0.6, soft: 1 },
    }),
  );
