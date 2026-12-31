import { winCharge, type Dash, type DashSettings } from './dash';

/**
 * A dash that springs off what it meets (Phase 12: a dash's `springs`): a wall
 * or cover it runs into throws it off again as a dash of its own, the other
 * way across what it met. The dash that did so wins its charge back, which
 * begins to come once it has sprung for the last time: see winCharge. It may
 * spring so many times before the next press. One that only brushes past slides
 * on.
 */

/** How squarely it must meet something to spring off it: 1 is head on, and 0 along it. */
const SQUARELY = 0.35;

/**
 * Springs a dash that meant to go (dx, dy) in this step and went (movedX,
 * movedY), if it met something and has a spring left. Returns whether it did.
 */
export function springOff(
  dash: Dash,
  settings: DashSettings,
  dx: number,
  dy: number,
  movedX: number,
  movedY: number,
): boolean {
  if (dash.sprung >= (settings.springs ?? 0)) return false;
  // What it was pushed back by points straight out of what it met.
  const backX = movedX - dx;
  const backY = movedY - dy;
  const back = Math.hypot(backX, backY);
  if (back < 1e-6) return false;
  const [outX, outY] = [backX / back, backY / back];
  const into = dash.dirX * outX + dash.dirY * outY;
  if (into > -SQUARELY) return false;
  dash.dirX -= 2 * into * outX;
  dash.dirY -= 2 * into * outY;
  dash.age = 0;
  dash.recharge = 0;
  if (dash.sprung === 0) winCharge(dash, 1, settings);
  dash.sprung += 1;
  return true;
}
