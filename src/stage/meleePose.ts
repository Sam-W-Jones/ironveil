import { ballShare } from '../sim/ballWeights';
import { maulShare } from '../sim/maul';
import { stepsIn } from '../sim/time';
import { readyShare, type Gun, type GunSettings } from '../sim/weapon';
import { closed } from './footwork';
import { swingOf } from './mechShow';

/** How an arm is held as it strikes: 1 is raised and drawn back, 0 at the aim and -1 carried through. */

/** How long an arm is carried through by its blow before it is hauled back, in steps. */
const THROUGH = 8;
/** How quickly it follows, in seconds, and how quickly as it strikes. */
const FOLLOW = 0.03;
const STRIKE = 0.012;
/** How far back it is held once it is ready, and how long that lasts with nothing struck, in steps. */
const COCKED = { pile: 0.4, maul: 0.7 };
const EASES = 150;

/** Where the arm should be now. */
function wanted(gun: Gun, arm: GunSettings): number {
  const { ball, pile, maul, saw } = gun;
  if (arm.ball) {
    if (ball.thrown) return ball.weights.some(({ back }) => !back) ? -0.9 : 0.5;
    // Raised, and turning over with the weight.
    return ball.wind > 0
      ? 0.35 + 0.25 * ballShare(ball, arm.ball) * (1 + 0.4 * Math.sin(ball.angle))
      : 0;
  }
  // Its blow goes straight ahead, so it is held level for that, and not carried through.
  if (arm.pile) return pile.age === null ? 0 : hauled(gun, arm, pile.age, COCKED.pile, 0);
  if (arm.maul) {
    const share = maulShare(maul, arm.maul);
    // Up in the first instant of it, and then down.
    if (share !== null) return share < 0.3 ? 1 : 1 - ((share - 0.3) / 0.7) * 2;
    if (gun.sinceShot === null) return 0;
    return hauled(gun, arm, gun.sinceShot - stepsIn(arm.maul.fallMs), COCKED.maul, -1);
  }
  if (arm.saw) return saw.on !== null ? -0.22 : 0;
  return 0;
}

/**
 * How far the whole torso is drawn back behind an arm that strikes one slow blow,
 * from 1 to 0, and below that how far it has gone through with it. 0 for any
 * other arm.
 */
export function windOf(gun: Gun, arm: GunSettings | null): number {
  if (!arm?.pile && !arm?.maul) return 0;
  const { age } = gun.pile;
  if (arm.pile && age !== null && age < THROUGH) return -1;
  const at = wanted(gun, arm);
  return at > 0 ? at / (arm.pile ? COCKED.pile : 1) : at;
}

/** Where an arm is `since` steps after its blow: where that `ended`, hauled back as it comes ready, held there, and eased at last. */
function hauled(gun: Gun, arm: GunSettings, since: number, cocked: number, ended: number): number {
  if (since < THROUGH) return ended;
  const ready = readyShare(gun, arm) ?? 1;
  const beat = since / Math.max(0.01, ready);
  const from = ready < 1 ? THROUGH / Math.max(THROUGH + 1, beat) : 0;
  const share = Math.min(1, Math.max(0, (ready - from) / (1 - from)));
  const eased = Math.max(0, Math.min(1, 1 - (since - EASES) / 30));
  return (ended + (cocked - ended) * share * share * (3 - 2 * share)) * eased;
}

/** An arm's swing in this frame, `dt` seconds after it was `now`. */
export function swingNow(now: number, gun: Gun, arm: GunSettings | null, dt: number): number {
  if (!arm) return 0;
  if (arm.sweep) return swingOf(gun.sweep.age, arm.sweep.ms);
  const to = wanted(gun, arm);
  return now + (to - now) * closed(dt, to < -0.5 ? STRIKE : FOLLOW);
}
