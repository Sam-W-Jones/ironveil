import { Group, Vector3 } from 'three';
import { MECH_SLOTS, Mech, sameMech } from '../models/mech';
import { animateParts, SIDES, type Side } from '../models/motion';
import { placeOutlet } from '../models/part';
import { isDown } from '../sim/armour';
import type { Skin } from '../models/skin';
import { SLOT_NAMES, type SlotName } from '../sim/build';
import { isInvulnerable, type Player } from '../sim/player';
import { stepsIn } from '../sim/time';
import { chargeShares, type ArmSlot } from '../sim/weapon';
import { flashStrength } from './effects';
import { closed, Footwork } from './footwork';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';
import { depthOf, place } from './space';
import { hotLooks } from './tone';
import { MODEL_SLOT, wearOf } from './wear';
import { MechBreakup } from './mechBreakup';
import { MechLegs } from './mechLegs';
import { MechLights } from './mechLights';
import { MechMotion } from './mechMotion';
import type { MechNoise } from './mechNoise';
import { hurtSparks, swingOf } from './mechShow';

const ARM_OF: Readonly<Record<Side, ArmSlot>> = { left: 'leftArm', right: 'rightArm' };
const RADIANS = Math.PI / 180;
/** A jump further than this in one frame is a new place, not a step. */
const TELEPORT = 80;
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
  private readonly feet = new Footwork(Math.PI);
  private readonly legs = new MechLegs();
  /** The rest of its body: how it throws itself about. */
  private readonly body = new MechMotion();
  private readonly arms: Record<Side, ArmShow> = {
    left: { shots: 0, kick: 0, flash: 0 },
    right: { shots: 0, kick: 0, flash: 0 },
  };
  private readonly looks = hotLooks();
  private readonly lights = new MechLights();
  private readonly breakup = new MechBreakup();
  /** The glow of a charging arm, in the colour it was made for. */
  private charge: { colour: string; look: MarkLook } | null = null;
  private shadow = false;
  private lastX = Number.NaN;
  /** How far it moved in the last moment that moved it, for the flames behind it. */
  private stepX = 0;
  private stepY = 0;
  private lastY = Number.NaN;
  private lastHit: number | null = null;
  /** Where the mech is drawn now, in the room. */
  x = 0;
  y = 0;

  draw(moment: Moment): void {
    const { world, alpha } = moment;
    const { player } = world;
    this.x = player.prevX + (player.x - player.prevX) * alpha;
    this.y = player.prevY + (player.y - player.prevY) * alpha;
    // A mech that is up again is built afresh: its thrown parts are not on it.
    if (player.armour.downFor === null && this.breakup.broken) {
      this.breakup.reset();
      this.mech?.dispose();
      this.mech = null;
    }
    const mech = this.dress(moment);
    this.move(mech, moment);
    this.fight(mech, moment);
    this.paint(mech, moment);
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
    // One built behind the refit bay stands there, and lifts off when that closes.
    this.legs.settle(this.mech, !world.refit, moment);
    this.body.wear(this.mech, world.refit !== null);
    return this.mech;
  }

  /** Stands it where it is, with its legs walking under it and its torso toward the aim. */
  private move(mech: Mech, moment: Moment): void {
    const { world, tuning, space, dt, time, stats } = moment;
    const { player } = world;
    const { walk } = tuning;
    // Anything but a pair of legs is on the floor.
    const flies = mech.under === null;
    const turnMs = this.legs.turnMs(mech, tuning);
    const scale = tuning.stage.modelScale;
    let dx = this.x - this.lastX;
    let dy = this.y - this.lastY;
    // Also when it has never been drawn, since NaN is not under any limit.
    if (!(Math.hypot(dx, dy) < TELEPORT)) {
      dx = dy = 0;
      this.body.letGo();
    }
    this.lastX = this.x;
    this.lastY = this.y;
    if (dt > 0) {
      this.stepX = dx;
      this.stepY = dy;
    }
    const { rig } = mech;
    const { motion } = rig;
    const dashing = this.dashing(player, stats.dash.durationMs);
    const lean = (dashing ? walk.dashLeanDeg : walk.leanDeg) * RADIANS;
    // A dash is several times faster than a walk, and its lean is given outright.
    const usual = dashing
      ? 40 / Math.max(1, stats.dash.distance / (stats.dash.durationMs / 1000) / scale)
      : 1;
    // The chest comes round to the aim first, and the legs after the chest.
    this.body.step(mech, moment);
    this.feet.step(
      motion,
      dx / scale,
      depthOf(space, dy) / scale,
      this.body.faces,
      dt,
      (direction) => rig.longestStride(direction),
      {
        cadence: walk.cadence,
        turnTime: turnMs / 1000,
        lean: lean * usual,
        leanTime: walk.leanMs / 1000,
        flies,
      },
    );
    const pace = dt > 0 ? 1 / scale / dt : 0;
    const going = {
      vx: dx * pace,
      vz: depthOf(space, dy) * pace,
      yaw: this.feet.yaw,
      dashing,
      up: !world.refit && !isDown(player.armour),
      out: player.armour.offline.legs,
    };
    this.legs.flare(this.body.brakeX, this.body.brakeZ);
    this.legs.step(mech, going, moment);
    motion.squat += ((dashing && !flies ? 0.35 : 0) - motion.squat) * closed(dt, 0.06);
    for (const side of SIDES) {
      const arm = this.arms[side];
      arm.kick *= 1 - closed(dt, walk.kickMs / 1000);
      motion.arms[side].kick = arm.kick;
      motion.arms[side].aim = mech.holds(side) ? 1 : 0;
      const gun = player.weapon.guns[ARM_OF[side]];
      motion.arms[side].guard += ((gun.up ? 1 : 0) - motion.arms[side].guard) * closed(dt, 0.05);
      motion.arms[side].swing = swingOf(gun.sweep.age, stats.guns[ARM_OF[side]]?.sweep?.ms);
    }
    rig.root.scale.setScalar(scale);
    rig.root.rotation.y = this.feet.yaw;
    this.body.write(mech, this.feet.yaw, moment);
    place(rig.root.position, space, this.x, this.legs.footing(mech, moment, this.y), 0);
    const depth = depthOf(space, this.y) / scale;
    this.body.hold(mech, this.x, this.y, moment);
    mech.pose(time, dt, { x: this.x / scale, z: depth, yaw: this.feet.yaw });
  }

  /** Shots, flames and sparks. */
  private fight(mech: Mech, moment: Moment): void {
    const { world, tuning, marks, dt, time, stats, space } = moment;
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
      const awake = 1 - this.body.firmness(side);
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
        marks.light(this.x, this.y, tuning.light.flashRadius, looks.pool, share);
      }
      const charge = charges[ARM_OF[side]];
      if (charge > 0 && muzzle && !down) {
        placeOutlet(muzzle, from, way);
        const flicker = 0.9 + 0.1 * Math.sin(time * 40);
        const { chargeRadius, chargeColor } = tuning.mech;
        marks.inAir(from, chargeRadius * charge * flicker, this.chargeLook(chargeColor), 0.9);
      }
      show.flash = Math.max(0, show.flash - dt);
    }
    if (mech.parts.back) animateParts(mech.parts.back, time, dt, 1);
    this.legs.draw(mech, moment);
    if (!down) {
      const dashing = this.dashing(player, stats.dash.durationMs);
      const { feet, stepX, stepY } = this;
      this.lights.draw(mech, moment, {
        x: this.x,
        y: this.y,
        speed: feet.speed,
        stepX,
        stepY,
        dashing,
      });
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

  /** The skins: what is offline, what is hot, the flash of a hit and the shimmer of a dash. */
  private paint(mech: Mech, { world, tuning, stats }: Moment): void {
    const { player } = world;
    const flash = flashStrength(player.armour.sinceHit, tuning.mech.hitFlashMs);
    const faded = isInvulnerable(player, stats) ? tuning.mech.invulnerableAlpha : 1;
    const charge = chargeShares(player.weapon, stats.guns);
    for (const slot of SLOT_NAMES) {
      const skin = mech.skinOf(MODEL_SLOT[slot]);
      if (!skin) continue;
      const empty = player.build[slot] === null;
      skin.offline = player.armour.offline[slot] || empty ? 1 : 0;
      skin.flash = flash * 0.85;
      skin.setFlashColour(tuning.mech.hitColor, 1.6);
      skin.opacity = faded;
    }
    // A head nobody fitted is part of the core: only its eye is dark.
    if (player.build.head === null)
      mech.rig.skins.head.offline = player.armour.offline.core ? 1 : 0.6;
    for (const side of SIDES) {
      const skin = mech.parts[side]?.skin;
      if (skin) skin.glow = Math.max(charge[ARM_OF[side]], this.arms[side].flash > 0 ? 1 : 0);
    }
  }

  /** A mech that goes down comes apart, and stays gone until the room starts again. */
  private fall(mech: Mech, moment: Moment): void {
    const { world } = moment;
    const { downFor } = world.player.armour;
    const { rig } = mech;
    if (downFor === null) {
      this.legs.shade(mech, moment, this.x, this.y);
      rig.root.visible = true;
      for (const slot of MECH_SLOTS) mech.skinOf(slot)?.uncut();
      return;
    }
    this.breakup.draw(mech, this.root, moment, this.x, this.y, downFor);
  }

  private chargeLook(colour: string): MarkLook {
    if (this.charge?.colour !== colour) {
      const look = { colour: markColour(colour, 2.6), alpha: 1, soft: 1, light: 1 };
      this.charge = { colour, look };
    }
    return this.charge.look;
  }

  private dashing(player: Player, durationMs: number): boolean {
    return player.dash.age !== null && player.dash.age < stepsIn(durationMs);
  }

  /** What can be heard of its legs now. */
  noise(): MechNoise {
    return this.legs.noise(this.mech);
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
    this.root.removeFromParent();
  }
}
