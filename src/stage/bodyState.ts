import { GUN_PLACES, isSide, SIDES, type GunPlace, type Side } from '../models/motion';
import { Spring, StepClock, Sway } from '../models/springs';
import { createDashPose } from './dashPoses';
import { turnBetween } from './footwork';

const FULL_TURN = Math.PI * 2;
/** Longer ago than anything lasts, in seconds. */
const LONG_AGO = 9;

/** Every joint of a body in motion, on its spring, and what it still feels: bodywork.ts moves them, and bodyWriter.ts reads them. */
export class BodyState {
  readonly clock = new StepClock();
  /** How far each leans, from the ground up: a lean from upright, not from the joint below it. */
  readonly hips = new Sway();
  readonly chest = new Sway();
  readonly head = new Sway();
  /** How far the legs are thrown, how far what is on its back and the tips of its aerials are behind, how what carries it tips, and how far its feet push out. */
  readonly legs = new Sway();
  readonly pack = new Sway();
  readonly whip = new Sway();
  readonly hull = new Sway();
  readonly stride = new Sway();
  readonly arms: Readonly<Record<Side, Sway>> = { left: new Sway(), right: new Sway() };
  /** The turns about the vertical of the chest, the eyes and the guns. They follow `aim`, which is never brought back to one turn alone. */
  readonly facing = new Spring();
  readonly gaze = new Spring();
  readonly guns: Readonly<Record<Side, Spring>> = { left: new Spring(), right: new Spring() };
  aim = 0;
  /** The turn of the shoulders past where the chest faces, how far the gun in each place is back on its line, and how far all of it sinks. */
  readonly round = new Spring();
  readonly slides: Readonly<Record<GunPlace, Spring>> = {
    ...{ left: new Spring(), right: new Spring() },
    ...{ neck: new Spring(), rack: new Spring() },
  };
  readonly sink = new Spring();
  /** The pose of a dash, how far it is in it, and how many there have been. */
  readonly pose = createDashPose();
  readonly into = new Spring();
  dashes = 0;
  /** The change of speed that is still being felt, and the way it went last. */
  throwX = 0;
  throwZ = 0;
  wasX = 0;
  wasZ = 0;
  /** How hard its guns lean on it, and the seconds since each fired, since it was hit and since it last had something to do. */
  press = 0;
  readonly since: Record<GunPlace, number> = {
    ...{ left: LONG_AGO, right: LONG_AGO, neck: LONG_AGO, rack: LONG_AGO },
  };
  sinceHit = LONG_AGO;
  still = 0;
  /** From 0 to 1: how far it has come out of how a scripted scene held it, into how it holds itself in a fight. */
  awake = 1;

  /** The turn about the vertical its chest faces along now: what its legs come round to. */
  get faces(): number {
    return this.facing.seen(this.clock.left);
  }

  /** The way a gun points when nothing holds it to its line: with its arm, as a head looks, or with the chest. */
  gunFaces(place: GunPlace): number {
    const { left } = this.clock;
    if (isSide(place)) return this.guns[place].seen(left);
    return place === 'neck' ? this.gaze.seen(left) : this.faces;
  }

  /** How far a gun is back from its best place on its line, in pixels. */
  slideOf(place: GunPlace): number {
    return this.slides[place].seen(this.clock.left);
  }

  /** Follows an aim the short way round, and keeps every turn within a few whole ones of 0. */
  turnTo(aim: number): void {
    this.aim += turnBetween(this.aim, aim);
    if (Math.abs(this.aim) <= FULL_TURN) return;
    const back = Math.sign(this.aim) * FULL_TURN;
    this.aim -= back;
    this.facing.at -= back;
    this.gaze.at -= back;
    for (const side of SIDES) this.guns[side].at -= back;
  }

  /** Lets go of everything, for a mech that has just been set down, aiming along `aim`, or that a scene has `held`. */
  settle(aim: number, held = false): void {
    this.hips.rest();
    this.chest.rest();
    this.head.rest();
    this.legs.rest();
    this.pack.rest();
    this.whip.rest();
    this.hull.rest();
    this.stride.rest();
    this.round.rest();
    this.sink.rest();
    this.into.rest();
    this.facing.rest(aim);
    this.gaze.rest(aim);
    for (const side of SIDES) {
      this.arms[side].rest();
      this.guns[side].rest(aim);
    }
    for (const place of GUN_PLACES) {
      this.slides[place].rest();
      this.since[place] = LONG_AGO;
    }
    this.aim = aim;
    this.throwX = this.throwZ = this.wasX = this.wasZ = this.press = this.still = 0;
    this.sinceHit = LONG_AGO;
    this.awake = held ? 0 : 1;
    this.pose.on = false;
  }
}
