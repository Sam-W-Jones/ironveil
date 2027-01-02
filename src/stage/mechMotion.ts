import type { Tuning } from '../config/tuning';
import type { Mech } from '../models/mech';
import { GUN_PLACES, isSide, restMotion, type GunPlace } from '../models/motion';
import { isDown } from '../sim/armour';
import type { Bearing } from '../sim/mounts';
import { mirrored } from '../sim/doubles';
import type { Player } from '../sim/player';
import type { GearSlot } from '../sim/slots';
import { STEPS_PER_SECOND } from '../sim/time';
import { readyShares, type GunSettings } from '../sim/weapon';
import type { World } from '../sim/world';
import { createCauses } from './bodyCauses';
import { Bodywork } from './bodywork';
import type { Carriage } from './dashPoses';
import { GunHold, hasLine, type Stood } from './gunHold';
import type { Moment } from './moment';
import { depthOf, yawOf } from './space';
import { windOf } from './meleePose';
import { GUN_SLOT } from './wear';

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

/** How hard a shot of this gun is felt, from 0 to 1. One that finds its own targets hangs over the shoulder, and is not felt; a blade has its own blows, see meleePose.ts. */
export function hardnessOf(
  settings: GunSettings | null,
  weight: number,
  { heaviest }: Tuning['recoil'],
): number {
  if (!settings || !hasLine(settings)) return 0;
  const heft = weight / Math.sqrt(Math.max(settings.fireRate, 0.1)) / heaviest;
  return Math.min(1, heft) ** 0.6;
}

/** What the simulation did with a mech in its last step: with yours, or with one that does as yours does. */
export interface Step extends Bearing {
  /** How fast it went, in pixels a second. */
  readonly vx: number;
  readonly vy: number;
  /** The way of its last dash. */
  readonly dashX: number;
  readonly dashY: number;
}

/** Where a mech is, where it was a step ago, and the way of its last dash. */
interface Gone extends Pick<Player, 'x' | 'y' | 'prevX' | 'prevY' | 'aim'> {
  readonly dash: Pick<Player['dash'], 'dirX' | 'dirY'>;
}

/** What it did with yours. */
export const stepOf = ({ x, y, prevX, prevY, aim, dash }: Gone): Step => ({
  ...{ x, y, aim, dashX: dash.dirX, dashY: dash.dirY },
  vx: (x - prevX) * STEPS_PER_SECOND,
  vy: (y - prevY) * STEPS_PER_SECOND,
});

/** What it did with the one of your doubles that is `k`th. It dashes as you do, the way that lies over against yours. */
export function doubleStep({ strange, dash }: Player, k: number): Step {
  const { x, y, prevX, prevY, aim } = strange.doubles[k];
  const way = mirrored(k, { x: dash.dirX, y: dash.dirY });
  return stepOf({ x, y, prevX, prevY, aim, dash: { dirX: way.x, dirY: way.y } });
}

const places = <T>(make: (place: GunPlace) => T): Record<GunPlace, T> => ({
  left: make('left'),
  right: make('right'),
  neck: make('neck'),
  rack: make('rack'),
});

/**
 * What your mech's body answers to. It reads the simulation, tells the
 * bodywork what has happened, and writes the pose that comes of it.
 */
export class MechMotion {
  private readonly work = new Bodywork();
  private readonly causes = createCauses();
  private readonly guns: Readonly<Record<GunPlace, GunHold>> = places(
    (place) => new GunHold(place),
  );
  private readonly shots = places(() => -1);
  private dryPresses = -1;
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

  /** How firmly a gun is held on its line of fire: 1 as it fires. */
  firmness(slot: GearSlot): number {
    return this.guns[GUN_PLACES.find((place) => GUN_SLOT[place] === slot)!].firm;
  }

  /** Takes on a mech that has just been built: as the last one was thrown, unless it `stands` behind the refit bay. */
  wear(mech: Mech, stands: boolean): void {
    if (stands) this.letGo();
    for (const place of GUN_PLACES) this.guns[place].measure(mech);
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
    for (const place of GUN_PLACES) {
      this.guns[place].rest();
      this.shots[place] = world.tally.armShots[GUN_SLOT[place]];
    }
  }

  /** Moves on, by what the simulation did with this mech in its last step. The legs are stepped after it, and `write` puts it all into the pose. */
  step(mech: Mech, last: Step, { world, stats, tuning, space, time, dt, staging }: Moment): void {
    const { player } = world;
    const { causes, work } = this;
    causes.time = time;
    causes.dt = dt;
    causes.aim = yawOf(space, last.aim);
    if (staging) this.staged = world.tick;
    // What it was doing as a scene began, it does not do while the simulation waits.
    const goes = world.tick !== this.staged;
    // Rather than how far the picture went: it is there in the first frame.
    const vx = goes ? last.vx : 0;
    const vy = goes ? last.vy : 0;
    const pace = Math.hypot(vx, vy);
    const far = Math.hypot(vx, depthOf(space, vy));
    const share = far > 0 ? Math.min(1.1, pace / tuning.body.fullSpeed) / far : 0;
    causes.wayX = vx * share;
    causes.wayZ = depthOf(space, vy) * share;
    const { age } = player.dash;
    causes.dash = age === null || !goes ? null : age / STEPS_PER_SECOND;
    causes.dashTime = stats.dash.durationMs / 1000;
    causes.jumps = stats.dash.aimed !== undefined;
    const dashZ = depthOf(space, last.dashY);
    const long = Math.hypot(last.dashX, dashZ) || 1;
    causes.dashX = last.dashX / long;
    causes.dashZ = dashZ / long;
    const ready = readyShares(player.weapon, stats.guns);
    const { dryPresses } = world.tally;
    const clicked = this.dryPresses >= 0 && dryPresses > this.dryPresses && dt > 0;
    this.dryPresses = dryPresses;
    causes.fires = false;
    for (const place of GUN_PLACES) {
      const slot = GUN_SLOT[place];
      const settings = stats.guns[slot];
      const shots = world.tally.armShots[slot];
      const shot = this.shots[place] >= 0 && shots > this.shots[place] && dt > 0;
      this.shots[place] = shots;
      const part = world.content.parts.get(player.build[slot] ?? '');
      const weight = part?.slot === 'arm' ? part.weight : 0;
      // At a press that nothing comes of it only twitches.
      const dry = clicked && settings ? tuning.recoil.dry : 0;
      causes.shot[place] = shot ? hardnessOf(settings, weight, tuning.recoil) : dry;
      // What is drawn back from a blow has a pose of its own: see meleePose.ts.
      const share = settings && hasLine(settings) ? ready[slot] : null;
      const over = Math.min(1, (share ?? 1) / Math.max(0.01, tuning.recoil.spentShare));
      causes.spent[place] = (1 - over) ** 2;
      causes.waits[place] = 1 - (share ?? 1);
      if (isSide(place)) {
        causes.holds[place] = mech.holds(place);
        causes.wind[place] = windOf(player.weapon.guns[slot], settings);
      }
      const gun = this.guns[place];
      if (dt > 0) gun.step(player.weapon.guns[slot], player.aim, shot, dt, tuning.turning);
      causes.fires ||= gun.fires && !settings?.auto;
    }
    this.hit(world, last, dt);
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

  /** Then holds its guns where its shots leave, once it stands where it is drawn. Pose it after this. */
  hold(mech: Mech, stood: Stood, moment: Moment): void {
    const { world, stats } = moment;
    const { arms, stands } = mech.rig.motion.body;
    // One that is down has let go of what it held.
    const down = isDown(world.player.armour);
    for (const place of GUN_PLACES) {
      const held = isSide(place) ? arms[place] : stands[place];
      const settings = stats.guns[GUN_SLOT[place]];
      held.hold = held.level = 0;
      if (down || !settings || !hasLine(settings)) continue;
      this.guns[place].write(mech, stood, settings, this.work, moment);
    }
  }

  /** Which way a hit has thrown it. The simulation does not say where one came from, only who it was. */
  private hit(world: World, own: Bearing, dt: number): void {
    const { causes } = this;
    const { sinceHit } = world.player.armour;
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
      const gap = Math.hypot(enemy.x - own.x, enemy.y - own.y) + other;
      if (gap >= near) continue;
      near = gap;
      from = enemy;
    }
    // With nobody about, it is thrown back from the way it faces.
    const [dx, dy] = from
      ? [own.x - from.x, own.y - from.y]
      : [-Math.cos(own.aim), -Math.sin(own.aim)];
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
