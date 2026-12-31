import { Group, Vector3 } from 'three';
import type { MeshOptions } from '../models/bake';
import type { Mech } from '../models/mech';
import { Part } from '../models/part';
import { PART_FORMS, type PartId } from '../models/partForms';
import { isDown } from '../sim/armour';
import { isPlaceless, landStep } from '../sim/hands';
import { GEAR_SLOTS, perSlot, type GearSlot } from '../sim/slots';
import { stepsIn } from '../sim/time';
import { ringOf } from './looks';
import type { Moment } from './moment';
import { place, yawOf } from './space';
import { Bursts, yours, type StrangeLooks } from './strangeLooks';
import { MODEL_SLOT } from './wear';

/** What one slot shows: a hand of its own, and the step of its blow when last drawn. */
interface Shown {
  part: Part | null;
  form: PartId | null;
  age: number | null;
}

const at = new Vector3();

/**
 * The hands that are not attached to you. Each is the floating piece of its
 * arm's own model, taken off the mech and drawn larger where the simulation
 * has it: over your shoulder at rest, then up, across the room and down.
 */
export class HandActors {
  readonly root = new Group();
  private readonly shown = perSlot((): Shown => ({ part: null, form: null, age: null }));
  private readonly bursts = new Bursts();
  private shadow: MeshOptions['shadow'];

  draw(mech: Mech | null, moment: Moment, looks: StrangeLooks): void {
    const { world, stats, mesh } = moment;
    if (this.shadow !== mesh.shadow) this.clear();
    this.shadow = mesh.shadow;
    for (const slot of GEAR_SLOTS) {
      const settings = stats.guns[slot]?.hand;
      const worn = mech?.partIn(MODEL_SLOT[slot]) ?? null;
      const form = settings && worn?.moving.float ? this.formIn(mech, slot) : null;
      const shown = this.shown[slot];
      if (shown.form !== form) this.build(shown, form, mesh);
      if (!settings || !shown.part) continue;
      // The mech carries only the cuff.
      if (worn?.moving.float) worn.moving.float.node.visible = false;
      const { armour, strange } = world.player;
      // One fitted in the bay has no place in the room until the bay has closed.
      const there = !isPlaceless(strange.hands[slot]);
      shown.part.root.visible = there && !isDown(armour);
      if (there) this.place(shown, slot, moment, looks);
    }
    this.bursts.draw(moment, looks);
  }

  private formIn(mech: Mech | null, slot: GearSlot): PartId | null {
    if (!mech) return null;
    const { left, right, rack, neck } = mech.choice;
    if (slot === 'leftArm') return left?.form ?? null;
    if (slot === 'rightArm') return right?.form ?? null;
    return (slot === 'head' ? neck : rack) ?? null;
  }

  private build(shown: Shown, form: PartId | null, mesh: MeshOptions): void {
    shown.part?.dispose();
    shown.part = form && new Part(PART_FORMS[form].model, mesh);
    shown.form = form;
    if (!shown.part) return;
    // Only the hand of it.
    for (const child of shown.part.root.children) child.visible = false;
    const { float } = shown.part.moving;
    if (float) {
      float.node.visible = true;
      float.node.position.set(0, 0, 0);
    }
    this.root.add(shown.part.root);
  }

  private place(shown: Shown, slot: GearSlot, moment: Moment, looks: StrangeLooks): void {
    const { world, stats, tuning, space, marks, alpha, time } = moment;
    const { handScale, handHeight, handRise, handLies } = tuning.strangeLook;
    const { stayMs } = tuning.strangeHand;
    const { player } = world;
    const settings = stats.guns[slot]?.hand;
    const part = shown.part;
    if (!settings || !part) return;
    const hand = player.strange.hands[slot];
    const x = hand.prevX + (hand.x - hand.prevX) * alpha;
    const y = hand.prevY + (hand.y - hand.prevY) * alpha;
    const lands = landStep(settings);
    const { age } = hand;
    const flying = age !== null && age < lands;
    const share = flying ? (age + alpha) / lands : 0;
    // Up from where it hung, and down on its target. It lies where it struck for a moment.
    const down = age !== null && age >= lands && age < lands + stepsIn(stayMs);
    const height = down
      ? handLies
      : handHeight + (flying ? Math.sin(share * Math.PI) * handRise - share * 24 : 0);
    if (shown.age !== null && shown.age < lands && age !== null && age >= lands) {
      this.bursts.add(hand.x, hand.y, settings.radius);
    }
    shown.age = age;
    const { root } = part;
    place(root.position, space, x, y, height);
    root.scale.setScalar(tuning.stage.modelScale * handScale);
    // Fingers up as it rises, and down as it comes.
    const tip = down ? 0.15 : flying ? Math.cos(share * Math.PI) * 0.9 - 0.1 : 0.1;
    root.rotation.set(-tip, yawOf(space, player.aim), Math.sin(time * 1.6) * 0.08, 'YXZ');
    part.skin.flash = 0;
    part.skin.glow = flying || down ? 1 : 0.6;
    part.skin.offline = player.armour.offline[slot] ? 1 : 0;
    // Without the Veil's dark finish, which the arm itself has.
    part.skin.setTint(yours(tuning, tuning.strangeLook.handTint));
    marks.onFloor(x, y, 17, looks.dark, 0.5);
    marks.light(x, y, 52, looks.light, 0.45);
    if (!flying) return;
    // Where it comes down, closing as it does.
    const reach = settings.radius * (1.5 - 0.5 * share);
    marks.onPlane(x, y, reach, ringOf(looks.edge, 1.5 + 2 * share, reach), 0.75 * share);
    marks.inAir(at.copy(root.position), 20, looks.fill, 0.5);
  }

  private clear(): void {
    for (const slot of GEAR_SLOTS) {
      const shown = this.shown[slot];
      shown.part?.dispose();
      Object.assign(shown, { part: null, form: null });
    }
  }

  dispose(): void {
    this.clear();
    this.root.removeFromParent();
  }
}
