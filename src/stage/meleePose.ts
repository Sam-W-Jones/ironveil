import { ballShare } from '../sim/ball';
import { maulShare } from '../sim/maul';
import { stepsIn } from '../sim/time';
import { chargeShare, type Gun, type GunSettings } from '../sim/weapon';
import { closed } from './footwork';
import { swingOf } from './mechShow';

/** How an arm is held as it strikes: 1 is raised and drawn back, 0 at the aim and -1 carried through. */

/** How long an arm takes to come back from a blow, in steps. */
const BACK = 14;
/** How quickly it follows, in seconds. */
const FOLLOW = 0.03;

/** Where the arm should be now. */
function wanted(gun: Gun, arm: GunSettings): number {
  const { ball, pile, maul, saw } = gun;
  if (arm.ball) {
    if (ball.thrown) return ball.weights.some(({ back }) => !back) ? -0.8 : -0.2;
    // Raised, and turning over with the weight.
    return ball.wind > 0
      ? 0.35 + 0.25 * ballShare(ball, arm.ball) * (1 + 0.4 * Math.sin(ball.angle))
      : 0;
  }
  if (arm.pile) {
    const charge = chargeShare(gun, arm);
    if (charge > 0) return 0.35 * charge;
    return pile.age === null ? 0 : -0.9 * Math.max(0, 1 - pile.age / BACK);
  }
  if (arm.maul) {
    const share = maulShare(maul, arm.maul);
    // Up for two thirds of it, and then down.
    if (share !== null) return share < 0.66 ? share / 0.66 : 1 - ((share - 0.66) / 0.34) * 2;
    const since = (gun.sinceShot ?? Infinity) - stepsIn(arm.maul.fallMs);
    return -Math.max(0, 1 - Math.max(0, since) / BACK);
  }
  if (arm.saw) return saw.on !== null ? -0.22 : 0;
  return 0;
}

/** An arm's swing in this frame, `dt` seconds after it was `now`. */
export function swingNow(now: number, gun: Gun, arm: GunSettings | null, dt: number): number {
  if (!arm) return 0;
  if (arm.sweep) return swingOf(gun.sweep.age, arm.sweep.ms);
  return now + (wanted(gun, arm) - now) * closed(dt, FOLLOW);
}
