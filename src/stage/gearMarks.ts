import { Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import { isDown } from '../sim/armour';
import { sweepNow } from '../sim/edge';
import { stepsIn } from '../sim/time';
import { hasOwnLook } from '../sim/gear';
import { GEAR_SLOTS, type GearSlot } from '../sim/slots';
import { flashStrength } from './effects';
import { lookMaker, ringOf } from './looks';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';
import { depthOf, place } from './space';
import { hotLooks } from './tone';

const at = new Vector3();
const way = new Vector3();

/** How much of a blade's arc its bright edge covers, behind the blade itself. */
const TRAIL = 0.5;

/**
 * What your parts do round the mech, drawn to the size the fight goes by: a
 * blade's sweep, a raised shield, the aegis, a vent, and the flames of your
 * missiles. All but the heat are your bullets' cyan, so what is yours looks it.
 */
export class GearMarks {
  private readonly looks = gearLooks();
  private readonly hot = hotLooks();

  /** Draws it all, with the mech shown at (x, y). */
  draw(x: number, y: number, moment: Moment): void {
    if (!isDown(moment.world.player.armour)) {
      this.arms(x, y, moment);
      for (const slot of GEAR_SLOTS) this.aegis(slot, x, y, moment);
    }
    for (const slot of GEAR_SLOTS) this.vent(slot, x, y, moment);
    this.burn(x, y, moment);
    this.echoes(moment);
    this.missiles(moment);
  }

  private arms(x: number, y: number, moment: Moment): void {
    const { world, stats, marks, tuning, alpha } = moment;
    const { player } = world;
    const { gear } = tuning;
    const { edge, light } = this.looks(tuning);
    for (const slot of GEAR_SLOTS) {
      const settings = stats.guns[slot];
      const gun = player.weapon.guns[slot];
      if (settings?.shield && gun.up) {
        const { radius, half } = settings.shield;
        // It brightens for a moment with each bullet it stops.
        const struck = flashStrength(gun.sinceShot, gear.blockMs);
        const ring = ringOf(edge, gear.shieldWidth * (1 + struck), radius);
        marks.arc(x, y, player.aim, half, radius, ring, 0.7 + 0.3 * struck);
        marks.arc(x, y, player.aim, half, radius, light, 0.14 + 0.4 * struck);
      }
      this.sweep(slot, x, y, gun.sweep.angle, moment);
      // A mech of yours across the room cuts as you do, where it aims.
      for (const double of player.strange.doubles) {
        const [atX, atY] = [
          double.prevX + (double.x - double.prevX) * alpha,
          double.prevY + (double.y - double.prevY) * alpha,
        ];
        this.sweep(slot, atX, atY, double.aim, moment);
      }
    }
  }

  /** The arc a blade is cutting from (x, y), and the blade that runs across it. */
  private sweep(slot: GearSlot, x: number, y: number, angle: number, moment: Moment): void {
    const { world, stats, marks, tuning, alpha } = moment;
    const { gear } = tuning;
    const settings = stats.guns[slot];
    const { sweep } = world.player.weapon.guns[slot];
    if (!settings?.sweep || sweep.age === null) return;
    const { edge, light, blade } = this.looks(tuning);
    const { half, ms } = settings.sweep;
    // A charge in it reaches farther, and shows as a wider edge.
    const { radius } = sweepNow(sweep, settings.sweep, settings, stats.guns);
    const edgeWidth = 2 + 7 * sweep.charge;
    const cut = Math.max(1, stepsIn(ms));
    const share = (sweep.age + alpha) / cut;
    const fade = 1 - Math.max(0, share - 1) / (Math.max(1, gear.sweepFadeMs) / Math.max(1, ms));
    if (fade <= 0) return;
    // The whole arc cuts from the first step, so all of it shows; the
    // blade runs across it, from one side with one arm and back with the other.
    const side = slot === 'leftArm' ? -1 : 1;
    const run = side * half * (1 - 2 * Math.min(1, share));
    marks.arc(x, y, angle, half, radius, light, 0.14 * fade);
    marks.arc(x, y, angle, half, radius, ringOf(edge, edgeWidth, radius), 0.8 * fade);
    const trail = half * TRAIL;
    const middle = Math.max(-half + trail, Math.min(half - trail, run + side * trail));
    marks.arc(x, y, angle + middle, trail, radius, light, 0.4 * fade * fade);
    if (share < 1) marks.band(x, y, angle + run, radius, 5, blade, 1);
  }

  private aegis(slot: GearSlot, x: number, y: number, moment: Moment): void {
    const { world, stats, marks, tuning, alpha, time } = moment;
    const { gear } = tuning;
    const { edge, light } = this.looks(tuning);
    const { up, down, broken } = world.player.backs[slot].aegis;
    const settings = stats.backs[slot].aegis;
    if (!settings) return;
    if (up !== null) {
      const left = stepsIn(settings.upMs) - up;
      // It flickers through its last half second, so its end is no surprise.
      const steady = left > 30 || Math.sin(time * 45) > 0 ? 1 : 0.35;
      const radius = gear.aegisRadius * Math.min(1, 0.6 + (up + alpha) / 15);
      marks.onPlane(x, y, radius, ringOf(edge, gear.shieldWidth, radius), 0.9 * steady);
      marks.onPlane(x, y, radius, light, 0.16 * steady);
    } else if (broken && down !== null) {
      const share = (down + alpha) / Math.max(1, stepsIn(gear.breakMs));
      if (share >= 1) return;
      const radius = gear.aegisRadius * (1 + share);
      marks.onPlane(x, y, radius, ringOf(edge, 6 * (1 - share), radius), 1 - share);
    }
  }

  /** The heat a vent lets out: brighter the more there was. */
  private vent(slot: GearSlot, x: number, y: number, moment: Moment): void {
    const { world, stats, marks, tuning, space, alpha } = moment;
    const { age, share: heat } = world.player.backs[slot].vent;
    const settings = stats.backs[slot].vent;
    if (!settings || age === null) return;
    const share = (age + alpha) / Math.max(1, stepsIn(tuning.gear.ventMs));
    if (share >= 1) return;
    const { flame, core, pool } = this.hot(tuning);
    const reach = settings.radius * (1 - (1 - share) ** 2);
    const strength = (0.4 + 0.6 * heat) * (1 - share);
    marks.onPlane(x, y, reach, ringOf(flame, 5 + 9 * (1 - share), reach), strength);
    marks.light(x, y, reach * 1.2, pool, 2 * strength);
    place(at, space, x, y, space.plane * 0.6);
    marks.inAir(at, reach * 0.8, flame, strength * 0.35);
    marks.inAir(at, 26, core, strength * (1 - share));
  }

  /** The flare as heat past the limit burns a pip of your armour away. */
  private burn(x: number, y: number, moment: Moment): void {
    const { world, marks, tuning, space } = moment;
    const left = flashStrength(world.player.armour.sinceBurn, tuning.veil.burnMs);
    if (left <= 0) return;
    const { flame, core, pool } = this.hot(tuning);
    const reach = 60 * (1 - left * left);
    marks.onPlane(x, y, reach, ringOf(flame, 2 + 6 * left, reach), left);
    marks.light(x, y, 90, pool, left);
    place(at, space, x, y, space.plane);
    marks.inAir(at, 34, flame, left * 0.8);
    marks.inAir(at, 16, core, left * left);
  }

  /** A ring closing on each place an echo is about to fire from, and a glow growing in it. */
  private echoes({ world, marks, tuning, alpha }: Moment): void {
    const { echoRadius } = tuning.veil;
    const { edge, light } = this.looks(tuning);
    for (const { muzzle, age, steps } of world.echoes) {
      const share = Math.min(1, (age + alpha) / steps);
      const { x, y, facing, reach } = muzzle;
      const atX = x + Math.cos(facing) * reach;
      const atY = y + Math.sin(facing) * reach;
      const radius = echoRadius * (1 - 0.75 * share);
      marks.onPlane(atX, atY, radius, ringOf(edge, 1.5, radius), 0.25 + 0.6 * share);
      marks.onPlane(atX, atY, radius, light, 0.5 * share * share);
    }
  }

  /** A flame behind each of your bullets that burns out in time, as a missile does. */
  private missiles({ world, marks, tuning, space, alpha }: Moment): void {
    const { playerBullets: store } = world;
    const { count, x, y, prevX, prevY, life, radius } = store;
    const { flame } = this.hot(tuning);
    for (let i = 0; i < count; i++) {
      if (life[i] === Infinity || hasOwnLook(store, i)) continue;
      const dx = x[i] - prevX[i];
      const dy = y[i] - prevY[i];
      const speed = Math.hypot(dx, dy);
      if (speed < 0.01) continue;
      place(at, space, prevX[i] + dx * alpha, prevY[i] + dy * alpha, space.plane);
      way.set(-dx / speed, 0, -depthOf(space, dy) / speed).normalize();
      const flicker = 0.8 + 0.2 * Math.sin(world.tick * 1.9 + i * 2);
      marks.jet(at, way, radius[i] * 6 * flicker, radius[i] * 2.4, flame, 0.9);
    }
  }
}

interface GearLooks {
  readonly edge: MarkLook;
  readonly light: MarkLook;
  readonly blade: MarkLook;
}

const gearLooks = (): ((tuning: Tuning) => GearLooks) =>
  lookMaker(
    ({ bullets }) => bullets.playerColor,
    ({ bullets: { playerColor: colour } }) => ({
      edge: { colour: markColour(colour, 1.5), alpha: 0.9, light: 0.6 },
      light: { colour: markColour(colour, 0.7), alpha: 1, soft: 0.12, light: 0.9 },
      blade: { colour: markColour(colour, 3), alpha: 1, soft: 1, light: 0.8, band: true },
    }),
  );
