import type { Group, PerspectiveCamera, PointLight, Vector3 } from 'three';
import type { Act } from '../models/act';
import type { Smear } from '../models/glow';
import type { Mech } from '../models/mech';
import type { Rect } from '../data/schemas';
import type { Enemy } from '../sim/enemies';
import type { Moment } from './moment';
import type { StageView } from './space';

/**
 * What a scripted scene changes of how the fight is drawn. The stage and the
 * actors on it read this and know nothing else of scenes: see
 * src/stage/scenes, which writes it. In play there is none.
 */

/** Where a body is, in place of where the simulation has it. */
export interface StagedBody {
  /** In the room, in pixels. */
  readonly x: number;
  readonly y: number;
  /** How high its feet are over the floor, in pixels. */
  readonly up: number;
  /** The way it faces, and how far it is turned over about its middle, in radians. */
  readonly yaw: number;
  readonly pitch: number;
  readonly roll: number;
}

export interface StagedMech extends StagedBody {
  readonly act: Act;
  /** Whether its legs walk it, rather than being carried along. */
  readonly walks: boolean;
  /** Whether it is out of sight. */
  readonly hidden: boolean;
  /** Whether it goes up on its thrusters, if it has any that carry it: it hangs there from then on. */
  readonly flies: boolean;
  /** From 0 to 1: how much of its lights are lit, and how hot what it came down on still is. */
  readonly lights: number;
  readonly glow: number;
}

/** How something that stood loose has jumped: off the floor, in pixels, and over, in radians. */
export interface Jolt {
  readonly up: number;
  readonly tip: number;
}

export interface StagedEnemy extends StagedBody {
  /** Whether its legs walk it, rather than being carried along. */
  readonly walks: boolean;
  /** How it holds itself, for a boss that is a mech. The rest is for any other. */
  readonly act: Act;
  /** 0 stands, and 1 is a full crouch. */
  readonly crouch: number;
  /** How far its hull leans forward and to its left, and its head turns, in radians. */
  readonly nod: number;
  readonly tip: number;
  readonly head: number;
  /** From 0 to 1: how much of its lights are lit, how much it glows, and how much of it there is, from the floor up. */
  readonly lights: number;
  readonly glow: number;
  readonly shown: number;
  /** Which of its lamps are lit, from one share of its height up to another. */
  readonly litFrom: number;
  readonly litTo: number;
  /** For one on a base in the floor: how far down into it the rest has gone, in model units. */
  readonly sunk: number;
}

/** What an open lens does to the picture. */
export interface Lens {
  /** How far the camera's own movement drags it, and how much of the last picture stays in this one. */
  readonly smear: Smear;
  readonly linger: number;
}

export interface Staging {
  /** Holds what it brings with it, such as a pod. */
  readonly root: Group;
  /** Seconds since the last frame, by the scene's own clock: the simulation's stands still. */
  readonly dt: number;
  readonly camera: PerspectiveCamera;
  /** Aims the camera. `play` is what the fight's own would show. */
  aim(play: StageView): void;
  readonly lens: Lens;
  /** The way the camera looks, and what is up in its picture. */
  readonly ahead: Vector3;
  readonly up: Vector3;
  /** Your mech, or null where the scene leaves it as it stands. */
  readonly mech: StagedMech | null;
  /** An enemy, or null for one the scene leaves alone. A boss that has been destroyed may still have a last thing to do. */
  enemy(enemy: Enemy): StagedEnemy | null;
  /** How far a boss's fall has come by the scene's clock, from 0 to 1 and on past it, or null to leave it to the simulation's. The `second` of a pair may go later. */
  fallen(second: boolean): number | null;
  /** Whether a block of the room's cover, or a crate, is not to be drawn now: it would stand in the way. */
  leavesOut(rect: Rect): boolean;
  /** How a crate has jumped at a blow, or null while it stands. */
  jolt(rect: Rect): Jolt | null;
  /** How much of the room's own light is gone, from 0 to 1. */
  readonly dark: number;
  /** How dull every plate is made, from 0 for as polished as it is to 1. */
  readonly matte: number;
  /** How far the camera is on its way back to the fight, from 0 to 1. */
  readonly home: number;
  /**
   * How much of what shows how a fight stands is back, from 0 to 1: your
   * bullets, the HUD, and what your parts and your shots draw on the stage.
   * The simulation holds all of that still, and in the scene it would hang there.
   */
  readonly back: number;
  /** Adds what the scene throws about, once everything stands where this frame has it. */
  draw(moment: Moment, mech: Mech | null, lamp: PointLight): void;
}
