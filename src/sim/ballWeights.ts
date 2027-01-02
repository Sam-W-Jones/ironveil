import type { BallDef } from '../data/meleeSchemas';
import type { Point } from '../data/schemas';
import { isTarget, type Enemy } from './enemy';
import { moversMeet, type Mover } from './hits';
import { hurtId } from './pair';
import { stepsIn } from './time';
import type { World } from './world';

/** What a weight on a chain is, and what it and its chain meet: ball.ts swings it, and ballFlight.ts sends it out. */

/** One weight. */
export interface Weight extends Mover {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  /** What it has struck, and how far round it had gone by then, so that it strikes each once a turn. */
  struck: { id: number; at: number }[];
  /** It has flown out, and is on its way home. */
  back: boolean;
  /** It has burst, and does nothing more until it is home. */
  spent: boolean;
  /** How far round it had gone when it last gave guard: once a turn, whatever it meets. */
  gave: number;
}

export interface Ball {
  /** Steps it has been wound up. */
  wind: number;
  /** The way the first weight lies from the mech, and how far round it has gone since it began or last flew, in radians. */
  angle: number;
  turned: number;
  /** Where the weights are, while they are off the arm. */
  weights: Weight[];
  /** Where it flies to, and how many times as hard it strikes. Null while it swings. */
  thrown: Thrown | null;
  /** How much of your speed is in it, from 0 to 1: see carry.ts. */
  carried: number;
}

interface Thrown extends Point {
  readonly harder: number;
}

export const createBall = (): Ball => ({
  ...{ wind: 0, angle: 0, turned: 0 },
  ...{ weights: [], thrown: null, carried: 0 },
});

/** It hangs from the arm again. */
export function dropBall(ball: Ball): void {
  ball.wind = 0;
  ball.turned = 0;
  ball.weights.length = 0;
  ball.thrown = null;
  ball.carried = 0;
}

export const FULL_TURN = 2 * Math.PI;
/** It may strike the same enemy again once it is this share of a turn further on. */
export const ONCE = 0.7;

/** The share of its wind-up it has. */
export const ballShare = (ball: Ball, def: BallDef): number =>
  Math.min(1, ball.wind / Math.max(1, stepsIn(def.upMs)));

/** Whether a taut chain from the mech to a weight lies across an enemy, so that none is safe inside the swing. */
function onChain({ player }: World, { x, y }: Weight, enemy: Enemy): boolean {
  const [dx, dy] = [x - player.x, y - player.y];
  const [ex, ey] = [enemy.x - player.x, enemy.y - player.y];
  const share = (ex * dx + ey * dy) / Math.max(1, dx * dx + dy * dy);
  if (share < 0 || share > 1) return false;
  return Math.hypot(ex - dx * share, ey - dy * share) < enemy.def.radius;
}

/** The enemies a weight, or its chain as it swings, meets in this step that it has not struck already. */
export const meets = (
  world: World,
  weight: Weight,
  radius: number,
  enemies: readonly Enemy[],
  chain = false,
): Enemy[] => {
  const found: Enemy[] = [];
  const known = new Set(weight.struck.map(({ id }) => id));
  for (const enemy of enemies) {
    if (!isTarget(enemy, world.tuning.enemies) || known.has(hurtId(enemy))) continue;
    const met = moversMeet(weight, enemy, radius + enemy.def.radius);
    if (!met && !(chain && onChain(world, weight, enemy))) continue;
    known.add(hurtId(enemy));
    found.push(enemy);
  }
  return found;
};
