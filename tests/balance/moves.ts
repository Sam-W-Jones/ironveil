import type { MechStats } from '../../src/sim/build';
import {
  createPlayer,
  NO_INPUT,
  stepPlayer,
  type Player,
  type PlayerInput,
} from '../../src/sim/player';
import { stepsIn } from '../../src/sim/time';
import type { World } from '../../src/sim/world';
import { createPlan, type Plan } from './check';

/** The ways the pilot can go, and where each would take the mech, by the simulation's own movement. */

export const DIRECTIONS = 16;

/** One input for each way to walk: 0 to 15 round the compass, and 16 to stand still. */
const WALK: PlayerInput[] = Array.from({ length: DIRECTIONS + 1 }, (_, i) =>
  i === DIRECTIONS
    ? NO_INPUT
    : {
        ...NO_INPUT,
        moveX: Math.cos((i * 2 * Math.PI) / DIRECTIONS),
        moveY: Math.sin((i * 2 * Math.PI) / DIRECTIONS),
      },
);
const DASH: PlayerInput[] = WALK.map((input) => ({ ...input, dash: true }));
export const STAND = DIRECTIONS;

/** A stand-in mech, so that trying a path leaves the real one alone. */
let ghost: Player | null = null;

export interface Try {
  readonly way: number;
  readonly dash: boolean;
  readonly plan: Plan;
}

/** The input for a way, once, with a dash if it is one. */
export const inputFor = (way: number, dash: boolean): PlayerInput => (dash ? DASH[way] : WALK[way]);

/**
 * Walks the ghost from where the mech is, holding `way` (and dashing first
 * if asked) for `plan.steps` steps. Returns false if a dash was asked for
 * and could not begin.
 */
export function walkPlan(
  world: World,
  stats: MechStats,
  way: number,
  dash: boolean,
  pace: number,
  plan: Plan,
): boolean {
  const { player, arena } = world;
  ghost ??= createPlayer(player, player.build);
  const g = ghost;
  g.x = g.prevX = player.x;
  g.y = g.prevY = player.y;
  [g.vx, g.vy, g.aim] = [player.vx, player.vy, player.aim];
  Object.assign(g.dash, player.dash);
  const { armour } = player;
  const spared = stepsIn(stats.armour.hitInvulnMs);
  const invuln = stepsIn(stats.dash.invulnMs);
  plan.xs[0] = g.x;
  plan.ys[0] = g.y;
  for (let k = 1; k <= plan.steps; k++) {
    stepPlayer(g, k === 1 ? inputFor(way, dash) : WALK[way], arena, stats, pace);
    if (k === 1 && dash && g.dash.age !== 0) return false;
    plan.xs[k] = g.x;
    plan.ys[k] = g.y;
    const hurtAgo = armour.sinceHit === null ? Infinity : armour.sinceHit + k;
    const dashing = g.dash.age !== null && g.dash.age < invuln;
    plan.safe[k] = dashing || hurtAgo < spared ? 1 : 0;
  }
  return true;
}

export const newPlan = createPlan;
