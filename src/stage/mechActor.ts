import { Group, Vector3 } from 'three';
import { MECH_SLOTS, Mech, sameMech } from '../models/mech';
import { isDown } from '../sim/armour';
import type { Skin } from '../models/skin';
import { SLOT_NAMES, type SlotName } from '../sim/build';
import { lockLeft } from '../sim/heat';
import { GEAR_SLOTS } from '../sim/slots';
import { isInvulnerable, type Player } from '../sim/player';
import { readyShares } from '../sim/weapon';
import { flashStrength } from './effects';
import type { Moment } from './moment';
import { place } from './space';
import { MODEL_SLOT, wearOf } from './wear';
import { MechBreakup } from './mechBreakup';
import { MechGear } from './mechGear';
import { isDashing, MechGoing } from './mechGoing';
import { MechLights } from './mechLights';
import { stepOf } from './mechMotion';
import type { MechNoise } from './mechNoise';
import { hurtSparks } from './mechShow';
import { coilOf } from './readyMarks';

const from = new Vector3();

/** What the mech shows now, for the browser tests. */
export interface MechReport {
  /** Where it is drawn, in the room. */
  readonly x: number;
  readonly y: number;
  readonly visible: boolean;
  /** Under 1 while it cannot be hit. */
  readonly opacity: number;
  /** How far a hit's flash covers it, from 0 to 1. */
  readonly flash: number;
  /** The slots whose parts are drawn dark. */
  readonly dark: readonly SlotName[];
}

/** Your mech on the stage. It reads the player and shows it; the simulation never sees it. */
export class MechActor {
  readonly root = new Group();
  private mech: Mech | null = null;
  private readonly going = new MechGoing();
  private readonly lights = new MechLights();
  private readonly breakup = new MechBreakup();
  private readonly gear = new MechGear();
  private shadow = false;
  private lastHit: number | null = null;
  /** Where the mech is drawn now, in the room. */
  x = 0;
  y = 0;

  draw(moment: Moment): void {
    const { world, alpha } = moment;
    const { player } = world;
    this.x = player.prevX + (player.x - player.prevX) * alpha;
    this.y = player.prevY + (player.y - player.prevY) * alpha;
    const staged = moment.staging?.mech ?? null;
    if (staged) [this.x, this.y] = [staged.x, staged.y];
    // A mech that is up again is built afresh: its thrown parts are not on it.
    if (player.armour.downFor === null && this.breakup.broken) {
      this.breakup.reset();
      this.mech?.dispose();
      this.mech = null;
    }
    const mech = this.dress(moment);
    this.going.move(mech, moment, { x: this.x, y: this.y, last: stepOf(player) }, staged);
    this.fight(mech, moment);
    this.paint(mech, moment);
    this.gear.draw(mech, this.root, moment);
    this.fall(mech, moment);
  }

  /** Builds the mech again when a part has changed since it was built. */
  private dress(moment: Moment): Mech {
    const { world, mesh } = moment;
    const choice = wearOf(world.player.build, world.content);
    // Shadows come and go with the quality, and each mesh is told of them once.
    const shadow = mesh.shadow !== false;
    if (this.mech && this.shadow === shadow && sameMech(this.mech.choice, choice)) return this.mech;
    this.mech?.dispose();
    // One that is coming apart comes apart again from the new one, as far along as it was.
    this.breakup.reset();
    this.shadow = shadow;
    this.mech = new Mech(choice, mesh);
    this.root.add(this.mech.rig.root);
    this.going.wear(this.mech, moment);
    return this.mech;
  }

  /** Shots, flames and sparks. */
  private fight(mech: Mech, moment: Moment): void {
    const { player } = moment.world;
    const { arms, body, legs, feet, stepX, stepY } = this.going;
    const { x, y } = this;
    arms.draw(mech, moment, x, y, body);
    const hidden = moment.staging?.mech?.hidden === true;
    if (!hidden) legs.draw(mech, moment);
    if (!isDown(player.armour) && !hidden) {
      const dashing = isDashing(moment);
      this.lights.draw(mech, moment, { x, y, speed: feet.speed, stepX, stepY, dashing });
    }
    this.takeHit(player, moment);
  }

  private takeHit(player: Player, { tuning, marks, dt, space }: Moment): void {
    const { sinceHit } = player.armour;
    // The count starts again at each hit, so a smaller one than last time is a new hit.
    const struck = sinceHit !== null && (this.lastHit === null || sinceHit < this.lastHit);
    this.lastHit = sinceHit;
    if (!struck || dt <= 0) return;
    place(from, space, this.x, this.y, space.plane);
    marks.throw(from, hurtSparks(tuning.sparks));
  }

  /**
   * The skins: what is offline, what is hot, the flash of a hit and the shimmer
   * of a dash. The simulation holds those two through a scripted scene, so they
   * are left out of it.
   */
  private paint(mech: Mech, { world, tuning, stats, staging }: Moment): void {
    const { player } = world;
    const flash = staging ? 0 : flashStrength(player.armour.sinceHit, tuning.mech.hitFlashMs);
    const faded = !staging && isInvulnerable(player, stats) ? tuning.mech.invulnerableAlpha : 1;
    const ready = readyShares(player.weapon, stats.guns, lockLeft(player.weapon.heat, stats.heat));
    for (const slot of SLOT_NAMES) {
      const skin = mech.skinOf(MODEL_SLOT[slot]);
      if (!skin) continue;
      const empty = player.build[slot] === null;
      skin.offline = player.armour.offline[slot] || empty ? 1 : 0;
      skin.flash = flash * 0.85;
      skin.setFlashColour(tuning.mech.hitColor, 1.6);
      skin.opacity = faded;
      skin.lights = staging?.mech?.lights ?? 1;
    }
    const legs = mech.skinOf('legs');
    if (legs) legs.glow = staging?.mech?.glow ?? 0;
    // A head nobody fitted is part of the core: only its eye is dark.
    if (player.build.head === null)
      mech.rig.skins.head.offline = player.armour.offline.core ? 1 : 0.6;
    for (const slot of GEAR_SLOTS) {
      if (!stats.guns[slot]) continue;
      const skin = mech.partIn(MODEL_SLOT[slot])?.skin;
      if (!skin) continue;
      // The coil of a slow arm goes dark as it fires, and comes up again.
      const coil = ready[slot] === null ? 0 : coilOf(ready[slot], tuning.readyLook);
      skin.glow = Math.max(coil, this.going.arms.isLit(slot) ? 1 : 0);
    }
  }

  /** A mech that goes down comes apart, and stays gone until the room starts again. */
  private fall(mech: Mech, moment: Moment): void {
    const { world } = moment;
    const { downFor } = world.player.armour;
    const { rig } = mech;
    if (downFor === null) {
      this.going.shade(mech, moment, this.x, this.y);
      rig.root.visible = !moment.staging?.mech?.hidden;
      for (const slot of MECH_SLOTS) mech.skinOf(slot)?.uncut();
      return;
    }
    this.breakup.draw(mech, this.root, moment, this.x, this.y, downFor);
  }

  /** How high over the floor a jump or a lift has it, in pixels. */
  get height(): number {
    return this.going.height;
  }

  /** What can be heard of its legs now. */
  noise(): MechNoise {
    return this.going.legs.noise(this.mech);
  }

  /** The model it is drawn as, once it has been. */
  get shown(): Mech | null {
    return this.mech;
  }

  /** After a scripted scene: wherever that left it, it did not walk from there. If that was `cutShort`, it is set down at once. */
  release(cutShort = false): void {
    this.going.release(cutShort);
  }

  /** Has it at rest when it is next seen, as after a visit to the refit bay. */
  settle(): void {
    this.going.settle();
  }

  /** What it last showed, for the tests. */
  report(): MechReport {
    const { mech, x, y } = this;
    const lit = (slot: SlotName): Skin | null => mech?.skinOf(MODEL_SLOT[slot]) ?? null;
    const core = lit('core');
    return {
      x,
      y,
      visible: mech?.rig.root.visible ?? false,
      opacity: core?.opacity ?? 0,
      flash: core?.flash ?? 0,
      dark: SLOT_NAMES.filter((slot) => lit(slot)?.offline === 1),
    };
  }

  dispose(): void {
    this.mech?.dispose();
    this.gear.dispose();
    this.root.removeFromParent();
  }
}
