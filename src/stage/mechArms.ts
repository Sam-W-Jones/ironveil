import { Vector3 } from 'three';
import type { Mech } from '../models/mech';
import { animateParts, SIDES, type Side } from '../models/motion';
import { placeOutlet } from '../models/part';
import { isDown } from '../sim/armour';
import { chargeShares, type ArmSlot } from '../sim/weapon';
import { closed } from './footwork';
import { markColour, type MarkLook } from './marks';
import { swingOf } from './mechShow';
import type { Moment } from './moment';
import type { MechMotion } from './mechMotion';
import { depthOf } from './space';
import { hotLooks } from './tone';

export const ARM_OF: Readonly<Record<Side, ArmSlot>> = { left: 'leftArm', right: 'rightArm' };
/** How far a gun's sliding piece goes back, for each unit the arm does. */
const RECOIL = 0.35;

const from = new Vector3();
const way = new Vector3();

/** What one arm is doing for show. */
interface ArmShow {
  /** Volleys it had fired when last seen. */
  shots: number;
  kick: number;
  /** Seconds left of the muzzle's flash. */
  flash: number;
}

/** What your mech's two arms show: how they are held, and what comes out of them. */
export class MechArms {
  private readonly arms: Record<Side, ArmShow> = {
    left: { shots: 0, kick: 0, flash: 0 },
    right: { shots: 0, kick: 0, flash: 0 },
  };
  private readonly looks = hotLooks();
  /** The glow of a charging arm, in the colour it was made for. */
  private charge: { colour: string; look: MarkLook } | null = null;

  flashing(side: Side): boolean {
    return this.arms[side].flash > 0;
  }

  /** Holds each arm at what you aim at, kicked back by its shots. */
  pose(mech: Mech, { world, tuning, dt, stats, staging }: Moment): void {
    const { guns } = world.player.weapon;
    const { walk } = tuning;
    for (const side of SIDES) {
      const arm = this.arms[side];
      const motion = mech.rig.motion.arms[side];
      arm.kick *= 1 - closed(dt, walk.kickMs / 1000);
      motion.kick = arm.kick;
      motion.aim = mech.holds(side) ? (staging?.mech?.act[`${side}Arm`].aim ?? 1) : 0;
      const gun = guns[ARM_OF[side]];
      motion.guard += ((gun.up ? 1 : 0) - motion.guard) * closed(dt, 0.05);
      motion.swing = swingOf(gun.sweep.age, stats.guns[ARM_OF[side]]?.sweep?.ms);
    }
  }

  /** The flash of each shot, and the glow of a charge, for a mech at (x, y) in the room whose `body` holds its guns. */
  fire(mech: Mech, moment: Moment, x: number, y: number, body: MechMotion): void {
    const { world, tuning, marks, dt, time, stats, space, staging } = moment;
    const { player } = world;
    const { sparks } = tuning;
    const looks = this.looks(tuning);
    const down = isDown(player.armour);
    const charges = chargeShares(player.weapon, stats.guns);
    for (const side of SIDES) {
      const show = this.arms[side];
      const shots = world.tally.armShots[ARM_OF[side]];
      if (shots > show.shots && show.shots >= 0 && dt > 0) {
        show.kick = tuning.walk.kick;
        show.flash = sparks.muzzleMs / 1000;
      }
      show.shots = shots;
      const part = mech.parts[side];
      if (!part) continue;
      const { spin, shotAngle } = player.weapon.guns[ARM_OF[side]];
      // A gun that nods about is still while it fires, or it would not point where it does.
      const awake = 1 - body.firmness(side);
      animateParts(part, time, dt, awake, { fast: show.flash > 0 || spin > 0.4 });
      const { recoil } = part.moving;
      if (recoil) recoil.node.position.z = recoil.restPosition.z - show.kick * RECOIL;
      const muzzle = part.muzzles[shots % Math.max(1, part.muzzles.length)];
      if (show.flash > 0 && muzzle && !down) {
        placeOutlet(muzzle, from, way);
        // One that finds its own targets fires where they are, not where you aim.
        if (stats.guns[ARM_OF[side]]?.auto) {
          way.set(Math.cos(shotAngle), 0, depthOf(space, Math.sin(shotAngle))).normalize();
        }
        const share = show.flash / (sparks.muzzleMs / 1000);
        const size = sparks.muzzlePx;
        marks.jet(from, way, size, size * 0.42, looks.flame, share);
        marks.inAir(from, size * 0.2, looks.core, share);
        marks.light(x, y, tuning.light.flashRadius, looks.pool, share);
      }
      // A scene holds the charge as it is, and its glow would burn there all the while.
      const charge = charges[ARM_OF[side]] * (staging?.home ?? 1);
      if (charge > 0 && muzzle && !down) {
        placeOutlet(muzzle, from, way);
        const flicker = 0.9 + 0.1 * Math.sin(time * 40);
        const { chargeRadius, chargeColor } = tuning.mech;
        marks.inAir(from, chargeRadius * charge * flicker, this.chargeLook(chargeColor), 0.9);
      }
      show.flash = Math.max(0, show.flash - dt);
    }
  }

  private chargeLook(colour: string): MarkLook {
    if (this.charge?.colour !== colour) {
      const look = { colour: markColour(colour, 2.6), alpha: 1, soft: 1, light: 1 };
      this.charge = { colour, look };
    }
    return this.charge.look;
  }
}
