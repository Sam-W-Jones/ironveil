import { Group } from 'three';
import { LoosePart } from '../models/loosePart';
import { animateParts } from '../models/motion';
import { looseDrones } from '../sim/drones';
import { GEAR_SLOTS, type GearSlot } from '../sim/slots';
import { SHADOW } from './fightMarks';
import { lookMaker, ringOf } from './looks';
import { markColour } from './marks';
import type { Moment } from './moment';
import { place } from './space';
import { looseOf } from './salvageActors';

/**
 * The drones that are not on a shoulder: the second of a pair, hovering across
 * the mech, and one sent out, which flies where you aim. Each is the drone's own
 * model, bobbing a little and turned to the way it last fired, with a ring of
 * your bullets' colour on the floor under it so that it is plainly yours.
 */
export class DroneActors {
  readonly root = new Group();
  private readonly shown = new Map<GearSlot, { loose: LoosePart; form: string }>();
  private readonly looks = lookMaker(
    ({ bullets }) => bullets.playerColor,
    ({ bullets: { playerColor: colour } }) => ({
      edge: { colour: markColour(colour, 1.6), alpha: 0.9, light: 0.6 },
    }),
  );

  draw(moment: Moment): void {
    const { world, stats, tuning, marks, space, time, dt } = moment;
    const { gear, stage } = tuning;
    const there = looseDrones(world, stats);
    const { edge } = this.looks(tuning);
    for (const slot of GEAR_SLOTS) {
      const drone = there.find((found) => found.slot === slot);
      const part = world.content.parts.get(world.player.build[slot] ?? '');
      const own = this.shown.get(slot);
      if (!drone || !part) {
        if (own) {
          own.loose.dispose();
          this.shown.delete(slot);
        }
        continue;
      }
      const form = looseOf(part);
      const key = JSON.stringify(form);
      let { loose } = own ?? {};
      if (!loose || own?.form !== key) {
        own?.loose.dispose();
        loose = new LoosePart(form, moment.mesh);
        this.root.add(loose.root);
        this.shown.set(slot, { loose, form: key });
      }
      const scale = (stage.modelScale * gear.droneScale * 6) / loose.size;
      const bob = Math.sin(time * 3 + slot.length) * 2.5;
      loose.root.scale.setScalar(scale);
      place(loose.root.position, space, drone.x, drone.y, gear.droneHeight + bob);
      loose.root.rotation.y = -world.player.weapon.guns[slot].shotAngle;
      // Its lamps are your bullets' colour, since orange ones are what enemy drones have.
      loose.skin.setOwnLight(tuning.bullets.playerColor, 1.6);
      loose.skin.selected = 0.4;
      if (loose.part) animateParts(loose.part, time, dt, 1);
      marks.onFloor(drone.x, drone.y, 15, SHADOW, 0.8);
      marks.onFloor(drone.x, drone.y, 12, ringOf(edge, 1.5, 12), 0.8);
    }
  }

  dispose(): void {
    for (const { loose } of this.shown.values()) loose.dispose();
    this.shown.clear();
    this.root.removeFromParent();
  }
}
