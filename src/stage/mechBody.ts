import type { Group } from 'three';
import type { Tuning } from '../config/tuning';
import { MECH_SLOTS, type Mech } from '../models/mech';
import { SIDES } from '../models/motion';
import { inTurn, type Outlet } from '../models/part';
import type { Skin } from '../models/skin';
import type { EnemyBody, Standing } from './enemyBody';
import { closed, Footwork } from './footwork';
import { hangBelow, MechFlight } from './mechFlight';
import type { Moment } from './moment';
import { liftGuns, turnOver } from './scenes/onFloor';
import { depthOf } from './space';
import type { StagedEnemy } from './staging';

/** How far a mech sinks onto its knees as it comes apart, and how far it tips over. */
const LAST_SQUAT = 2.6;
export const LAST_LEAN = { forward: 0.2, side: 0.16 };

/** A mech like yours, for the boss that is one. It flies as yours does, and stands where it is only shown, or a scripted scene has it. */
export class MechBody implements EnemyBody {
  readonly root: Group;
  readonly skins: readonly Skin[];
  readonly plate = null;
  readonly shed = null;
  readonly deep = 1;
  readonly tall = 13;
  readonly nozzles: readonly Outlet[];
  private readonly guns: readonly Outlet[];
  private readonly feet = new Footwork();
  private readonly flight = new MechFlight();
  private casting = true;
  private x = 0;
  private z = 0;
  /** The time it was last posed at, and how it stood when it began to sag. */
  private time = 0;
  private stood: { squat: number; forward: number; side: number; air: number } | null = null;
  /** The room it flies in, if it does. */
  private sky: Standing['flight'];

  constructor(private readonly mech: Mech) {
    const { rig, parts } = mech;
    this.root = rig.root;
    this.skins = MECH_SLOTS.map((slot) => mech.skinOf(slot)).filter((skin) => skin !== null);
    this.guns = [parts.left, parts.right].flatMap((part) => part?.muzzles ?? []);
    this.nozzles = parts.back?.nozzles ?? [];
  }

  muzzles(volley: number): readonly Outlet[] {
    return inTurn(this.guns, volley);
  }

  land({ x, z, yaw, flight }: Standing): void {
    this.x = x;
    this.z = z;
    this.feet.yaw = yaw;
    this.stood = null;
    this.sky = flight;
    const { motion } = this.mech.rig;
    Object.assign(motion, { squat: 0, leanForward: 0, leanSide: 0 });
    if (flight) {
      const { tuning } = flight;
      this.flight.settle(this.mech, true, tuning, tuning.stage.modelScale);
    } else this.flight.stand(this.mech);
    this.stand();
  }

  pose(at: Standing, time: number, dt: number, walk: Tuning['walk']): void {
    const { mech, feet } = this;
    const { rig } = mech;
    const { motion } = rig;
    const { staged = null, flight } = at;
    const turnMs = flight ? flight.tuning.flight.turnMs : walk.turnMs;
    // What is carried is not walking there.
    const carried = staged !== null && !staged.walks;
    if (carried) this.land(at);
    feet.step(
      motion,
      at.x - this.x,
      at.z - this.z,
      at.aim,
      dt,
      (direction) => rig.longestStride(direction),
      {
        cadence: walk.cadence,
        turnTime: turnMs / 1000,
        lean: (walk.leanDeg * Math.PI) / 180,
        leanTime: walk.leanMs / 1000,
        flies: flight !== undefined,
      },
    );
    if (flight && dt > 0) {
      const [vx, vz] = [(at.x - this.x) / dt, (at.z - this.z) / dt];
      const going = { vx, vz, yaw: feet.yaw, dashing: false, up: true, wounded: null };
      const { tuning } = flight;
      this.flight.step(mech, going, time, dt, tuning, tuning.stage.modelScale);
    } else if (!flight) this.flight.stand(mech);
    this.x = at.x;
    this.z = at.z;
    this.sky = flight;
    motion.act = staged?.act ?? null;
    motion.squat += (at.crouch * 0.5 - motion.squat) * closed(dt, 0.06);
    for (const side of SIDES)
      motion.arms[side].aim = mech.holds(side) ? (staged?.act[`${side}Arm`].aim ?? 1) : 0;
    this.time = time;
    this.stand();
    mech.pose(time, dt, { x: this.x, z: this.z, yaw: feet.yaw, carried });
  }

  lift(staged: StagedEnemy, unit: number): void {
    turnOver(this.mech, staged, unit);
    liftGuns(this.mech, unit);
  }

  burn(moment: Moment, unit: number): void {
    this.flight.draw(this.mech, moment, unit);
  }

  /** Comes down off its thrusters, onto its knees and over. */
  sag(share: number): void {
    const { mech, feet } = this;
    const { motion } = mech.rig;
    const stood = (this.stood ??= {
      squat: motion.squat,
      forward: motion.leanForward,
      side: motion.leanSide,
      air: motion.flight.air,
    });
    // Its feet meet the floor before its knees give.
    motion.flight.air = stood.air * Math.max(0, 1 - share * 2.5) ** 2;
    motion.squat = stood.squat + (LAST_SQUAT - stood.squat) * share;
    motion.leanForward = stood.forward + (LAST_LEAN.forward - stood.forward) * share;
    motion.leanSide = stood.side + (LAST_LEAN.side - stood.side) * share;
    this.stand();
    mech.pose(this.time, 0, { x: this.x, z: this.z, yaw: feet.yaw });
  }

  private stand(): void {
    const { sky, mech } = this;
    // It is seen where the simulation has it, however high it hangs.
    const below = sky
      ? depthOf(sky.space, hangBelow(mech, sky.tuning, sky.space)) / sky.tuning.stage.modelScale
      : 0;
    this.root.position.set(this.x, 0, this.z + below);
    this.root.rotation.set(0, this.feet.yaw, 0);
  }

  kick(back: number): void {
    for (const side of SIDES) this.mech.rig.motion.arms[side].kick = back;
  }

  castShadow(on: boolean): void {
    if (on === this.casting) return;
    this.casting = on;
    this.root.traverse((node) => (node.castShadow = on));
  }

  dispose(): void {
    this.mech.dispose();
  }
}
