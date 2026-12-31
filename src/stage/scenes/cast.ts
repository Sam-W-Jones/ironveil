import { Vector3 } from 'three';
import type { SceneBook } from '../../data/sceneContent';
import {
  ACTORS,
  type Actor,
  type PartDef,
  type PathKey,
  type SceneDef,
  type Spot,
  type StanceKind,
} from '../../data/sceneSchemas';
import { createAct, type Act } from '../../models/act';
import { CROUCH_DEPTH } from '../../models/machine';
import type { Mech } from '../../models/mech';
import { SIDES, type Side } from '../../models/motion';
import type { Enemy } from '../../sim/enemies';
import { turnBetween } from '../footwork';
import { depthOf, roomYOf, type Space } from '../space';
import type { StagedBody, StagedEnemy, StagedMech } from '../staging';
import type { Blocking } from './blocking';
import type { Placing } from './scenery';
import {
  actKeys,
  createMachinePoint,
  createPathPoint,
  MACHINE_NUMBERS,
  PATH_NUMBERS,
  sample,
  sampleAct,
  walksAt,
  type ActKey,
  type PathPoint,
} from './track';
import { asideOf, goneOf, wayAt } from './ways';

const RADIANS = Math.PI / 180;
/** How high a mech's chest and head are, in model units. */
const CHEST = 7;
const HEAD = 9.5;

/** How much higher a fist on the floor is with a gun under it, in model units. */
const GUN_UNDER = 0.42;

/** Where an actor is by the simulation: a scene leaves it there. */
export interface Home {
  readonly x: number;
  readonly y: number;
  /** The way it faces, as a model's turn. */
  readonly yaw: number;
  /** What kind of legs it has, for its poses. */
  readonly stance: StanceKind;
  /** For your mech: whether its legs let it down on their jets. */
  readonly cushioned?: boolean;
  /** For your mech: which hands have a gun in them. */
  readonly holds?: Readonly<Record<Side, boolean>>;
  /** How large its model is drawn, against your mech's. */
  readonly size: number;
  /** How far it reaches from its middle, in model units. */
  readonly wide: number;
  /** For an enemy: which it is. */
  readonly id?: number;
}
export type Homes = Readonly<Partial<Record<Actor, Home>>>;

/** One actor in one showing: its part, and how it stands now. */
interface Player {
  readonly part: PartDef;
  readonly poses: readonly ActKey[];
  readonly act: Act;
  readonly path: PathPoint;
}

/** Everyone in one showing of a scene: where the scene has them, and how they hold themselves. */
export class Cast {
  mech: StagedMech | null = null;
  private time = 0;
  /** The way the scene runs now. */
  private blocking: Blocking;
  private readonly foes: Partial<Record<Actor, StagedEnemy | null>> = {};
  private readonly players: Partial<Record<Actor, Player>> = {};

  constructor(
    private readonly scene: SceneDef,
    poses: SceneBook['poses'],
    private readonly homes: Homes,
    private readonly showing: Blocking,
    private readonly space: Space,
    /** Stage pixels to one model unit. */
    private readonly unit: number,
    /** The scene's mark, on the stage's floor. */
    private readonly mark: Vector3,
  ) {
    this.blocking = wayAt(showing, 0);
    for (const who of ACTORS) {
      const [part, home] = [scene.cast[who], homes[who]];
      if (!part || !home) continue;
      this.players[who] = {
        part,
        poses: this.keysOf(part, poses, home),
        act: createAct(),
        path: createPathPoint(),
      };
    }
  }

  /** Its poses. A hand that cannot be planted, for what it holds, is held as the pose has it without, and one with a gun rests on that. */
  private keysOf(part: PartDef, poses: SceneBook['poses'], { stance, holds }: Home): ActKey[] {
    const keys = actKeys(part.pose, poses, stance, this.showing.mirrored);
    for (const { act } of keys) {
      for (const side of SIDES) {
        const arm = act[`${side}Arm`];
        if (!this.showing.plants) arm.plant = 0;
        if (holds?.[side]) arm.spotUp += GUN_UNDER;
      }
    }
    return keys;
  }

  /** Puts everyone where they are at `time`, a share of the scene. Arms and heads run `lag` of it late. */
  follow(time: number, lag: number): void {
    this.time = time;
    this.blocking = wayAt(this.showing, time);
    for (const who of ACTORS) {
      const [player, home] = [this.players[who], this.homes[who]];
      if (!player || !home) continue;
      const { part, poses, act, path } = player;
      sample(part.path, PATH_NUMBERS, time, path);
      sampleAct(poses, time, lag, act);
      const body = { ...this.body(who, home, path), act, walks: walksAt(part.path, time) };
      if (who === 'mech') {
        const hidden = part.path.filter(({ at }) => at <= time).at(-1)?.hidden ?? false;
        const { nose, up } = act.base;
        body.pitch -= nose * RADIANS;
        body.up += up * this.unit;
        const { lights, glow } = sample(part.machine, MACHINE_NUMBERS, time, createMachinePoint());
        const flies = part.lifts !== undefined && time >= part.lifts;
        this.mech = { ...body, hidden, flies, lights, glow };
        continue;
      }
      const point = sample(part.machine, MACHINE_NUMBERS, time, createMachinePoint());
      const sign = this.blocking.mirrored ? -1 : 1;
      this.foes[who] = {
        ...{ ...point, ...body },
        nod: point.nod * RADIANS,
        tip: sign * point.tip * RADIANS,
        head: sign * point.head * RADIANS,
      };
    }
  }

  /** How the scene has an enemy, or null for one it leaves alone. */
  enemy({ id }: Enemy): StagedEnemy | null {
    const who = ACTORS.find((each) => each !== 'mech' && this.homes[each]?.id === id);
    return (who && this.foes[who]) ?? null;
  }

  /** Where an actor has its place, on the stage's floor, and then `share` of the way it has gone from there at `time`. */
  along(who: Actor, share: number, time: number): Vector3 {
    const home = this.homes[who];
    const at = home ? new Vector3(home.x, 0, depthOf(this.space, home.y)) : this.mark.clone();
    const path = this.scene.cast[who]?.path;
    if (!path || share === 0) return at;
    const point = sample(path, PATH_NUMBERS, time, createPathPoint());
    at.lerp(this.mark, point.joined * share);
    return at.addScaledVector(this.offset(point, who, wayAt(this.showing, time)), share);
  }

  /** Where an actor will have gone from where it is now, by `at`. */
  goes(who: Actor, at: number): Vector3 {
    return this.along(who, 1, at).sub(this.along(who, 1, this.time));
  }

  /** Puts something the scene brings with it on its path, from the mark. */
  readonly placed: Placing = (path: readonly PathKey[], time) => {
    const point = sample(path, PATH_NUMBERS, time, createPathPoint());
    const { forward, mirrored } = this.blocking;
    const hand = mirrored ? -1 : 1;
    return {
      at: this.offset(point).add(this.mark),
      yaw: forward + hand * point.turn * RADIANS,
      hand,
      pitch: point.pitch,
    };
  };

  /** Where a spot on an actor is now, or the mark. `mech` is yours as it is drawn. */
  spot(who: Actor, on: Spot, mech: Mech | null): Vector3 {
    if (on === 'mark' || on === 'prop') return this.mark.clone();
    const node = who === 'mech' && mech ? nodeOf(mech, on, this.blocking.mirrored) : null;
    if (node) return node.getWorldPosition(new Vector3());
    const home = this.homes[who];
    if (!home) return this.mark.clone();
    const high = on === 'chest' ? CHEST : on === 'head' ? HEAD : 0;
    const at = this.along(who, 1, this.time);
    const sunk = high > 0 ? (this.foes[who]?.crouch ?? 0) * CROUCH_DEPTH : 0;
    at.y += (high - sunk) * home.size * this.unit;
    return at;
  }

  /** A direction by the scene's own, on the stage. */
  directed(side: number, up: number, ahead: number, way = this.blocking): Vector3 {
    const { forward, mirrored } = way;
    const [sin, cos] = [Math.sin(forward), Math.cos(forward)];
    const left = mirrored ? -side : side;
    return new Vector3(sin * ahead + cos * left, up, cos * ahead - sin * left);
  }

  /** Where a path has a body, from where the simulation has it. */
  private body(who: Actor, home: Home, path: PathPoint): StagedBody {
    const { blocking, space } = this;
    const sign = blocking.mirrored ? -1 : 1;
    const { joined } = path;
    const gone = this.offset(path, who);
    gone.x += (this.mark.x - home.x) * joined;
    gone.z += (this.mark.z - depthOf(space, home.y)) * joined;
    let facing = home.yaw + turnBetween(home.yaw, blocking.forward) * path.along;
    const dx = this.mark.x - home.x - gone.x;
    const dz = this.mark.z - depthOf(space, home.y) - gone.z;
    if (path.faces > 0) facing += turnBetween(facing, Math.atan2(dx, dz)) * path.faces;
    return {
      x: home.x + gone.x,
      y: home.y + roomYOf(space, gone.z),
      up: gone.y,
      yaw: facing + sign * path.turn * RADIANS,
      pitch: path.pitch * RADIANS,
      roll: sign * path.roll * RADIANS,
    };
  }

  /** How far along the scene's directions a point of a path is from its owner's place, in stage pixels. */
  private offset({ ahead, side, up }: PathPoint, who?: Actor, way = this.blocking): Vector3 {
    // It is a boss that is cut to the room there is, not the mech it has come to.
    const own = who === 'mech' && this.scene.kind !== 'landing';
    const gone = own ? ahead : goneOf(way, ahead);
    const left = own ? side : side + asideOf(way, ahead);
    return this.directed(left, up, gone, way).multiplyScalar(this.unit);
  }
}

/** The joint a spot is at. */
function nodeOf({ rig, feet }: Mech, on: Spot, mirrored: boolean) {
  const { nodes } = rig;
  const [left, right] = mirrored ? [1, 0] : [0, 1];
  switch (on) {
    case 'leftFoot':
      return feet[left];
    case 'rightFoot':
      return feet[right];
    case 'leftHand':
      return mirrored ? nodes.rightHand : nodes.leftHand;
    case 'rightHand':
      return mirrored ? nodes.leftHand : nodes.rightHand;
    case 'chest':
      return nodes.torso;
    case 'head':
      return nodes.head;
    default:
      return null;
  }
}
