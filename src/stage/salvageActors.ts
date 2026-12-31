import { Group } from 'three';
import type { PartDef, Point } from '../data/schemas';
import { LoosePart, type LooseChoice } from '../models/loosePart';
import { isVeilTouched } from '../sim/build';
import { salvageInReach, type Salvage } from '../sim/salvage';
import { BLOCK_SCALE } from './blocks';
import { SHADOW } from './fightMarks';
import { STAND_HEIGHT } from './fixtureForms';
import { closed } from './footwork';
import type { Moment } from './moment';
import { drawColumn, drawRing, ringLooks, type Tier } from './salvageRings';
import { place } from './space';
import { JETS_OF, UNDER_OF } from './wear';
import { stepsIn } from '../sim/time';

/** Turns each part a little more than the last, so the floor looks strewn rather than lined up. */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** What a part looks like off its mech. */
export const looseOf = (part: PartDef): LooseChoice => ({
  ...shapeOf(part),
  veiled: isVeilTouched(part),
});

function shapeOf(part: PartDef): LooseChoice {
  switch (part.slot) {
    case 'arm':
    case 'back':
      return { form: part.model.form };
    case 'legs': {
      const { gait, frame, dress } = part.model;
      const under = UNDER_OF[gait];
      return under ? { under } : { piece: 'legs', frame, jets: JETS_OF[gait], dress };
    }
    case 'head':
      if ('form' in part.model) return { form: part.model.form };
      return { piece: 'head', frame: part.model.frame, dress: part.model.dress };
    case 'core':
      return { piece: 'core', frame: part.model.frame, dress: part.model.dress };
  }
}

/** One part on the floor, as shown. */
interface Lying {
  /** Made again when the shadows come or go, and nothing else about it changes then. */
  loose: LoosePart;
  readonly partId: string;
  readonly tier: Tier;
  /** How awake it is, from 0 to 1: it lifts and lights up as you come near. */
  near: number;
  /** How far it has turned by itself, in radians. */
  spin: number;
  /** The step it arrived in, if it came while you watched: it flies from the wreck to its place. Null if it was there already. */
  born: number | null;
  /** Where the wreck it is thrown from stood. */
  readonly from: Point;
}

/**
 * The parts on the floor. Each lies tilted in a ring whose form shows its
 * tier, turning slowly, its panels lit so that it shows on the dark floor.
 * The one E would take rises and turns faster, and its ring is strong. One
 * dropped while offline stays dark. A part that arrives while you watch is
 * thrown out of its wreck. The simulation puts it straight in its place, so
 * this is only a picture: most lie where the enemy stood and just hop, but a
 * boss's fly from its middle to the places round it.
 */
export class SalvageActors {
  readonly root = new Group();
  private readonly lying = new Map<number, Lying>();
  private shadow: boolean | null = null;
  private readonly looks = ringLooks();
  /** The room last drawn, and the id from which a part is new to it: those before it were there when you came in. */
  private room: number | null | undefined;
  private fresh = 0;
  /** Where the boss that is coming apart stands, and until its parts have come. */
  private fell: Point | null = null;

  /** How many parts it shows. */
  get size(): number {
    return this.lying.size;
  }

  draw(moment: Moment): void {
    const { world, tuning, marks, space, dt, time, alpha } = moment;
    const { salvage: look, stage } = tuning;
    const { floor, player } = world;
    // Shadows come and go with the quality, and each mesh is told of them once.
    const shadow = moment.mesh.shadow !== false;
    const again = shadow !== this.shadow;
    this.shadow = shadow;
    this.arrivals(moment);
    for (const [id, shown] of this.lying) {
      // Every run counts its parts from 0, so in another the same id may be another part.
      const lies = floor.items.some((item) => item.id === id && item.partId === shown.partId);
      if (lies && !again) continue;
      shown.loose.dispose();
      const part = lies && world.content.parts.get(shown.partId);
      if (part) shown.loose = this.model(part, moment);
      else this.lying.delete(id);
    }
    const near = salvageInReach(floor, player, look.reach);
    const looks = this.looks(look.color, look.ringWidth / look.ringRadius);
    const flight = Math.max(1, stepsIn(look.throwMs));
    for (const item of floor.items) {
      const shown = this.lying.get(item.id) ?? this.lay(item, moment);
      if (!shown) continue;
      const { loose, from } = shown;
      // One on a stand is always half awake, and turns for you to see.
      const rest = item.offer ? 0.45 : 0;
      shown.near += ((item === near ? 1 : rest) - shown.near) * closed(dt, 0.09);
      const awake = shown.near;
      shown.spin += (look.turn + (look.reachTurn - look.turn) * awake) * dt;
      // Only a salvage bay has stands: an elite room's offers lie on the floor like any part.
      const stand = item.offer === true && world.room.bay !== undefined;
      // Long parts are drawn smaller, so that a rifle and a head take up like room.
      const size = stand ? look.standScale : look.scale;
      const fit = stand ? look.standFit : look.fit;
      const scale = Math.min(stage.modelScale * size, (look.ringRadius * fit) / loose.size);
      const { root, skin } = loose;
      root.scale.setScalar(scale);
      // 0 while it is thrown, rising to 1 as it lands.
      const flown =
        shown.born === null ? 1 : Math.min(1, (world.tick - shown.born + alpha) / flight);
      const left = 1 - flown;
      const angle = item.id * GOLDEN_ANGLE;
      const x = item.x + (from.x - item.x) * left;
      const y = item.y + (from.y - item.y) * left;
      const height =
        loose.size * scale * 0.3 +
        6 +
        awake * (10 + 2 * Math.sin(time * 3)) +
        (stand ? STAND_HEIGHT * BLOCK_SCALE : 0) +
        look.throwHeight * 4 * flown * left;
      place(root.position, space, x, y, height);
      root.rotation.set(
        0.5 * (1 - awake) + left * 5,
        angle + shown.spin + left * 7,
        0.35 * (1 - awake) - left * 3,
      );
      skin.offline = item.offline ? 1 : 0;
      skin.selected = item.offline ? 0 : 0.55 + 0.45 * awake;
      loose.animate(time, dt, awake);
      marks.onFloor(
        x,
        y,
        look.ringRadius * 1.15 * (stand ? 1 : look.looseRing),
        SHADOW,
        0.8 * (0.4 + 0.6 * flown),
      );
      // A part on a stand has a plinth with its own lit rim: it keeps the plain ring.
      const strength = (look.ringAlpha + (look.reachAlpha - look.ringAlpha) * awake) * flown;
      const tier = stand ? 'civil' : shown.tier;
      const ringed = look.ringRadius * (stand ? 1 : look.looseRing);
      drawRing(marks, tier, item, ringed, looks, strength, angle, time, look);
      drawColumn(marks, tier, space, item, ringed, looks, flown, look);
    }
    this.fell = world.run?.fall ?? null;
  }

  /** Notes the room, and which parts were on its floor when you came into it. */
  private arrivals({ world }: Moment): void {
    const { floor, run } = world;
    const room = run ? run.roomId : null;
    // A new run counts its parts from 0 again.
    if (room !== this.room || floor.nextId < this.fresh) this.fresh = floor.nextId;
    this.room = room;
  }

  private lay(item: Salvage, moment: Moment): Lying | null {
    const { world } = moment;
    const part = world.content.parts.get(item.partId);
    if (!part) return null;
    const born = item.id >= this.fresh && !item.offer ? world.tick : null;
    const shown: Lying = {
      loose: this.model(part, moment),
      partId: item.partId,
      tier: part.tier,
      near: 0,
      spin: 0,
      born,
      from: this.fell ?? item,
    };
    this.lying.set(item.id, shown);
    return shown;
  }

  private model(part: PartDef, { mesh }: Moment): LoosePart {
    const loose = new LoosePart(looseOf(part), mesh);
    this.root.add(loose.root);
    return loose;
  }

  dispose(): void {
    for (const { loose } of this.lying.values()) loose.dispose();
    this.lying.clear();
    this.root.removeFromParent();
  }
}
