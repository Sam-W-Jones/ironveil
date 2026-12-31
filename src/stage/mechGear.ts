import { Group, Vector3 } from 'three';
import type { Mech } from '../models/mech';
import { Part } from '../models/part';
import { PART_FORMS, type PartId } from '../models/partForms';
import { fillOf } from '../sim/bank';
import { dronesOf, screenNow } from '../sim/cradle';
import { discIn } from '../sim/discus';
import { heatShare } from '../sim/heat';
import { GEAR_SLOTS, perSlot, type GearSlot } from '../sim/slots';
import { stepsIn } from '../sim/time';
import { backAs, headAs } from '../sim/worn';
import { closed } from './footwork';
import type { Moment } from './moment';
import { place } from './space';
import { MODEL_SLOT } from './wear';

const at = new Vector3();

/** How long the last of a lift is, in steps, in which the mech comes down. */
const DESCENT = 9;
/** How fast the mech goes up and down, and a drone out and back, in seconds. */
const LIFT_TIME = 0.06;
const DRONE_TIME = 0.09;

/**
 * What the heads and back parts of Phase 12 do to the mech itself: they lift
 * it, send its drones ahead of it or away, throw its shield, and light up.
 */
export class MechGear {
  /** The shield while it flies. It is nowhere else. */
  private readonly thrown = new Group();
  private flying: { readonly form: PartId; readonly part: Part } | null = null;
  /** How high the mech is drawn over the floor, in pixels. */
  height = 0;
  /** How far each drone is on its way to its place ahead of you, from 0 to 1. */
  private readonly out = perSlot(() => 0) as Record<GearSlot, number>;

  /** Follows a lift: up at once, and down in its last steps. */
  rise({ world, stats, tuning, dt }: Moment): number {
    let up = false;
    for (const slot of GEAR_SLOTS) {
      const { lift } = world.player.backs[slot].gear;
      const updraft = backAs(stats, slot, 'jets')?.updraft;
      if (lift === null || !updraft) continue;
      const left = stepsIn(updraft.ms) - lift;
      // Over something it cannot land on, it goes on past its time.
      up ||= left > DESCENT || left <= 0;
    }
    const wanted = up ? tuning.together.liftPx : 0;
    this.height += (wanted - this.height) * closed(dt, LIFT_TIME);
    return this.height;
  }

  /** Draws it all on a mech that has been posed and painted, and stands in `root`. */
  draw(mech: Mech, root: Group, moment: Moment): void {
    const { world, stats } = moment;
    const { player } = world;
    const screen = screenNow(world, stats);
    let nth = 0;
    for (const slot of GEAR_SLOTS) {
      const part = mech.partIn(MODEL_SLOT[slot]);
      if (!part) continue;
      part.root.visible = player.gear.disc !== slot;
      if (stats.guns[slot]?.family !== 'drone' || !stats.guns[slot]?.auto) continue;
      this.drone(slot, part, screen?.spots[nth] ?? null, moment);
      nth += 1;
    }
    this.shield(mech, root, moment);
    this.light(mech, moment);
  }

  /** A drone ahead of you, at rest over its part, or not there. */
  private drone(
    slot: GearSlot,
    part: Part,
    spot: { readonly x: number; readonly y: number } | null,
    { world, stats, space, dt }: Moment,
  ): void {
    const { float } = part.moving;
    if (!float?.node.parent) return;
    const away = GEAR_SLOTS.some((each) => world.player.backs[each].gear.away !== null);
    float.node.visible = !away || dronesOf(stats) === 0;
    this.out[slot] += ((spot ? 1 : 0) - this.out[slot]) * closed(dt, DRONE_TIME);
    if (!spot || this.out[slot] < 0.01) return;
    place(at, space, spot.x, spot.y, space.plane);
    float.node.parent.updateWorldMatrix(true, false);
    float.node.parent.worldToLocal(at);
    float.node.position.lerp(at, this.out[slot]);
  }

  /** The thrown shield, flat and turning, where its bullet is. */
  private shield(mech: Mech, root: Group, moment: Moment): void {
    const { world, space, tuning, alpha, time, mesh } = moment;
    const { disc } = world.player.gear;
    const i = discIn(world);
    if (i < 0) {
      this.thrown.removeFromParent();
      return;
    }
    root.add(this.thrown);
    const worn = disc === 'leftArm' ? mech.choice.left : mech.choice.right;
    const form = worn?.form ?? 'bulwark-shield';
    if (this.flying?.form !== form) {
      this.flying?.part.dispose();
      const part = new Part(PART_FORMS[form].model, mesh);
      this.thrown.add(part.root);
      this.flying = { form, part };
    }
    const { x, y, prevX, prevY } = world.playerBullets;
    const atX = prevX[i] + (x[i] - prevX[i]) * alpha;
    const atY = prevY[i] + (y[i] - prevY[i]) * alpha;
    place(this.thrown.position, space, atX, atY, space.plane);
    this.thrown.scale.setScalar(tuning.stage.modelScale);
    // Its face is along x: laid flat first, and then turned.
    this.thrown.rotation.set(0, time * 20, Math.PI / 2, 'YXZ');
    this.flying.part.skin.glow = 1;
  }

  /** The lights of the parts themselves. */
  private light(mech: Mech, { world, stats }: Moment): void {
    const { player } = world;
    const head = mech.partIn('head');
    if (head && headAs(stats, 'pyrometer')) {
      head.skin.glow = heatShare(player.weapon.heat, stats.heat);
      head.skin.heat = head.skin.glow;
    } else if (head && headAs(stats, 'laser')) {
      head.skin.glow = 1;
    }
    for (const slot of GEAR_SLOTS) {
      const bank = backAs(stats, slot, 'bank');
      const part = mech.partIn(MODEL_SLOT[slot]);
      if (part && bank) part.skin.glow = fillOf(world, slot, bank);
      else if (part && backAs(stats, slot, 'feed')) part.skin.glow = 0.6;
    }
  }

  dispose(): void {
    this.flying?.part.dispose();
    this.thrown.removeFromParent();
  }
}
