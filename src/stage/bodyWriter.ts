import type { BodyMotion } from '../models/bodyMotion';
import { SIDE_SIGN, SIDES, type Motion, type Side } from '../models/motion';
import { onFloor, type BodyLook, type Causes } from './bodyCauses';
import type { BodyState } from './bodyState';
import { createIdle, idleOf, type Idle } from './idleBody';

/**
 * Turns the springs of a body, which know only the stage's directions, into
 * the bends of its joints, which go by the way its legs and its chest face.
 */

const RADIANS = Math.PI / 180;
const FULL_TURN = Math.PI * 2;
/** The most a neck, a chest and an arm are bent by all this, in radians: past that they would go through each other. */
const MOST = {
  nod: 1,
  cant: 0.6,
  chest: 0.95,
  /** The chest of one on the floor, as what carries it goes over with it. */
  bowed: 0.55,
  look: 1.25,
  ahead: 1.5,
  out: 1.2,
  whip: 0.9,
} as const;
/** How far an arm with a gun may come in to the side of the body, how far out one with nothing in it stays, clear of the thigh, and how far its elbow bends as it swings, in radians. */
const IN = 0.2;
const CLEAR = 0.2;
const BENT = 0.95;

const within = (value: number, most: number): number => Math.max(-most, Math.min(most, value));
const mix = (a: number, b: number, share: number): number => a + (b - a) * share;

/** The way the legs face, and how much of everything is written. Used by one body after another. */
const by = { sin: 0, cos: 1, ahead: 0, share: 1, posed: 0, flies: 1, leanX: 0, leanZ: 0 };
const idle = createIdle();

/** How far (x, z) goes the way the legs face, and to their left. */
const forwardOf = (x: number, z: number): number => x * by.sin + z * by.cos;
const leftOf = (x: number, z: number): number => x * by.cos - z * by.sin;

/** Writes a body into a motion whose legs face `legs`, and whose walk, twist and flight are done. */
export function writeBody(
  state: BodyState,
  motion: Motion,
  legs: number,
  causes: Causes,
  look: BodyLook,
): void {
  by.sin = Math.sin(legs);
  by.cos = Math.cos(legs);
  by.ahead = state.clock.left;
  by.share = look.body.amount;
  by.posed = Math.max(0, Math.min(1, state.into.seen(by.ahead))) * Math.min(1, by.share);
  by.flies = onFloor(causes.carriage) ? 0 : 1;
  // How far it leans already, as it hangs from its thrusters.
  by.leanX = motion.leanForward * by.sin + motion.leanSide * by.cos;
  by.leanZ = motion.leanForward * by.cos - motion.leanSide * by.sin;
  idleOf(idle, causes.time, state.still, look.idle);
  writeTrunk(state, motion, causes, look);
  writeHead(state, motion, legs, look);
  writeLegs(state, motion);
  writeUnder(state, motion.body, causes, look);
  writeArms(state, motion, causes, look, idle);
}

/** Its lean, from the hips up, and the turn of its shoulders. */
function writeTrunk(state: BodyState, motion: Motion, causes: Causes, look: BodyLook): void {
  const { body } = motion;
  const { pose, hips, chest } = state;
  const { ahead, share, flies } = by;
  // One on the floor does not go over: what carries it does, and the rest is in its waist.
  const hipX = hips.x.seen(ahead) * share * flies;
  const hipZ = hips.z.seen(ahead) * share * flies;
  body.tipForward = forwardOf(hipX, hipZ);
  body.tipSide = leftOf(hipX, hipZ) + idle.side * share * flies;
  const bendX = chest.x.seen(ahead) * share - hipX;
  const bendZ = chest.z.seen(ahead) * share - hipZ;
  // The way it turns is a way to lean, as on a bicycle.
  const turns = within(state.facing.speed / FULL_TURN, 1.5);
  const swerve = turns * look.turning.leanDeg * RADIANS * share;
  const most = flies ? MOST.chest : MOST.bowed;
  const forward = within(forwardOf(bendX, bendZ), most);
  const side = within(leftOf(bendX, bendZ) - swerve - idle.side * share * 1.6, most);
  // All of that is in the directions of a mech that is not spun: a spin turns them under it.
  const spin = pose.on ? pose.spin * flies : 0;
  const sin = Math.sin(spin);
  const cos = Math.cos(spin);
  body.spin = spin;
  body.steady = causes.fires ? 1 : 0;
  body.bendForward = forward * cos + side * sin;
  body.bendSide = side * cos - forward * sin;
  const { leanForward, leanSide } = motion;
  motion.leanForward = leanForward * cos + leanSide * sin;
  motion.leanSide = leanSide * cos - leanForward * sin;
  body.round = state.round.seen(ahead) * mix(share, 1, 0.3) + idle.turn * share;
  body.width = pose.on ? pose.width : 1;
  body.height = pose.on ? pose.height : 1;
}

/** The neck gives back what it can of all that, late, and looks where the mech aims. */
function writeHead(state: BodyState, motion: Motion, legs: number, look: BodyLook): void {
  const { body } = motion;
  const { ahead, share, leanX, leanZ } = by;
  const face = motion.twist + legs + body.round;
  const sin = Math.sin(face);
  const cos = Math.cos(face);
  const back = look.body.gaze;
  const x = -(state.head.x.seen(ahead) * share + leanX) * back;
  const z = -(state.head.z.seen(ahead) * share + leanZ) * back;
  body.nod = within(x * sin + z * cos, MOST.nod) + idle.nod * share;
  body.cant = within(x * cos - z * sin, MOST.cant);
  const looks = state.gaze.seen(ahead) - state.faces - body.round;
  motion.look = within(looks, MOST.look) * mix(share, 1, 0.5) + idle.look * share;
}

/** The legs of one that hangs from its thrusters. */
function writeLegs(state: BodyState, { body, flight }: Motion): void {
  const { pose } = state;
  const { ahead, share, posed } = by;
  const x = state.legs.x.seen(ahead) * share;
  const z = state.legs.z.seen(ahead) * share;
  // They hang from the hips of a body that is tipped, and what they hang by is not.
  const usual = forwardOf(x, z) + body.tipForward;
  const across = leftOf(x, z) + body.tipSide;
  // One leg leads, and then the other, dash for dash.
  const leads: Side = state.dashes % 2 === 0 ? 'left' : 'right';
  for (const side of SIDES) {
    const leg = flight.legs[side];
    const held = side === leads ? pose.lead : pose.rear;
    leg.throwAhead = mix(usual, held.ahead - leg.ahead, posed);
    leg.throwAcross = mix(across, pose.sweep - leg.across, posed);
    leg.tuck = held.tuck * posed;
  }
}

/** What carries it, and what hangs on its back. */
function writeUnder(state: BodyState, body: BodyMotion, causes: Causes, look: BodyLook): void {
  const { pose, pack, whip, chest, hull, stride } = state;
  const { ahead, share, flies } = by;
  body.shiftX = body.shiftZ = 0;
  body.shiftY = (-state.sink.seen(ahead) / look.stage.modelScale) * share;
  const packX = (pack.x.seen(ahead) - chest.x.seen(ahead)) * share * 1.6;
  const packZ = (pack.z.seen(ahead) - chest.z.seen(ahead)) * share * 1.6;
  const most = look.loose.packDeg * RADIANS;
  body.trailBack = -within(forwardOf(packX, packZ), most);
  body.trailSide = -within(leftOf(packX, packZ), most);
  const whipX = (whip.x.seen(ahead) - chest.x.seen(ahead)) * share * look.loose.whip;
  const whipZ = (whip.z.seen(ahead) - chest.z.seen(ahead)) * share * look.loose.whip;
  body.whipBack = -within(forwardOf(whipX, whipZ), MOST.whip);
  body.whipSide = -within(leftOf(whipX, whipZ), MOST.whip);
  const stands = 1 - flies;
  const hullX = hull.x.seen(ahead) * share * stands;
  const hullZ = hull.z.seen(ahead) * share * stands;
  body.hullForward = forwardOf(hullX, hullZ);
  const sway = causes.treadSide * look.heavy.swayDeg * RADIANS * share * stands;
  body.hullSide = leftOf(hullX, hullZ) + sway;
  body.tuck = pose.on ? pose.tuck * Math.min(1, share) : 0;
  body.carried = pose.on && (pose.tuck > 0 || pose.stride !== 0) ? 1 : 0;
  const strideX = stride.x.seen(ahead) * share;
  const strideZ = stride.z.seen(ahead) * share;
  body.strideBack = forwardOf(strideX, strideZ);
  body.strideSide = leftOf(strideX, strideZ);
}

/** Its arms: one that holds a gun, or is held clear of what carries the mech, mostly goes with the body, and any other goes where it is thrown. */
function writeArms(
  state: BodyState,
  { body, arms }: Motion,
  causes: Causes,
  look: BodyLook,
  { lower }: Idle,
): void {
  const { chest, pose } = state;
  const { ahead, share, posed } = by;
  const face = state.faces + body.round;
  const sin = Math.sin(face);
  const cos = Math.cos(face);
  const thrown = Math.min(1, Math.hypot(state.throwX, state.throwZ));
  const flung = thrown * look.loose.armOutDeg * RADIANS * share + pose.armsOut * posed;
  const hit = Math.max(0, 0.35 - state.sinceHit) * 1.1;
  // Coming out of a scene its arms go where a fight has them, rather than be there at once.
  const own = share * state.awake;
  for (const side of SIDES) {
    const arm = body.arms[side];
    const held = causes.holds[side] || arms[side].rest > 0;
    const swing = state.arms[side];
    // How far the arm is from hanging straight down, less what the chest under it leans.
    const x = (swing.x.seen(ahead) + chest.x.seen(ahead)) * share;
    const z = (swing.z.seen(ahead) + chest.z.seen(ahead)) * share;
    const loose = held ? 0.3 : 1;
    arm.ahead = within((x * sin + z * cos) * loose, MOST.ahead);
    const out = within(SIDE_SIGN[side] * (x * cos - z * sin) * loose, MOST.out);
    arm.out = Math.max(held ? -IN : CLEAR * own, out + flung * loose);
    // Swung straight out it would pass for a leg.
    arm.bend = held ? 0 : Math.min(1, Math.hypot(arm.ahead, arm.out)) * BENT;
    arm.shrug = (causes.charge[side] * 0.16 + hit) * share;
    arm.thrust = -state.slideOf(side) * 0.02 * share;
    arm.turn = (state.gunFaces(side) - state.faces) * share + body.spin * (1 - body.steady);
    arm.dip = (look.turning.readyDip * RADIANS + lower[side]) * own;
  }
}
