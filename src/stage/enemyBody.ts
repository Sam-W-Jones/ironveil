import { Box3, type Group, type Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { EnemyDef } from '../data/schemas';
import type { MeshOptions } from '../models/bake';
import { machineOf, MACHINES } from '../models/machines';
import { CROUCH_DEPTH, floats, Machine } from '../models/machine';
import { Mech } from '../models/mech';
import type { Outlet } from '../models/part';
import type { Skin } from '../models/skin';
import { closed, turnBetween } from './footwork';
import { LAST_LEAN, MechBody } from './mechBody';
import type { Moment } from './moment';
import { ShedPlate } from './shedPlate';
import type { StagedEnemy } from './staging';
import { wearOf } from './wear';

/** Where an enemy is and faces now, in its model's own units and turns. */
export interface Standing {
  readonly x: number;
  readonly z: number;
  /** The way its body faces. */
  readonly yaw: number;
  /** The way it aims, for one whose head turns alone. */
  readonly aim: number;
  /** Whether it stays where it is, so that only its head turns. */
  readonly rooted: boolean;
  /** 0 to 1: sinks onto its legs, as before an attack. */
  readonly crouch: number;
  /** Which of its stances it is in, for one whose arms move: see stances.ts. The first, 0, unless given. */
  readonly stance?: number;
  /** How many times as deep as drawn it stands, for one stretched as the room is: see stances.ts. 1 unless given. */
  readonly deep?: number;
  /** The room it flies in, for a mech that is to be in the air. Left out, it stands on its feet, as in the codex. */
  readonly flight?: Pick<Moment, 'tuning' | 'space'>;
  /** How a scripted scene has it, or null in play. */
  readonly staged?: StagedEnemy | null;
}

/** What an enemy is drawn as, whether a machine or a mech: the actor tells it where to be and what to show. */
export interface EnemyBody {
  readonly root: Group;
  /** Every skin it wears, all of them its own. */
  readonly skins: readonly Skin[];
  /** What its front plate wears, for one that has a plate. */
  readonly plate: Skin | null;
  /** How tall it is, in model units, so that a sweep starts clear of its top. */
  readonly tall: number;
  readonly nozzles: readonly Outlet[];
  /** How many times as deep as drawn it stands now. */
  readonly deep: number;
  /** Stands it somewhere at once, without walking there. */
  land(at: Standing): void;
  /** Moves on by `dt` seconds. */
  pose(at: Standing, time: number, dt: number, walk: Tuning['walk']): void;
  /** Raises it off the floor and turns it over, as a scripted scene has it. Call it once it is drawn at its size, `unit`. */
  lift(staged: StagedEnemy, unit: number): void;
  /**
   * Sinks from however it last stood, `share` of the way to the floor: one that
   * floats comes down, and the rest go down on their legs. It goes by the share
   * alone, so any moment can be drawn again.
   */
  sag(share: number): void;
  /** The flames of what holds it up, for one on thrusters, and what they do to the floor. Call it once the body is in its place. `unit` is how large it is drawn. */
  burn?(moment: Moment, unit: number): void;
  /** The muzzles that flash for a volley, by its number. */
  muzzles(volley: number): readonly Outlet[];
  /** Slides its guns back by this many model units. */
  kick(back: number): void;
  /** Whether its front plate came off in the last pose, and where from, in the world. */
  readonly shed: Vector3 | null;
  castShadow(on: boolean): void;
  dispose(): void;
}

/** Sizes a body that has just been posed, at `unit` room pixels to one of its model's. Its place was in those units too. */
export function sizeBody({ root, deep }: EnemyBody, unit: number): void {
  root.scale.set(unit, unit, unit * deep);
  root.position.multiplyScalar(unit);
}

/** Leans no further than this into a run, or a low one would dig its nose into the floor. */
const MOST_LEAN = 0.22;

/**
 * Names an enemy's model, so that one that is done with can be used again for
 * another of its kind. `second` is for the second of a pair, which has a
 * shape of its own.
 */
export const bodyKey = ({ model }: EnemyDef, second = false): string =>
  'machine' in model ? `${model.machine}${second ? ':second' : ''}` : `mech:${model.mech}`;

/** Builds what an enemy is drawn as, or the `second` of a pair. */
export function makeBody(
  def: EnemyDef,
  content: Content,
  mesh: MeshOptions,
  second = false,
): EnemyBody {
  const body = bodyOf(def, content, mesh, second);
  paintBody(body, def);
  return body;
}

function bodyOf(
  { model }: EnemyDef,
  content: Content,
  mesh: MeshOptions,
  second: boolean,
): EnemyBody {
  const machine = machineOf(model);
  if (machine) {
    const first = MACHINES[machine];
    return new MachineBody(new Machine((second && first.second) || first, mesh));
  }
  const build = 'mech' in model ? content.builds.get(model.mech) : undefined;
  if (!build) throw new Error('an enemy wears a build that is not in the game');
  return new MechBody(new Mech(wearOf(build.slots, content), mesh));
}

/** How much of its strength a light keeps between two beats, and how many times as bright one is that swells. */
const BEAT_FLOOR = 0.45;
const SWOLLEN = 3;

/** Lights a body as a scene has it, drawn `unit` pixels to a unit: its hot parts, and which of its lamps are lit. In play, all are. */
export function lightBody(body: EnemyBody, staged: StagedEnemy | null, unit: number): void {
  const [from, to] = [staged?.litFrom ?? 0, staged?.litTo ?? 1];
  const at = (share: number): number => share * body.tall * unit;
  // The lowest and the highest lamps are lit however far the body sinks or tips.
  const low = from > 0 ? at(from) : undefined;
  const high = to < 1 ? at(to) : undefined;
  for (const skin of body.skins) skin.litBetween(low, high);
}

/** Paints a body as its data says, in the phase it is in, `time` seconds into the beat of its light, which may `swell` to 1, with only a `share` of its lights on. */
export function paintBody(
  { skins }: EnemyBody,
  { model }: EnemyDef,
  phase = 0,
  time = 0,
  swell = 0,
  share = 1,
): void {
  const { tint, gloss, lit } = model;
  const light = lit[Math.min(phase, lit.length - 1)];
  const beat = light && light.beatHz > 0 ? 0.5 + 0.5 * Math.cos(time * light.beatHz * TAU) : 1;
  const bright = (BEAT_FLOOR + (1 - BEAT_FLOOR) * beat) * (1 + (SWOLLEN - 1) * swell);
  for (const skin of skins) {
    skin.lights = share;
    skin.setTint(tint);
    skin.setGloss(gloss);
    if (light) skin.setOwnLight(light.color, light.strength * bright);
    else skin.setOwnLight('#ffffff', 0);
  }
}

const TAU = Math.PI * 2;

/** How far one that has legs crouches as it comes apart, and one on wheels, whose hull is nearer the floor. */
const LAST_CROUCH = 1.9;
const LAST_CROUCH_LOW = 1;
/** How far one that floats turns as it comes down, in radians. */
const LAST_TURN = 1.4;

class MachineBody implements EnemyBody {
  readonly root: Group;
  readonly skins: readonly Skin[];
  readonly plate: Skin | null;
  readonly tall: number;
  readonly nozzles: readonly Outlet[];
  deep = 1;
  /** How far its lowest point is off the ground, for one that floats. */
  private readonly clearance: number;
  private readonly falling: ShedPlate | null;
  /** The time it was last posed at, and how it stood when it began to sag. */
  private time = 0;
  private stood: { crouch: number; forward: number; side: number; turn: number } | null = null;

  constructor(private readonly machine: Machine) {
    const { root, skin, body } = machine;
    this.root = root;
    this.plate = body.shieldSkin;
    this.skins = [skin, ...(this.plate ? [this.plate] : []), ...machine.armSkins];
    this.nozzles = body.nozzles;
    this.falling = machine.model.shedsAt === undefined ? null : new ShedPlate(machine);
    machine.land();
    // Measured once, standing on the ground.
    const { min, max } = new Box3().setFromObject(root);
    this.tall = max.y + 0.5;
    this.clearance = min.y;
  }

  muzzles(volley: number): readonly Outlet[] {
    return this.machine.volley(volley);
  }

  get shed(): Vector3 | null {
    return this.falling?.from ?? null;
  }

  land({ x, z, yaw, stance = 0, deep = 1 }: Standing): void {
    const { motion, drive, model } = this.machine;
    this.deep = deep;
    const still = { vx: 0, vz: 0, leanForward: 0, leanSide: 0, crouch: 0, sunk: 0 };
    // A base in the floor lies square to the room, and only what is on it turns.
    Object.assign(motion, { x, z, yaw: model.fixed ? 0 : yaw, stance, ...still });
    drive.turn = model.fixed ? yaw : undefined;
    this.stood = null;
    this.falling?.land(stance);
    this.machine.land();
  }

  pose(at: Standing, time: number, dt: number, walk: Tuning['walk']): void {
    const { machine } = this;
    const { motion } = machine;
    const { staged = null } = at;
    // What is carried is not walking there.
    if (staged && !staged.walks) this.land(at);
    machine.root.rotation.set(0, 0, 0);
    if (dt > 0) {
      const settle = closed(dt, 0.05);
      motion.vx += ((at.x - motion.x) / dt - motion.vx) * settle;
      motion.vz += ((at.z - motion.z) / dt - motion.vz) * settle;
    }
    motion.x = at.x;
    motion.z = at.z;
    this.deep = at.deep ?? 1;
    if ((at.rooted || machine.model.fixed) && machine.body.moving.spin) {
      machine.drive.turn = turnBetween(motion.yaw, at.aim);
    } else {
      // A scene may have held what idles.
      machine.drive.turn = undefined;
      motion.yaw += turnBetween(motion.yaw, at.yaw) * closed(dt, walk.enemyTurnMs / 1000);
    }
    const forward = motion.vx * Math.sin(motion.yaw) + motion.vz * Math.cos(motion.yaw);
    const lean = machine.model.lean ?? 1;
    motion.leanForward = Math.max(-MOST_LEAN, Math.min(MOST_LEAN, forward * 0.008)) * lean;
    motion.leanForward += staged?.nod ?? 0;
    motion.leanSide = staged?.tip ?? 0;
    motion.crouch = at.crouch;
    motion.sunk = staged?.sunk ?? 0;
    motion.stance = at.stance ?? 0;
    this.time = time;
    machine.pose(time, dt, { time: walk.armMs / 1000, lamp: walk.armLamp });
    this.falling?.pose(motion.stance, dt, walk, this.deep);
  }

  lift({ up, pitch, roll }: StagedEnemy): void {
    const { position, rotation } = this.root;
    position.y += up;
    rotation.set(pitch, rotation.y, -roll, 'YXZ');
  }

  sag(share: number): void {
    const { machine } = this;
    const { motion, drive, body, model } = machine;
    const { spin } = body.moving;
    const stood = (this.stood ??= {
      crouch: motion.crouch,
      forward: motion.leanForward,
      side: motion.leanSide,
      turn: spin ? spin.node.rotation.y - spin.restRotation.y : 0,
    });
    // One that floats falls faster and faster, and its rings run down. Its crouch is in the machine's own measure.
    const drops = floats(model);
    const down = drops ? share * share : share;
    const legs = model.legs ? LAST_CROUCH : LAST_CROUCH_LOW;
    // One that is already down on the floor does not get up again to come apart.
    const low = Math.max(stood.crouch, drops ? this.clearance / CROUCH_DEPTH : legs);
    const lean = model.lean ?? 1;
    motion.crouch = stood.crouch + (low - stood.crouch) * down;
    motion.leanForward = stood.forward + (LAST_LEAN.forward * lean - stood.forward) * down;
    motion.leanSide = stood.side + (LAST_LEAN.side * lean - stood.side) * down;
    if (spin) drive.turn = stood.turn + LAST_TURN * (1 - (1 - share) ** 2);
    machine.pose(this.time, 0);
  }

  kick(back: number): void {
    this.machine.kick(back);
  }

  castShadow(on: boolean): void {
    this.machine.castShadow(on);
  }

  dispose(): void {
    this.falling?.dispose();
    this.machine.dispose();
  }
}
