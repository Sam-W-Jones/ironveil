import { GUN_PLACES, isSide, SIDE_SIGN, SIDES, type GunPlace, type Motion } from '../models/motion';
import { SPRING_STEP } from '../models/springs';
import { onFloor, type BodyLook, type Causes } from './bodyCauses';
import { BodyState } from './bodyState';
import { writeBody } from './bodyWriter';
import { poseDash } from './dashPoses';

const RADIANS = Math.PI / 180;
/** Faster than this, a mech is going somewhere: a share of full speed. */
const GOING = 0.06;
/** Turning its head faster than this, in radians a second, it is not at rest. */
const TURNING = 1.2;
/** How fast a gun has to set off to go back as far as it is said to, next to how fast its spring swings. */
const SLIDES = 2;

/** How fast a spring has to swing to be a quarter of the way round in `ms`. */
const pullOf = (ms: number): number => Math.PI / 2 / Math.max(ms / 1000, 0.01);

/** How much is left after one step of what dies away over `ms`. */
const keptOver = (ms: number): number => Math.exp((-SPRING_STEP * 1000) / Math.max(ms, 1));

/** How much of a blow is felt `since` seconds after the last: next to nothing right after it, and all of it once that has died away. */
const fresh = (since: number, ms: number): number => {
  const share = (since * 1000) / Math.max(ms, 1);
  return 1 - Math.exp(-1.5 * share * share);
};

/**
 * The body of a mech in motion. What the simulation does at once, tens of
 * tonnes do late: each joint is on a spring that chases the one before it,
 * so that one cause runs up through hips, chest, shoulders, arms and head,
 * goes a little too far, and settles. It only reads what it is given, and
 * writes nothing but `motion.body` and what its legs are thrown by.
 */
export class Bodywork {
  private readonly state = new BodyState();
  private dashing = false;
  private lastDash: number | null = null;

  /** What its thrusters have to stop, in the moment a dash ends: against the way it went, 1 being full speed. */
  brakeX = 0;
  brakeZ = 0;

  /** The turn about the vertical its chest faces along now: what its legs come round to. */
  get faces(): number {
    return this.state.faces;
  }

  /** The way a gun points when nothing holds it to its line, and how far it is back on that, in pixels. */
  gunFaces(place: GunPlace): number {
    return this.state.gunFaces(place);
  }

  slideOf(place: GunPlace): number {
    return this.state.slideOf(place);
  }

  /** How far it has come out of how a scene held it: see BodyState. */
  get awake(): number {
    return this.state.awake;
  }

  /** Lets go of everything, for a mech that has just been set down, aiming along `aim`, or that a scene has `held`. */
  settle(aim: number, held = false): void {
    this.state.settle(aim, held);
    this.lastDash = null;
    this.dashing = false;
    this.brakeX = this.brakeZ = 0;
  }

  /** Moves everything on to the moment that `causes` describes. While time stands still, so does it. */
  step(causes: Causes, look: BodyLook): void {
    const { state } = this;
    const { dt } = causes;
    this.brakeX = this.brakeZ = 0;
    if (dt <= 0) return;
    state.awake = Math.min(1, state.awake + (dt * 1000) / Math.max(look.body.wakeMs, 1));
    state.turnTo(causes.aim);
    this.throwAbout(causes, look);
    this.strike(causes, look);
    this.fire(causes, look);
    const going = Math.hypot(causes.wayX, causes.wayZ) > GOING;
    const turning = Math.abs(state.gaze.speed) > TURNING;
    const busy = going || turning || causes.fires || state.sinceHit < 1 || state.pose.on;
    state.still = busy ? 0 : state.still + dt;
    const steps = state.clock.count(dt);
    for (let i = 0; i < steps; i++) this.swing(causes, look);
  }

  /** Writes all of it into a motion whose legs face `legs`, and whose walk, twist and flight are done. */
  write(motion: Motion, legs: number, causes: Causes, look: BodyLook): void {
    writeBody(this.state, motion, legs, causes, look);
  }

  /** What a change of its speed does to it at once, so that its first frame already moves. */
  private throwAbout(causes: Causes, look: BodyLook): void {
    const { state } = this;
    const { body, heavy, dashPose } = look;
    const { wayX, wayZ } = causes;
    let byX = wayX - state.wasX;
    let byZ = wayZ - state.wasZ;
    const slows = Math.hypot(wayX, wayZ) < Math.hypot(state.wasX, state.wasZ);
    if (slows && wayX * byX + wayZ * byZ <= 0) {
      byX *= body.brake;
      byZ *= body.brake;
    }
    state.wasX = wayX;
    state.wasZ = wayZ;
    const posed = state.pose.on;
    this.follow(causes, look);
    // Coming out of a dash it brakes harder than the change of its speed says.
    if (posed && !state.pose.on) {
      byX -= causes.dashX * dashPose.brake;
      byZ -= causes.dashZ * dashPose.brake;
    }
    const size = Math.hypot(byX, byZ);
    if (size <= 0) return;
    // A turn right round is 2, and as much as there can be.
    const held = Math.min(1, 2 / size);
    state.throwX += byX * held;
    state.throwZ += byZ * held;
    // What stands on the floor leaves its load behind; what flies throws itself.
    const kick = (onFloor(causes.carriage) ? -heavy.startKick : body.startKick) * held;
    state.hips.knock(byX * kick, byZ * kick, body.mostKick);
    state.chest.knock(byX * kick * 0.75, byZ * kick * 0.75, body.mostKick);
  }

  /** Where a dash is by now, and whether it has just ended. */
  private follow(causes: Causes, look: BodyLook): void {
    const { state } = this;
    const { dash } = causes;
    if (dash !== null && (this.lastDash === null || dash < this.lastDash)) state.dashes += 1;
    this.lastDash = dash;
    const dashing = dash !== null && dash < causes.dashTime;
    if (this.dashing && !dashing) {
      this.brakeX = -causes.dashX * look.dashPose.brake;
      this.brakeZ = -causes.dashZ * look.dashPose.brake;
    }
    this.dashing = dashing;
    if (dash === null) state.pose.on = false;
    else poseDash(state.pose, causes, dash, look);
  }

  /** A hit throws it away from where it came from, and down onto its legs. */
  private strike({ dt, aim, hitX, hitZ, carriage }: Causes, { body, recoil }: BodyLook): void {
    const { state } = this;
    const most = body.mostKick;
    state.sinceHit += dt;
    if (hitX === 0 && hitZ === 0) return;
    const felt = fresh(state.sinceHit, recoil.freshMs);
    const { hitHips, hitChest, hitTurn, hitSink } = recoil;
    // It is over in the frame it lands: only getting up again takes time.
    const snap = felt * recoil.hitSnapDeg * RADIANS;
    state.hips.jolt(hitX * snap * 0.5, hitZ * snap * 0.5);
    state.chest.jolt(hitX * snap, hitZ * snap);
    // What stands on the floor is thrown against its load, so the other way about: see `lean`.
    const fling = felt * recoil.hitFling * (onFloor(carriage) ? -1 : 1);
    state.throwX += hitX * fling;
    state.throwZ += hitZ * fling;
    state.sinceHit = 0;
    state.hips.knock(hitX * felt * hitHips, hitZ * felt * hitHips, most);
    state.chest.knock(hitX * felt * hitChest, hitZ * felt * hitChest, most);
    const spins = Math.sin(aim) * hitZ - Math.cos(aim) * hitX;
    state.round.knock(spins * felt * hitTurn, most);
    state.sink.knock(felt * hitSink, most);
  }

  /** A shot runs from the gun through its shoulder, or straight down through the chest, into all of it. */
  private fire({ dt, aim, shot }: Causes, { body, recoil }: BodyLook): void {
    const { state } = this;
    const most = body.mostKick;
    const backX = -Math.sin(aim);
    const backZ = -Math.cos(aim);
    for (const place of GUN_PLACES) {
      state.since[place] += dt;
      const hard = shot[place];
      if (hard <= 0) continue;
      // One that fires fast is one long push, or the whole mech would shiver.
      const rested = fresh(state.since[place], recoil.freshMs);
      const felt = hard * (recoil.leastFelt + (1 - recoil.leastFelt) * rested);
      state.since[place] = 0;
      state.press = Math.min(1, state.press + (hard - felt) * 0.9);
      state.hips.knock(backX * felt * recoil.hips, backZ * felt * recoil.hips, most);
      state.chest.knock(backX * felt * recoil.chest, backZ * felt * recoil.chest, most);
      if (isSide(place)) state.round.knock(SIDE_SIGN[place] * felt * recoil.turn, most);
      // As far as it goes, whatever comes after: a gun is never pushed right through the shoulder.
      const gun = state.slides[place];
      const left = recoil.slidePx * Math.sqrt(hard) - gun.at;
      gun.speed = Math.max(gun.speed, left * pullOf(recoil.slideMs) * SLIDES);
    }
  }

  /** One small step of every spring, from the ground up. */
  private swing(causes: Causes, look: BodyLook): void {
    const { state } = this;
    const { body, recoil, dashPose } = look;
    const { spent } = causes;
    const { pose } = state;
    const dashPull = pullOf(dashPose.intoMs);
    state.into.step(pose.on ? 1 : 0, pose.on ? dashPull * 1.6 : pullOf(dashPose.outMs) * 1.6, 1);
    const keep = keptOver(body.throwMs);
    state.throwX *= keep;
    state.throwZ *= keep;
    state.press *= keptOver(recoil.pressMs);
    // Thrown back on its heels by a slow gun, until it has come to rest from that.
    const thrown = Math.max(spent.left, spent.right, spent.neck, spent.rack);
    const back = thrown * recoil.spentDeg * RADIANS;
    const stands = causes.fires ? recoil.standDeg * RADIANS : 0;
    const pressed = state.press * recoil.pressDeg * RADIANS;
    this.lean(causes, look, stands - back - pressed, dashPull);
    this.carry(causes, look, dashPull);
    this.turn(causes, look);
    const down = pose.on ? -pose.rise : causes.treadUp * look.heavy.sinkPx + back * 9;
    state.sink.step(
      down,
      pose.on ? dashPull : pullOf(body.sinkMs),
      pose.on ? 0.9 : body.sinkSettle,
    );
    this.hang(causes, look);
  }

  /** How far it wants to lean: into its way, into a change of it, and by `leans` toward its aim. The hips go there, and the rest after them. */
  private lean(causes: Causes, look: BodyLook, leans: number, dashPull: number): void {
    const { state } = this;
    const { body, heavy } = look;
    const { wayX, wayZ, aim, dashX, dashZ } = causes;
    const { pose, hips, chest } = state;
    const stands = onFloor(causes.carriage);
    // Lying right back from what it aims at, it would hide its own gun behind its knees.
    const retreats = Math.max(0, -(wayX * Math.sin(aim) + wayZ * Math.cos(aim)));
    const own = 1 - Math.min(1, retreats) * (1 - body.backShare);
    const run = (stands ? heavy.runDeg : body.runDeg) * RADIANS * own;
    const thrown = (stands ? -heavy.throwDeg : body.throwDeg) * RADIANS;
    let toX = wayX * run + state.throwX * thrown + Math.sin(aim) * leans;
    let toZ = wayZ * run + state.throwZ * thrown + Math.cos(aim) * leans;
    const most = body.mostDeg * RADIANS;
    const size = Math.sqrt(toX * toX + toZ * toZ);
    if (size > most) {
      toX *= most / size;
      toZ *= most / size;
    }
    if (pose.on) {
      // To the left of the way it goes, as the mech itself would say it.
      toX = dashX * pose.tip + dashZ * pose.roll;
      toZ = dashZ * pose.tip - dashX * pose.roll;
      hips.step(toX, toZ, dashPull, 0.85);
      chest.step(hips.x.at, hips.z.at, dashPull / 1.3, 0.85);
    } else {
      hips.step(toX, toZ, pullOf(body.hipMs), body.hipSettle);
      const curl = 1 + body.curl * (1 - Math.max(0, Math.min(1, state.into.at)));
      chest.step(hips.x.at * curl, hips.z.at * curl, pullOf(body.chestMs), body.chestSettle);
    }
    state.head.step(chest.x.at, chest.z.at, pullOf(body.neckMs), body.neckSettle);
  }

  /** What is under it: its legs are thrown the other way, and come forward to brake. */
  private carry({ dashX, dashZ }: Causes, { body, heavy }: BodyLook, dashPull: number): void {
    const { state } = this;
    const { pose, throwX, throwZ } = state;
    const legs = body.legDeg * RADIANS;
    state.legs.step(-throwX * legs, -throwZ * legs, pullOf(body.legMs), body.legSettle);
    const over = heavy.hullDeg * RADIANS;
    const nose = pose.on ? pose.hull : 0;
    const pull = pose.on ? dashPull * 0.85 : pullOf(heavy.hullMs);
    const toX = dashX * nose - throwX * over;
    state.hull.step(toX, dashZ * nose - throwZ * over, pull, heavy.hullSettle);
    const pushes = pose.on ? pose.stride : 0;
    state.stride.step(dashX * pushes, dashZ * pushes, dashPull * 0.85, 0.8);
  }

  /** How it comes round to its aim: the head first, then the chest. */
  private turn({ fires, holds, spent, wind }: Causes, { turning, recoil }: BodyLook): void {
    const { state } = this;
    state.gaze.step(state.aim, pullOf(turning.headMs), turning.headSettle);
    const chestMs = fires ? turning.firingMs : turning.chestMs;
    const settle = fires ? turning.firingSettle : turning.chestSettle;
    state.facing.step(state.aim, pullOf(chestMs), settle);
    const one = Number(holds.left) - Number(holds.right);
    // Above 0 its left shoulder is the one behind.
    const drawn = (wind.left - wind.right) * recoil.windDeg * RADIANS;
    const wound = (spent.right - spent.left) * 0.3 + drawn;
    const lead = -one * turning.leadDeg * RADIANS;
    state.round.step(lead + wound, pullOf(turning.leadMs), turning.leadSettle);
  }

  /** What hangs on it: its arms, its guns and what is on its back. */
  private hang(causes: Causes, { loose, turning, recoil }: BodyLook): void {
    const { state } = this;
    const { chest, pose, throwX, throwZ } = state;
    state.pack.step(chest.x.at, chest.z.at, pullOf(loose.packMs), loose.packSettle);
    state.whip.step(chest.x.at, chest.z.at, pullOf(loose.whipMs), loose.whipSettle);
    const trail = loose.armDeg * RADIANS;
    const far = pose.on ? trail * pose.armsBack : trail;
    const goX = pose.on ? causes.dashX : causes.wayX;
    const goZ = pose.on ? causes.dashZ : causes.wayZ;
    const toX = -goX * far - throwX * trail * 0.5;
    const toZ = -goZ * far - throwZ * trail * 0.5;
    const pull = pullOf(loose.armMs) * (pose.on ? 1.8 : 1);
    for (const side of SIDES) {
      // The two are never in step.
      const own = side === 'left' ? 1 : 0.86;
      state.arms[side].step(toX, toZ, pull * own, loose.armSettle);
      state.guns[side].step(state.aim, pullOf(turning.armMs) * own, turning.armSettle);
    }
    for (const place of GUN_PLACES) {
      const drawn = causes.waits[place] * recoil.spentPx;
      state.slides[place].step(drawn, pullOf(recoil.slideMs), recoil.slideSettle);
    }
  }
}
