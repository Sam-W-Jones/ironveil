import type { ChargeDef, PairDef, Point } from '../data/schemas';
import type { Tuning } from '../config/tuning';
import type { Arena } from './arena';
import { bodyFits } from './body';
import { attacksOf, isTarget, restAfter, type Enemy, type EnemyContext } from './enemy';
import { stepsIn } from './time';
import { prepare } from './windups';

/**
 * Two bodies with one health (plan, Phase 10: the Twain). Each is an enemy of
 * its own, so everything draws, points at and stops at either. What hurts one
 * hurts both: see harm in enemyHits.ts. The second counts as called in by the
 * first, so one kill is counted, and one fall and its loot come of it.
 *
 * One comes close while the other keeps off, and every so often they change
 * places, after a sign. In some phases they run across to do it.
 */

/** What the two of a pair share. */
export interface Pair {
  /** The first one's id. A bullet that has hit either remembers this one. */
  readonly id: number;
  /** Whether the first is the one that comes close now, and not the second. */
  firstNear: boolean;
  /** Steps since they last changed places. */
  age: number;
  /** Steps into the sign that they are about to, or null outside one. */
  sign: number | null;
  /** Whether they are on their way across. */
  crossing: boolean;
}

export const createPair = (id: number): Pair => ({
  id,
  firstNear: true,
  age: 0,
  sign: null,
  crossing: false,
});

/** Longer than any room: a crossing ends at the other's place. */
const FAR = 4000;
/** How many places round the first the second may be set down at. */
const PLACES = 24;

/** The number that stands for an enemy where something may hurt each only once: one for both of a pair. */
export const hurtId = ({ id, pair }: Enemy): number => pair?.id ?? id;

/** The other of a pair, or undefined for an enemy that has none. */
export const partnerOf = (enemy: Enemy, enemies: readonly Enemy[]): Enemy | undefined =>
  enemy.pair ? enemies.find((other) => other !== enemy && other.pair === enemy.pair) : undefined;

/** Whether it is the second of a pair, which counts for nothing of its own. */
export const isSecond = ({ id, pair }: Enemy): boolean => pair !== null && id !== pair.id;

/** How the pair in this phase acts, or undefined for an enemy that is none. */
export const pairDefOf = ({ def, phase }: Enemy): PairDef | undefined =>
  phase === 0 ? def.pair : def.phases[phase - 1].pair;

/** Whether an enemy begins nothing new, since it and its partner are about to change places. */
export function isChangingPlaces(enemy: Enemy): boolean {
  const { pair } = enemy;
  const def = pairDefOf(enemy);
  if (!pair || !def) return false;
  return pair.sign !== null || pair.crossing || pair.age >= stepsIn(def.swapMs);
}

/** Whether an enemy holds still to show that it is about to change places. */
export const isSigning = ({ pair }: Enemy): boolean => pair !== null && pair.sign !== null;

/** How far through the sign it is, from 0 to 1, or null outside one. */
export function swapShare(enemy: Enemy): number | null {
  const { pair } = enemy;
  const def = pairDefOf(enemy);
  if (!pair || !def || pair.sign === null) return null;
  return Math.min(1, pair.sign / Math.max(1, stepsIn(def.signMs)));
}

/** Makes each enemy's first attack due in `waitMs`, and that of the one that keeps off a little later. */
export function dueIn(enemy: Enemy, waitMs: number): void {
  const attacks = attacksOf(enemy);
  const { pair } = enemy;
  const isNear = !pair || (enemy.id === pair.id) === pair.firstNear;
  const offset = isNear ? 0 : (pairDefOf(enemy)?.offsetMs ?? 0);
  enemy.next = 0;
  enemy.last = attacks.length - 1;
  const rest = restAfter(enemy, attacks[enemy.last]);
  enemy.idle = Math.ceil(rest) - Math.ceil(stepsIn(waitMs + offset));
}

/** Starts the time to the next change of places again, as when a new phase begins. */
export function restartPair(pair: Pair): void {
  pair.age = 0;
  pair.sign = null;
  pair.crossing = false;
}

/** Runs every pair's changes of place for one step, before either of it moves. */
export function stepPairs(context: EnemyContext): void {
  for (const first of context.enemies) {
    if (!first.pair || isSecond(first) || !isTarget(first, context.settings)) continue;
    const second = partnerOf(first, context.enemies);
    const def = pairDefOf(first);
    if (second && def) stepPair(first.pair, def, [first, second], context);
  }
}

function stepPair(
  pair: Pair,
  def: PairDef,
  both: readonly [Enemy, Enemy],
  context: EnemyContext,
): void {
  const isBusy = both.some(({ attack }) => attack !== null);
  pair.age += 1;
  if (pair.crossing) {
    if (isBusy) return;
    restartPair(pair);
    for (const one of both) dueIn(one, 0);
    return;
  }
  if (pair.sign === null) {
    if (isBusy || pair.age < stepsIn(def.swapMs)) return;
    pair.sign = 0;
    if (def.cross) beginCrossing(def.cross, def.signMs, both, context);
    else context.tally.warnings += 1;
    return;
  }
  pair.sign += 1;
  if (pair.sign < stepsIn(def.signMs)) return;
  pair.firstNear = !pair.firstNear;
  // Each has the other's attacks from here on, and there may be fewer of them.
  for (const one of both) one.next = one.last = 0;
  if (def.cross) {
    pair.sign = null;
    pair.crossing = true;
  } else {
    restartPair(pair);
    for (const one of both) dueIn(one, 0);
  }
}

/** Each winds up to run to where the other stands. The lanes they show are the sign. */
function beginCrossing(
  cross: NonNullable<PairDef['cross']>,
  signMs: number,
  [first, second]: readonly [Enemy, Enemy],
  context: EnemyContext,
): void {
  const attack: ChargeDef = {
    ...cross,
    kind: 'charge',
    distance: FAR,
    swerveDeg: 0,
    windupMs: signMs,
    // To the other's place, and not to you.
    lockMs: signMs,
    cooldownMs: 0,
    minRange: 0,
    needsSight: false,
  };
  const angle = Math.atan2(second.y - first.y, second.x - first.x);
  const goal = Math.hypot(second.x - first.x, second.y - first.y);
  for (const [one, facing] of [
    [first, angle],
    [second, angle + Math.PI],
  ] as const) {
    one.facing = facing;
    one.goal = goal;
    prepare(one, attack, context);
  }
}

/**
 * Where the second of a pair is set down: beside the first, seen from you,
 * and no nearer to you than a boss may be. Failing that, the place farthest
 * from you that fits it, or right on the first, which it then moves off.
 */
export function placeBeside(
  first: Point,
  radius: number,
  { arena, target, settings }: { arena: Arena; target: Point; settings: Tuning['enemies'] },
): Point {
  const across = Math.atan2(target.y - first.y, target.x - first.x) + Math.PI / 2;
  let best: Point = { x: first.x, y: first.y };
  let farthest = -1;
  for (let k = 0; k < PLACES; k++) {
    // To one side, then to the other, and then on round from both.
    const angle = across + (k % 2) * Math.PI + (Math.floor(k / 2) * 2 * Math.PI) / PLACES;
    const spot = {
      x: first.x + Math.cos(angle) * settings.pairGap,
      y: first.y + Math.sin(angle) * settings.pairGap,
    };
    if (!bodyFits(spot, radius, arena)) continue;
    const away = Math.hypot(spot.x - target.x, spot.y - target.y);
    if (away >= settings.bossNear) return spot;
    if (away <= farthest) continue;
    best = spot;
    farthest = away;
  }
  return best;
}
