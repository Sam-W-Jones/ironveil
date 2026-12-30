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
import { SHADOW } from './fightMarks';
import { closed, Footwork } from './footwork';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';
import { depthOf, place, yawOf } from './space';
import type { SparkBurst } from './sparks';
import { hotLooks } from './tone';
import { MODEL_SLOT, wearOf } from './wear';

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
  private readonly arms: Record<Side, ArmShow> = {
    left: { shots: 0, kick: 0, flash: 0 },
    right: { shots: 0, kick: 0, flash: 0 },
  };
  private readonly looks = hotLooks();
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
    const mech = this.dress(moment);
    this.move(mech, moment);
    this.fight(mech, moment);
    this.paint(mech, moment);
    this.burn(mech, moment);
  }

  /** Builds the mech again when a part has changed since it was built. */
  private dress({ world, mesh }: Moment): Mech {
    const choice = wearOf(world.player.build, world.content);
    // Shadows come and go with the quality, and each mesh is told of them once.
    const shadow = mesh.shadow !== false;
    if (this.mech && this.shadow === shadow && sameMech(this.mech.choice, choice)) return this.mech;
    this.mech?.dispose();
    this.shadow = shadow;
    this.mech = new Mech(choice, mesh);
    this.root.add(this.mech.rig.root);
    return this.mech;
  }

  /** Stands it where it is, with its legs walking under it and its torso toward the aim. */
  private move(mech: Mech, moment: Moment): void {
    const { world, tuning, space, dt, time, stats } = moment;
    const { player } = world;
    const { walk } = tuning;
    const scale = tuning.stage.modelScale;
    let dx = this.x - this.lastX;
    let dy = this.y - this.lastY;
    // Also when it has never been drawn, since NaN is not under any limit.
    if (!(Math.hypot(dx, dy) < TELEPORT)) dx = dy = 0;
    this.lastX = this.x;
    this.lastY = this.y;
    if (dt > 0) {
      this.stepX = dx;
      this.stepY = dy;
    }
    const { rig } = mech;
    const { motion } = rig;
    const legs = world.content.parts.get(player.build.legs);
    const hovers = legs?.slot === 'legs' && legs.model.gait === 'hover';
    const dashing = this.dashing(player, stats.dash.durationMs);
    const lean = (dashing ? walk.dashLeanDeg : walk.leanDeg) * RADIANS;
    // A dash is several times faster than a walk, and its lean is given outright.
    const usual = dashing
      ? 40 / Math.max(1, stats.dash.distance / (stats.dash.durationMs / 1000) / scale)
      : 1;
    this.feet.step(
      motion,
      dx / scale,
      depthOf(space, dy) / scale,
      yawOf(space, player.aim),
      dt,
      (direction) => rig.longestStride(direction),
      {
        cadence: walk.cadence,
        turnTime: walk.turnMs / 1000,
        lean: lean * usual,
        leanTime: walk.leanMs / 1000,
        hover: hovers ? walk.hover / scale : 0,
      },
    );
    motion.squat += ((dashing ? 0.35 : 0) - motion.squat) * closed(dt, 0.06);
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
    place(rig.root.position, space, this.x, this.y, 0);
    const depth = depthOf(space, this.y) / scale;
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
      animateParts(part, time, dt, 1, { fast: show.flash > 0 || spin > 0.4 });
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
        marks.inAir(from, size * 0.32, looks.core, share);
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
    if (!down) this.burnFuel(mech, moment);
    this.takeHit(player, moment);
  }

  /** Flames from the back part's nozzles: long in a dash, small while it moves. */
  private burnFuel(mech: Mech, moment: Moment): void {
    const { tuning, marks, stats, time, dt, world } = moment;
    const { flamePx } = tuning.sparks;
    const looks = this.looks(tuning);
    const dashing = this.dashing(world.player, stats.dash.durationMs);
    const power = dashing ? 1 : Math.min(0.3, this.feet.speed / 160);
    const { back } = mech.parts;
    if (back) back.skin.glow = Math.max(power, back.skin.glow - dt * 5);
    if (power < 0.04) return;
    const flicker = 0.85 + 0.15 * Math.sin(time * 90);
    for (const nozzle of back?.nozzles ?? []) {
      placeOutlet(nozzle, from, way);
      const width = nozzle.size * tuning.stage.modelScale * 2.2;
      marks.jet(from, way, flamePx * power * flicker, width, looks.flame, 0.9);
    }
    if (dashing && !back) this.heelFlames(mech, moment, flamePx * flicker);
    if (dashing) marks.light(this.x, this.y, 60, looks.pool, 0.8);
  }

  /** A mech with no back part dashes on the vents in its calves. */
  private heelFlames(mech: Mech, { marks, tuning, space }: Moment, length: number): void {
    const speed = Math.hypot(this.stepX, this.stepY);
    if (speed < 0.1) return;
    way.set(-this.stepX / speed, 0.15, -depthOf(space, this.stepY) / speed).normalize();
    for (const shin of ['leftShin', 'rightShin'] as const) {
      mech.rig.nodes[shin].getWorldPosition(from);
      const width = tuning.stage.modelScale * 1.5;
      marks.jet(from, way, length * 0.8, width, this.looks(tuning).flame, 0.9);
    }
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

  /** A mech that goes down burns away from the top, and stays gone until the room starts again. */
  private burn(mech: Mech, moment: Moment): void {
    const { world, tuning, space, marks, alpha, dt } = moment;
    const { downFor } = world.player.armour;
    const { rig } = mech;
    if (downFor === null) {
      marks.onFloor(this.x, this.y, 5.2 * tuning.stage.modelScale, SHADOW);
      rig.root.visible = true;
      for (const slot of MECH_SLOTS) mech.skinOf(slot)?.uncut();
      return;
    }
    const share = (downFor + alpha) / Math.max(1, stepsIn(tuning.mech.fallMs));
    rig.root.visible = share < 1;
    if (share >= 1) return;
    const height = 12 * tuning.stage.modelScale * (1 - share);
    for (const slot of MECH_SLOTS) mech.skinOf(slot)?.cut(height, 'below');
    marks.onFloor(this.x, this.y, 5.2 * tuning.stage.modelScale * (1 - share), SHADOW);
    if (dt > 0) {
      place(from, space, this.x, this.y, height);
      marks.throw(from, { ...hurtSparks(tuning.sparks), count: 5 });
    }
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

const UP = new Vector3(0, 1, 0);
/** How long an arm takes to come back from a blow, in steps. */
const SWING_BACK = 12;

/** How far through a blow an arm is, as its motion wants it: wound back, carried through, then back to rest. */
function swingOf(age: number | null, ms: number | undefined): number {
  if (age === null || ms === undefined) return 0;
  const cut = Math.max(1, stepsIn(ms));
  if (age < cut) return 0.8 - 1.8 * (age / cut);
  return -Math.max(0, 1 - (age - cut) / SWING_BACK);
}

/** The sparks a hit on you throws. */
const hurtSparks = (look: Moment['tuning']['sparks']): SparkBurst => ({
  count: look.hurt,
  along: UP,
  spread: 0.9,
  speed: look.speed,
  life: look.lifeMs / 1000,
  width: look.size,
  colour: look.hotColor,
  strength: 3,
});
