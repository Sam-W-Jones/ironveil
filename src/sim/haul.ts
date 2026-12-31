import type { Point } from '../data/schemas';
import { bodyFits, moveBody } from './body';
import type { MechStats } from './build';
import { isTarget, type Enemy } from './enemy';
import { hurtId } from './pair';
import { STEPS_PER_SECOND, stepsIn } from './time';
import type { World } from './world';

/**
 * Something carries the mech along (Phase 12): a hook's line or a rush, to an
 * enemy or to a place. Walls and cover stop it as they stop a walk, so it can
 * end nowhere the mech could not have walked to. A dash breaks out of it. Who
 * began it says what comes of the arrival, once `ended` is set.
 */
export interface Haul {
  readonly by: 'hook' | 'rush';
  /** Where to, or what it follows: an enemy, by its number. */
  readonly to: Point;
  readonly target: number | null;
  /** Where it ends beside that enemy, from its centre: a way of its own, or null to stop on the near side. */
  readonly beyond: Point | null;
  /** In pixels a second. */
  readonly speed: number;
  /** Whether nothing can hit the mech on the way. */
  readonly safe: boolean;
  /** Steps it may still take. */
  left: number;
  /** The way it last went, in radians. */
  angle: number;
  /** Null while it lasts: then whether it got there, or something stopped or lost it. */
  ended: 'there' | 'stopped' | null;
}

/** A way that gets less than this share of a step is blocked. */
const BLOCKED_SHARE = 0.35;

/** How far the mech stops from an enemy, centre to centre. */
export const besideIt = ({ tuning }: World, stats: MechStats, enemy: Enemy): number =>
  enemy.def.radius + stats.player.bodyRadius + tuning.melee.gap;

/** The living enemy with this number, or undefined. Of a pair, the first. */
export const enemyBy = ({ enemies, tuning }: World, id: number | null): Enemy | undefined =>
  id === null
    ? undefined
    : enemies.find((enemy) => hurtId(enemy) === id && isTarget(enemy, tuning.enemies));

/** Sets the mech going, in place of whatever carried it before. */
export function startHaul(
  { player, tuning }: World,
  haul: Pick<Haul, 'by' | 'to' | 'target' | 'speed' | 'safe'> & Partial<Pick<Haul, 'beyond'>>,
): void {
  const { x, y } = haul.to;
  player.haul = {
    ...{ beyond: null, ...haul, to: { x, y } },
    left: Math.ceil(stepsIn(tuning.melee.haulMs)),
    angle: Math.atan2(y - player.y, x - player.x),
    ended: null,
  };
}

/** Whether something is carrying the mech now. */
export const isHauled = (haul: Haul | null): boolean => haul !== null && haul.ended === null;

/** Whether what carries it also keeps it from every hit. */
export const isHauledSafe = (haul: Haul | null): boolean => isHauled(haul) && haul?.safe === true;

/** Where the mech could come out on the far side of an enemy, from its centre, or null with no room there. */
export function farSide(world: World, stats: MechStats, enemy: Enemy): Point | null {
  const { player, arena } = world;
  const angle = Math.atan2(enemy.y - player.y, enemy.x - player.x);
  const far = besideIt(world, stats, enemy);
  const off = { x: Math.cos(angle) * far, y: Math.sin(angle) * far };
  const at = { x: enemy.x + off.x, y: enemy.y + off.y };
  return bodyFits(at, stats.player.bodyRadius, arena) ? off : null;
}

/** Carries the mech one step on. It runs after the walk, which stands still meanwhile. */
export function stepHaul(world: World, stats: MechStats): void {
  const { player, arena } = world;
  const { haul } = player;
  if (!haul || haul.ended) return;
  if (player.dash.age === 0) {
    player.haul = null;
    return;
  }
  const enemy = enemyBy(world, haul.target);
  if (haul.target !== null && !enemy) {
    haul.ended = 'stopped';
    return;
  }
  const { beyond } = haul;
  const to = !enemy
    ? haul.to
    : beyond
      ? { x: enemy.x + beyond.x, y: enemy.y + beyond.y }
      : { x: enemy.x, y: enemy.y };
  const dx = to.x - player.x;
  const dy = to.y - player.y;
  const distance = Math.hypot(dx, dy);
  const rest = distance - (enemy && !beyond ? besideIt(world, stats, enemy) : 0);
  haul.left -= 1;
  if (rest > 0) {
    const stride = Math.min(rest, haul.speed / STEPS_PER_SECOND);
    const { x, y } = player;
    haul.angle = Math.atan2(dy, dx);
    const share = stride / distance;
    moveBody(player, dx * share, dy * share, stats.player.bodyRadius, arena);
    const moved = Math.hypot(player.x - x, player.y - y);
    if (moved < stride * BLOCKED_SHARE) haul.ended = 'stopped';
    if (rest > stride) {
      if (haul.left <= 0) haul.ended = 'stopped';
      return;
    }
  }
  haul.ended = 'there';
}
