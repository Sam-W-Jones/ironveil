import { Group, Vector3 } from 'three';
import { MECH_SLOTS, Mech, sameMech } from '../models/mech';
import { animateParts, SIDES } from '../models/motion';
import { isDown } from '../sim/armour';
import type { Skin } from '../models/skin';
import { SLOT_NAMES, type SlotName } from '../sim/build';
import { isInvulnerable, type Player } from '../sim/player';
import { stepsIn } from '../sim/time';
import { chargeShares } from '../sim/weapon';
import { flashStrength } from './effects';
import { closed, Footwork } from './footwork';
import type { Moment } from './moment';
import { depthOf, place } from './space';
import { liftGuns, turnOver } from './scenes/onFloor';
import { MODEL_SLOT, wearOf } from './wear';
import { ARM_OF, MechArms } from './mechArms';
import { MechBreakup } from './mechBreakup';
import { MechLegs } from './mechLegs';
import { MechLights } from './mechLights';
import { MechMotion } from './mechMotion';
import type { MechNoise } from './mechNoise';
import { hurtSparks } from './mechShow';

const RADIANS = Math.PI / 180;
/** A jump further than this in one frame is a new place, not a step. */
const TELEPORT = 80;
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
  private readonly feet = new Footwork(Math.PI);
  private readonly legs = new MechLegs();
  private readonly arms = new MechArms();
  /** The rest of its body: how it throws itself about. */
  private readonly body = new MechMotion();
  private readonly lights = new MechLights();
  private readonly breakup = new MechBreakup();
  private shadow = false;
  private lastX = Number.NaN;
  /** How far it moved in the last moment that moved it, for the flames behind it. */
  private stepX = 0;
  private stepY = 0;
  private lastY = Number.NaN;
  private lastHit: number | null = null;
  /** Whether a scripted scene had it when it was last drawn, and whether it is to be at rest when it is next. */
  private held = false;
  private settled = false;
  /** Where the mech is drawn now, in the room. */
  x = 0;
  y = 0;

  draw(moment: Moment): void {
    const { world, alpha } = moment;
    const { player } = world;
    this.x = player.prevX + (player.x - player.prevX) * alpha;
    this.y = player.prevY + (player.y - player.prevY) * alpha;
    const staged = moment.staging?.mech;
    if (staged) [this.x, this.y] = [staged.x, staged.y];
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
    const staged = moment.staging?.mech ?? null;
    if (staged && !this.held) this.settled = true;
    this.held = staged !== null;
    // Anything but a pair of legs is on the floor, and so is whatever a scripted scene has.
    const flies = mech.under === null && !staged;
    const turnMs = this.legs.turnMs(mech, tuning);
    const scale = tuning.stage.modelScale;
    let dx = this.x - this.lastX;
    let dy = this.y - this.lastY;
    // Also when it has never been drawn, since NaN is not under any limit.
    if (!(Math.hypot(dx, dy) < TELEPORT)) {
      dx = dy = 0;
      // After a scripted scene it goes on from where that had it.
      if (!Number.isNaN(this.lastX)) this.body.letGo();
    }
    // A scripted scene carries it about, but where it has it walk.
    if (staged && !staged.walks) dx = dy = 0;
    if (staged) this.feet.yaw = staged.yaw;
    this.lastX = this.x;
    this.lastY = this.y;
    if (dt > 0) {
      this.stepX = dx;
      this.stepY = dy;
    }
    const { rig } = mech;
    const { motion } = rig;
    const dashing = this.dashing(moment);
    const lean = (dashing ? walk.dashLeanDeg : walk.leanDeg) * RADIANS;
    // A dash is several times faster than a walk, and its lean is given outright.
    const usual = dashing
      ? 40 / Math.max(1, stats.dash.distance / (stats.dash.durationMs / 1000) / scale)
      : 1;
    // The chest comes round to the aim first, and the legs after the chest. A scene poses all of it itself.
    if (staged) this.body.rest(mech, staged.yaw, world);
    else this.body.step(mech, moment);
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
    if (this.settled) {
      mech.still();
      this.legs.settle(mech, motion.flight.air > 0, moment);
    }
    this.settled = false;
    this.legs.flare(this.body.brakeX, this.body.brakeZ);
    this.legs.step(mech, going, moment);
    motion.squat += ((dashing && !flies ? 0.35 : 0) - motion.squat) * closed(dt, 0.06);
    this.arms.pose(mech, moment);
    motion.act = staged?.act ?? null;
    if (staged) this.feet.yaw = staged.yaw;
    rig.root.scale.setScalar(scale);
    rig.root.rotation.set(0, this.feet.yaw, 0);
    if (!staged) this.body.write(mech, this.feet.yaw, moment);
    place(rig.root.position, space, this.x, this.legs.footing(mech, moment, this.y), 0);
    if (!staged) this.body.hold(mech, this.x, this.y, moment);
    const depth = depthOf(space, this.y) / scale;
    const carried = staged !== null && !staged.walks;
    mech.pose(time, dt, { x: this.x / scale, z: depth, yaw: this.feet.yaw, carried });
    if (staged) {
      turnOver(mech, staged, scale);
      liftGuns(mech, scale);
    }
  }

  /** Shots, flames and sparks. */
  private fight(mech: Mech, moment: Moment): void {
    const { world, dt, time } = moment;
    const { player } = world;
    const down = isDown(player.armour);
    this.arms.fire(mech, moment, this.x, this.y, this.body);
    if (mech.parts.back) animateParts(mech.parts.back, time, dt, 1);
    const hidden = moment.staging?.mech?.hidden === true;
    if (!hidden) this.legs.draw(mech, moment);
    if (!down && !hidden) {
      const dashing = this.dashing(moment);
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
  private paint(mech: Mech, { world, tuning, stats, staging }: Moment): void {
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
      skin.lights = staging?.mech?.lights ?? 1;
    }
    const legs = mech.skinOf('legs');
    if (legs) legs.glow = staging?.mech?.glow ?? 0;
    // A head nobody fitted is part of the core: only its eye is dark.
    if (player.build.head === null)
      mech.rig.skins.head.offline = player.armour.offline.core ? 1 : 0.6;
    for (const side of SIDES) {
      const skin = mech.parts[side]?.skin;
      if (skin) skin.glow = Math.max(charge[ARM_OF[side]], this.arms.flashing(side) ? 1 : 0);
    }
  }

  /** A mech that goes down comes apart, and stays gone until the room starts again. */
  private fall(mech: Mech, moment: Moment): void {
    const { world } = moment;
    const { downFor } = world.player.armour;
    const { rig } = mech;
    if (downFor === null) {
      this.legs.shade(mech, moment, this.x, this.y);
      rig.root.visible = !moment.staging?.mech?.hidden;
      for (const slot of MECH_SLOTS) mech.skinOf(slot)?.uncut();
      return;
    }
    this.breakup.draw(mech, this.root, moment, this.x, this.y, downFor);
  }

  /** Whether it is in a dash. One that a scene broke into waits with the simulation. */
  private dashing({ world, stats, staging }: Moment): boolean {
    const { age } = world.player.dash;
    return !staging && age !== null && age < stepsIn(stats.dash.durationMs);
  }

  /** What can be heard of its legs now. */
  noise(): MechNoise {
    return this.legs.noise(this.mech);
  }

  /** After a scripted scene: wherever that left it, it did not walk from there. If that was `cutShort`, it is set down at once. */
  release(cutShort = false): void {
    this.lastX = Number.NaN;
    if (cutShort && this.held) this.body.letGo();
  }

  /** Has it at rest when it is next seen, as after a visit to the refit bay. */
  settle(): void {
    this.body.letGo();
    this.settled = true;
  }

  /** The model it is drawn as, once it has been. */
  get shown(): Mech | null {
    return this.mech;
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
