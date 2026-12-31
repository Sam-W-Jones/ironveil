import type { Tuning } from '../config/tuning';
import type { Mech } from '../models/mech';
import { restMotion, SIDES, type Side } from '../models/motion';
import { isDown } from '../sim/armour';
import type { Player } from '../sim/player';
import { STEPS_PER_SECOND } from '../sim/time';
import { chargeShares, type GunSettings } from '../sim/weapon';
import type { World } from '../sim/world';
import { createCauses } from './bodyCauses';
import { Bodywork } from './bodywork';
import type { Carriage } from './dashPoses';
import { GunHold } from './gunHold';
import { ARM_OF } from './mechArms';
import type { Moment } from './moment';
import { depthOf, yawOf } from './space';

/** The way each kind of legs dashes. */
const CARRIAGE = {
  bell: 'lunge',
  needle: 'spin',
  skirt: 'carve',
  slip: 'slip',
  quad: 'leap',
  six: 'shove',
  tracks: 'lurch',
} as const satisfies Record<string, Carriage>;

export const carriageOf = ({ rig, under, choice }: Mech): Carriage =>
  CARRIAGE[under ? (choice.body.under ?? 'quad') : rig.jetKind];

/** How hard a shot of this gun is felt, from 0 to 1. One that finds its own targets hangs over the shoulder, and is not felt. */
export function hardnessOf(
  settings: GunSettings | null,
  weight: number,
  { heaviest }: Tuning['recoil'],
): number {
  if (!settings || settings.auto || settings.sweep || settings.shield) return 0;
  const heft = weight / Math.sqrt(Math.max(settings.fireRate, 0.1)) / heaviest;
  return Math.min(1, heft) ** 0.6;
}

/**
 * What your mech's body answers to. It reads the simulation, tells the
 * bodywork what has happened, and writes the pose that comes of it.
 */
export class MechMotion {
  private readonly work = new Bodywork();
  private readonly causes = createCauses();
  private readonly guns: Readonly<Record<Side, GunHold>> = {
    left: new GunHold(),
    right: new GunHold(),
  };
  private readonly shots: Record<Side, number> = { left: -1, right: -1 };
  private readonly charged: Record<Side, number> = { left: 0, right: 0 };
  private lastHit: number | null = null;
  private fresh = true;
  /** The simulation's step when a scripted scene last had the stage. */
  private staged = -1;

  /** The way its chest faces: what its legs come round to. */
  get faces(): number {
    return this.work.faces;
  }

  /** What its thrusters have to do as a dash ends: see Bodywork. */
  get brakeX(): number {
    return this.work.brakeX;
  }

  get brakeZ(): number {
    return this.work.brakeZ;
  }

  /** How firmly an arm holds its gun on its line of fire: 1 as it fires. */
  firmness(side: Side): number {
    return this.guns[side].firm;
  }

  /** Takes on a mech that has just been built: as the last one was thrown, unless it `stands` behind the refit bay. */
  wear(mech: Mech, stands: boolean): void {
    if (stands) this.letGo();
    for (const side of SIDES) this.guns[side].measure(mech, side);
    this.causes.carriage = carriageOf(mech);
  }

  /** Lets go of everything at the next step, for a mech set down somewhere new. */
  letGo(): void {
    this.fresh = true;
  }

  /**
   * Stands it at ease facing `yaw`, for a scene that poses it itself: call it
   * in place of the rest. Play then goes on from there, and nothing that came
   * before the scene is felt after it.
   */
  rest(mech: Mech, yaw: number, world: World): void {
    restMotion(mech.rig.motion);
    this.work.settle(yaw, true);
    this.fresh = false;
    this.staged = world.tick;
    this.lastHit = world.player.armour.sinceHit;
    for (const side of SIDES) {
      this.guns[side].rest();
      this.shots[side] = world.tally.armShots[ARM_OF[side]];
    }
  }

  /** Moves on. The legs are stepped after it, and `write` puts it all into the pose. */
  step(mech: Mech, { world, stats, tuning, space, time, dt, staging }: Moment): void {
    const { player } = world;
    const { causes, work } = this;
    causes.time = time;
    causes.dt = dt;
    causes.aim = yawOf(space, player.aim);
    if (staging) this.staged = world.tick;
    // What it was doing as a scene began, it does not do while the simulation waits.
    const goes = world.tick !== this.staged;
    // What the simulation did in its last step, rather than how far the picture went: it is there in the first frame.
    const vx = goes ? (player.x - player.prevX) * STEPS_PER_SECOND : 0;
    const vy = goes ? (player.y - player.prevY) * STEPS_PER_SECOND : 0;
    const pace = Math.hypot(vx, vy);
    const far = Math.hypot(vx, depthOf(space, vy));
    const share = far > 0 ? Math.min(1.1, pace / tuning.body.fullSpeed) / far : 0;
    causes.wayX = vx * share;
    causes.wayZ = depthOf(space, vy) * share;
    const { age, dirX, dirY } = player.dash;
    causes.dash = age === null || !goes ? null : age / STEPS_PER_SECOND;
    causes.dashTime = stats.dash.durationMs / 1000;
    const dashZ = depthOf(space, dirY);
    const long = Math.hypot(dirX, dashZ) || 1;
    causes.dashX = dirX / long;
    causes.dashZ = dashZ / long;
    const charges = chargeShares(player.weapon, stats.guns);
    causes.fires = false;
    for (const side of SIDES) {
      const slot = ARM_OF[side];
      const settings = stats.guns[slot];
      const shots = world.tally.armShots[slot];
      const shot = this.shots[side] >= 0 && shots > this.shots[side] && dt > 0;
      this.shots[side] = shots;
      const part = world.content.parts.get(player.build[slot] ?? '');
      const weight = part?.slot === 'arm' ? part.weight : 0;
      // A charged one is as hard as it was charged, which it no longer is once it has gone.
      const power = settings?.charge ? 0.3 + 0.7 * this.charged[side] : 1;
      causes.shot[side] = shot ? hardnessOf(settings, weight, tuning.recoil) * power : 0;
      causes.charge[side] = this.charged[side] = charges[slot];
      causes.holds[side] = mech.holds(side);
      const gun = this.guns[side];
      if (dt > 0) gun.step(player.weapon.guns[slot], player.aim, shot, dt, tuning.turning);
      causes.fires ||= gun.fires && !settings?.auto;
    }
    this.hit(world, player, dt);
    this.tread(mech);
    if (this.fresh) {
      this.fresh = false;
      work.settle(causes.aim);
    }
    work.step(causes, tuning);
  }

  /** Puts it all into the motion of a mech whose legs face `legs`, and are done. */
  write(mech: Mech, legs: number, { tuning }: Moment): void {
    this.work.write(mech.rig.motion, legs, this.causes, tuning);
  }

  /** Then holds its guns where its shots leave, once it stands where it is drawn, at (x, y) in the room. Pose it after this. */
  hold(mech: Mech, x: number, y: number, moment: Moment): void {
    const { world, stats } = moment;
    // One that is down has let go of what it held.
    const down = isDown(world.player.armour);
    for (const side of SIDES) {
      const arm = mech.rig.motion.body.arms[side];
      const settings = stats.guns[ARM_OF[side]];
      arm.hold = arm.level = 0;
      if (down || !settings || settings.auto || settings.sweep || settings.shield) continue;
      this.guns[side].write(mech, side, x, y, settings, this.work, moment);
    }
  }

  /** Which way a hit has thrown it. The simulation does not say where one came from, only who it was. */
  private hit(world: World, player: Player, dt: number): void {
    const { causes } = this;
    const { sinceHit } = player.armour;
    const struck = sinceHit !== null && (this.lastHit === null || sinceHit < this.lastHit);
    this.lastHit = sinceHit;
    causes.hitX = causes.hitZ = 0;
    if (!struck || dt <= 0) return;
    const by = world.run?.stats.lastHit?.enemyId ?? null;
    let from: { x: number; y: number } | null = null;
    let near = Infinity;
    for (const enemy of world.enemies) {
      // The nearest of the kind that did it, or else the nearest there is.
      const other = by !== null && enemy.def.id !== by ? 1e5 : 0;
      const gap = Math.hypot(enemy.x - player.x, enemy.y - player.y) + other;
      if (gap >= near) continue;
      near = gap;
      from = enemy;
    }
    // With nobody about, it is thrown back from the way it faces.
    const [dx, dy] = from
      ? [player.x - from.x, player.y - from.y]
      : [-Math.cos(player.aim), -Math.sin(player.aim)];
    const gap = Math.hypot(dx, dy) || 1;
    causes.hitX = dx / gap;
    causes.hitZ = dy / gap;
  }

  /** Which of its feet are down, for one with many. */
  private tread({ under }: Mech): void {
    const { causes } = this;
    causes.treadSide = causes.treadUp = 0;
    const falls = under?.falls;
    const legs = under?.model.legs;
    if (!falls || !legs) return;
    for (let i = 0; i < falls.feet.length; i++) {
      const lift = falls.feet[i].lift / legs.stepping.height;
      causes.treadSide -= Math.sign(legs.legs[i].stand.x) * lift;
      causes.treadUp = Math.max(causes.treadUp, lift);
    }
  }
}
