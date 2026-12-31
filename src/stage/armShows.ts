import { Vector3 } from 'three';
import type { Mech } from '../models/mech';
import { animateParts } from '../models/motion';
import { placeOutlet } from '../models/part';
import { isDown } from '../sim/armour';
import { GEAR_SLOTS, perSlot, type GearSlot } from '../sim/slots';
import { chargeShares } from '../sim/weapon';
import { closed } from './footwork';
import { markColour, type MarkLook } from './marks';
import type { MechMotion } from './mechMotion';
import { isBare, type Moment } from './moment';
import { depthOf } from './space';
import { hotLooks } from './tone';
import { MODEL_SLOT } from './wear';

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

/** What each of your arms shows as it fires: its kick, the flash at its muzzle and the glow of its charge. */
export class ArmShows {
  private readonly shows = perSlot((): ArmShow => ({ shots: 0, kick: 0, flash: 0 }));
  private readonly looks = hotLooks();
  /** The glow of a charging arm, in the colour it was made for. */
  private charge: { colour: string; look: MarkLook } | null = null;

  /** Lets every kick die away for `dt` seconds. */
  settle(dt: number, kickMs: number): void {
    for (const slot of GEAR_SLOTS) this.shows[slot].kick *= 1 - closed(dt, kickMs / 1000);
  }

  /** How far back an arm is thrown now. */
  kickOf(slot: GearSlot): number {
    return this.shows[slot].kick;
  }

  /** Whether an arm's muzzle is still bright from its last shot. */
  isLit(slot: GearSlot): boolean {
    return this.shows[slot].flash > 0;
  }

  /** Draws them for a moment, on a mech shown at (x, y) whose `body` holds its guns. */
  draw(mech: Mech, moment: Moment, x: number, y: number, body: MechMotion): void {
    const { world, tuning, marks, dt, time, stats, space, staging } = moment;
    const { player } = world;
    const { sparks } = tuning;
    const looks = this.looks(tuning);
    const down = isDown(player.armour);
    const charges = chargeShares(player.weapon, stats.guns);
    for (const slot of GEAR_SLOTS) {
      const show = this.shows[slot];
      const shots = world.tally.armShots[slot];
      if (shots > show.shots && show.shots >= 0 && dt > 0) {
        show.kick = tuning.walk.kick;
        show.flash = sparks.muzzleMs / 1000;
      }
      show.shots = shots;
      const part = mech.partIn(MODEL_SLOT[slot]);
      if (!part) continue;
      const { spin, shotAngle, up } = player.weapon.guns[slot];
      // A saw turns for as long as the trigger is held.
      const saws = up && stats.guns[slot]?.saw != null;
      // A gun that nods about is still while it fires, or it would not point where it does.
      const awake = 1 - body.firmness(slot);
      animateParts(part, time, dt, awake, { fast: show.flash > 0 || spin > 0.4 || saws });
      // A back part in an arm's place has no more to show.
      if (!stats.guns[slot]) continue;
      // A drone that is sent out is not on its shoulder: it is drawn where it is. In a scene all of the mech is on it.
      part.root.visible = !stats.guns[slot]?.auto?.sent || isBare(moment);
      const { recoil } = part.moving;
      if (recoil) recoil.node.position.z = recoil.restPosition.z - show.kick * RECOIL;
      const muzzle = part.muzzles[shots % Math.max(1, part.muzzles.length)];
      if (show.flash > 0 && muzzle && !down) {
        placeOutlet(muzzle, from, way);
        // One that finds its own targets fires where they are, not where you aim.
        if (stats.guns[slot]?.auto) {
          way.set(Math.cos(shotAngle), 0, depthOf(space, Math.sin(shotAngle))).normalize();
        }
        const share = show.flash / (sparks.muzzleMs / 1000);
        const size = sparks.muzzlePx;
        marks.jet(from, way, size, size * 0.42, looks.flame, share);
        marks.inAir(from, size * 0.2, looks.core, share);
        marks.light(x, y, tuning.light.flashRadius, looks.pool, share);
      }
      // A scene holds the charge as it is, and its glow would burn there all the while.
      const charge = charges[slot] * (staging?.home ?? 1);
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
