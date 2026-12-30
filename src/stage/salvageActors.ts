import { Group } from 'three';
import type { PartDef } from '../data/schemas';
import { LoosePart, type LooseChoice } from '../models/loosePart';
import { animateParts } from '../models/motion';
import { isVeilTouched } from '../sim/build';
import { salvageInReach } from '../sim/salvage';
import { BLOCK_SCALE } from './blocks';
import { SHADOW } from './fightMarks';
import { STAND_HEIGHT } from './fixtureForms';
import { closed } from './footwork';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';
import { place } from './space';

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
    case 'legs':
      if (part.model.gait === 'quad') return { four: true };
      return { piece: 'legs', frame: part.model.frame };
    case 'core':
    case 'head':
      return { piece: part.slot, frame: part.model.frame };
  }
}

/** One part on the floor, as shown. */
interface Lying {
  readonly loose: LoosePart;
  readonly partId: string;
  /** How awake it is, from 0 to 1: it lifts and lights up as you come near. */
  near: number;
}

/**
 * The parts on the floor. Each lies tilted in a faint ring, its panels lit
 * so that it shows on the dark floor. The one E would take rises and turns,
 * and its ring is strong. One dropped while offline stays dark.
 */
export class SalvageActors {
  readonly root = new Group();
  private readonly lying = new Map<number, Lying>();
  private shadow: boolean | null = null;
  private ring: { key: string; look: MarkLook } | null = null;

  /** How many parts it shows. */
  get size(): number {
    return this.lying.size;
  }

  draw(moment: Moment): void {
    const { world, tuning, marks, space, dt, time } = moment;
    const { salvage: look, stage } = tuning;
    const { floor, player } = world;
    // Shadows come and go with the quality, and each mesh is told of them once.
    const shadow = moment.mesh.shadow !== false;
    const again = shadow !== this.shadow;
    this.shadow = shadow;
    for (const [id, { loose, partId }] of this.lying) {
      // Every run counts its parts from 0, so in another the same id may be another part.
      const lies = floor.items.some((item) => item.id === id && item.partId === partId);
      if (lies && !again) continue;
      loose.dispose();
      this.lying.delete(id);
    }
    const near = salvageInReach(floor, player, look.reach);
    const ring = this.ringLook(look.color, look.ringWidth / look.ringRadius);
    for (const item of floor.items) {
      const shown = this.lying.get(item.id) ?? this.lay(item.id, item.partId, moment);
      if (!shown) continue;
      const { loose } = shown;
      // One on a stand is always half awake, and turns for you to see.
      const rest = item.offer ? 0.45 : 0;
      shown.near += ((item === near ? 1 : rest) - shown.near) * closed(dt, 0.09);
      const awake = shown.near;
      // Long parts are drawn smaller, so that a rifle and a head take up like room.
      const scale = Math.min(stage.modelScale * look.scale, (look.ringRadius * 1.9) / loose.size);
      const { root, skin } = loose;
      root.scale.setScalar(scale);
      const height =
        loose.size * scale * 0.3 +
        6 +
        awake * (10 + 2 * Math.sin(time * 3)) +
        (item.offer ? STAND_HEIGHT * BLOCK_SCALE : 0);
      place(root.position, space, item.x, item.y, height);
      root.rotation.set(
        0.5 * (1 - awake),
        item.id * GOLDEN_ANGLE + time * 1.4 * awake,
        0.35 * (1 - awake),
      );
      skin.offline = item.offline ? 1 : 0;
      skin.selected = item.offline ? 0 : 0.55 + 0.45 * awake;
      if (loose.part) animateParts(loose.part, time, dt, awake);
      marks.onFloor(item.x, item.y, look.ringRadius * 1.15, SHADOW, 0.8);
      const strength = look.ringAlpha + (look.reachAlpha - look.ringAlpha) * awake;
      marks.onFloor(item.x, item.y, look.ringRadius, ring, strength);
    }
  }

  private lay(id: number, partId: string, { world, mesh }: Moment): Lying | null {
    const part = world.content.parts.get(partId);
    if (!part) return null;
    const loose = new LoosePart(looseOf(part), mesh);
    this.root.add(loose.root);
    const shown: Lying = { loose, partId, near: 0 };
    this.lying.set(id, shown);
    return shown;
  }

  private ringLook(colour: string, width: number): MarkLook {
    const key = `${colour} ${width}`;
    if (this.ring?.key !== key) {
      const look = {
        colour: markColour(colour, 1.4),
        alpha: 1,
        soft: 0.6,
        hole: Math.max(0.01, 1 - width * 1.6),
        light: 0.5,
      };
      this.ring = { key, look };
    }
    return this.ring.look;
  }

  dispose(): void {
    for (const { loose } of this.lying.values()) loose.dispose();
    this.lying.clear();
    this.root.removeFromParent();
  }
}
