import { Group, Vector3 } from 'three';
import type { EnemyDef } from '../data/schemas';
import type { MachineId } from '../data/modelIds';
import type { MeshOptions } from '../models/bake';
import { Machine } from '../models/machine';
import { MACHINES } from '../models/machines';
import { isActive, type Enemy } from '../sim/enemies';
import { stepsIn } from '../sim/time';
import { burstShare, DeathWatch, flashStrength, warningRadius, type Burst } from './effects';
import { SHADOW } from './fightMarks';
import { closed, turnBetween } from './footwork';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';
import { depthOf, place, yawOf } from './space';
import type { SparkBurst } from './sparks';
import { hotLooks } from './tone';

/** How tall the tallest machine is, in model units, so that a sweep starts clear of its top. */
const TALLEST = 9;

const at = new Vector3();
const way = new Vector3();

/** What an enemy shows now, for the browser tests. */
export interface EnemyReport {
  readonly x: number;
  readonly y: number;
  /** How far a hit's flash covers it, from 0 to 1. */
  readonly flash: number;
  /** The radius of its spawn warning, or null once it is whole. */
  readonly ring: number | null;
}

/** One enemy as shown: its machine, and what the last frame saw of it. */
interface Shown {
  readonly machine: Machine;
  readonly kind: MachineId;
  /** The simulation's step when it was last seen. */
  tick: number;
  /** The radius of its spawn warning, or null once it is whole. */
  ring: number | null;
}

/** An enemy burning away where it died. */
interface Wreck extends Burst {
  readonly shown: Shown;
  readonly scale: number;
}

/**
 * The enemies on the stage, and what tells you about them:
 *
 * - a new one is printed from the ground up while it warms up, inside a ring
 *   on the floor that closes onto it, so you can see when it will start to act;
 * - your hit turns it bright for a moment and strikes sparks;
 * - one that dies burns away from the ground up, in a burst of sparks and a
 *   ring that grows from its edge.
 */
export class EnemyActors {
  readonly root = new Group();
  private readonly shown = new Map<Enemy, Shown>();
  private readonly spare = new Map<MachineId, Machine[]>();
  private readonly deaths = new DeathWatch();
  private readonly wrecks: Wreck[] = [];
  private readonly looks = hotLooks();
  private readonly rings = ringLooks();

  /** The deaths now showing, for the test hook. */
  bursts(): readonly Burst[] {
    return this.wrecks;
  }

  /** What each enemy shows now, oldest first, for the tests. */
  report(): EnemyReport[] {
    return [...this.shown].map(([{ x, y }, { machine, ring }]) => ({
      x,
      y,
      flash: machine.skin.flash,
      ring,
    }));
  }

  draw(moment: Moment): void {
    const { world, tuning } = moment;
    this.deaths.look(world.enemies, (enemy) => this.fall(enemy, moment));
    for (const [enemy, shown] of this.shown) {
      // One a room reset took away goes without a burst.
      if (!world.enemies.includes(enemy)) this.release(enemy, shown);
    }
    for (const enemy of world.enemies) {
      const shown = this.shown.get(enemy) ?? this.appear(enemy, moment);
      this.move(enemy, shown.machine, moment);
      this.paint(enemy, shown, moment);
    }
    this.burnWrecks(moment, tuning);
  }

  private appear(enemy: Enemy, { world, mesh, space, tuning }: Moment): Shown {
    const { machine: kind, tint } = enemy.def.model;
    const machine = this.take(kind, mesh);
    machine.skin.setTint(tint);
    const { motion } = machine;
    const unit = this.unitOf(enemy.def, tuning.stage.modelScale);
    motion.yaw = yawOf(space, enemy.facing);
    motion.x = enemy.x / unit;
    motion.z = depthOf(space, enemy.y) / unit;
    motion.vx = motion.vz = 0;
    machine.land();
    this.root.add(machine.root);
    const shown: Shown = { machine, kind, tick: world.tick, ring: null };
    this.shown.set(enemy, shown);
    return shown;
  }

  /** A machine that has been used before, or a new one. */
  private take(kind: MachineId, mesh: MeshOptions): Machine {
    const machine = this.spare.get(kind)?.pop() ?? new Machine(MACHINES[kind], mesh);
    machine.skin.uncut();
    machine.skin.flash = 0;
    return machine;
  }

  private release(enemy: Enemy, shown: Shown): void {
    this.shown.delete(enemy);
    this.putAway(shown);
  }

  private putAway({ machine, kind }: Shown): void {
    machine.root.removeFromParent();
    const spare = this.spare.get(kind) ?? [];
    spare.push(machine);
    this.spare.set(kind, spare);
  }

  /** Room pixels for one unit of an enemy's model. */
  private unitOf(def: EnemyDef, modelScale: number): number {
    return modelScale * def.model.scale;
  }

  private move(enemy: Enemy, machine: Machine, moment: Moment): void {
    const { alpha, space, tuning, dt, time, marks } = moment;
    const x = enemy.prevX + (enemy.x - enemy.prevX) * alpha;
    const y = enemy.prevY + (enemy.y - enemy.prevY) * alpha;
    const unit = this.unitOf(enemy.def, tuning.stage.modelScale);
    const { motion } = machine;
    const toX = x / unit;
    const toZ = depthOf(space, y) / unit;
    if (dt > 0) {
      const settle = closed(dt, 0.05);
      motion.vx += ((toX - motion.x) / dt - motion.vx) * settle;
      motion.vz += ((toZ - motion.z) / dt - motion.vz) * settle;
    }
    motion.x = toX;
    motion.z = toZ;
    motion.yaw +=
      turnBetween(motion.yaw, yawOf(space, enemy.facing)) *
      closed(dt, tuning.walk.enemyTurnMs / 1000);
    const forward = motion.vx * Math.sin(motion.yaw) + motion.vz * Math.cos(motion.yaw);
    motion.leanForward = forward * 0.008;
    // The root's place is in model units, so its scale has to reach the place too.
    machine.pose(time + enemy.id * 1.7, dt);
    machine.root.scale.setScalar(unit);
    machine.root.position.multiplyScalar(unit);
    marks.onFloor(x, y, enemy.def.radius * 1.9, SHADOW);
  }

  private paint(enemy: Enemy, shown: Shown, moment: Moment): void {
    const { world, tuning, marks, space, dt } = moment;
    const { husk: look, enemies: settings, sparks } = tuning;
    const { skin } = shown.machine;
    skin.flash = flashStrength(enemy.sinceHit, look.hitFlashMs) * 0.6;
    skin.setFlashColour(look.hitColor, 1.5);
    // A hit in any step since the last frame, however many frames a step is drawn in.
    const struck = enemy.sinceHit !== null && enemy.sinceHit < world.tick - shown.tick;
    shown.tick = world.tick;
    if (struck && dt > 0) {
      place(at, space, enemy.x, enemy.y, space.plane);
      way.set(Math.cos(enemy.facing), 0.4, Math.sin(enemy.facing));
      marks.throw(at, this.hitSparks(sparks));
    }
    if (isActive(enemy, settings)) {
      skin.uncut();
      shown.machine.castShadow(true);
      shown.ring = null;
      return;
    }
    shown.machine.castShadow(false);
    // Printed from the ground up, and whole at the moment it starts to act.
    const warm = enemy.age / Math.max(1, stepsIn(settings.warmupMs));
    skin.cut(warm * TALLEST * this.unitOf(enemy.def, tuning.stage.modelScale), 'below');
    const radius = warningRadius(enemy.age, settings.warmupMs, enemy.def.radius, look.warningScale);
    shown.ring = radius;
    const ring = this.rings(look.warningColor, look.warningWidth, radius);
    marks.onFloor(enemy.x, enemy.y, radius, ring);
  }

  /** Starts the burst where an enemy died, and leaves its machine there to burn. */
  private fall(enemy: Enemy, { world, tuning, marks, space, time, dt }: Moment): void {
    const { sparks } = tuning;
    const shown = this.shown.get(enemy) ?? null;
    if (!shown) return;
    this.shown.delete(enemy);
    const { machine } = shown;
    machine.motion.vx = machine.motion.vz = 0;
    machine.skin.flash = 0;
    machine.castShadow(false);
    const scale = this.unitOf(enemy.def, tuning.stage.modelScale);
    this.wrecks.push({
      x: enemy.x,
      y: enemy.y,
      radius: enemy.def.radius,
      born: world.tick,
      shown,
      scale,
    });
    if (dt <= 0 && time <= 0) return;
    place(at, space, enemy.x, enemy.y, space.plane);
    marks.throw(at, { ...this.hitSparks(sparks), count: sparks.death, along: UP, spread: 1 });
  }

  /** Burns down what is left of the dead, and takes away those that are gone. */
  private burnWrecks(moment: Moment, tuning: Moment['tuning']): void {
    const { world, marks, alpha } = moment;
    const { husk: look } = tuning;
    const looks = this.looks(tuning);
    for (let i = this.wrecks.length - 1; i >= 0; i--) {
      const wreck = this.wrecks[i];
      const share = burstShare(wreck, world.tick - 1 + alpha, look.deathMs);
      if (share >= 1) {
        this.putAway(wreck.shown);
        this.wrecks.splice(i, 1);
        continue;
      }
      const { skin } = wreck.shown.machine;
      skin.cut(share * TALLEST * wreck.scale, 'above');
      skin.flash = 0.8 * (1 - share) ** 3;
      const radius = wreck.radius * (1 + (look.deathScale - 1) * Math.sqrt(share));
      marks.onPlane(
        wreck.x,
        wreck.y,
        radius,
        this.rings(look.hitColor, look.deathWidth, radius),
        1 - share,
      );
      place(at, moment.space, wreck.x, wreck.y, moment.space.plane);
      marks.inAir(at, wreck.radius * 2.4 * (1 - share * 0.5), looks.flame, (1 - share) ** 2 * 0.8);
      marks.onFloor(wreck.x, wreck.y, wreck.radius * 5, looks.pool, 1 - share);
    }
  }

  private hitSparks(look: Moment['tuning']['sparks']): SparkBurst {
    return {
      count: look.hit,
      along: way,
      spread: 0.7,
      speed: look.speed,
      life: look.lifeMs / 1000,
      width: look.size,
      colour: look.flashColor,
      strength: 2.4,
    };
  }

  dispose(): void {
    for (const { machine } of this.shown.values()) machine.dispose();
    for (const { shown } of this.wrecks) shown.machine.dispose();
    for (const list of this.spare.values()) for (const machine of list) machine.dispose();
    this.shown.clear();
    this.wrecks.length = 0;
    this.spare.clear();
    this.root.removeFromParent();
  }
}

const UP = new Vector3(0, 1, 0);

/** Rings `width` pixels wide at any radius, in one colour. Reused, since their hole changes every frame. */
function ringLooks(): (colour: string, width: number, radius: number) => MarkLook {
  const made = new Map<string, MarkLook & { hole: number }>();
  return (colour, width, radius) => {
    let look = made.get(colour);
    if (!look) {
      look = {
        colour: markColour(colour, 1.3),
        alpha: width > 0 ? 0.9 : 0,
        soft: 0.5,
        hole: 0,
        light: 0.4,
      };
      made.set(colour, look);
    }
    look.hole = Math.max(0.01, 1 - width / Math.max(width, radius));
    return look;
  };
}
