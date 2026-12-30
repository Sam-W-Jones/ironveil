import type { AttackDef, FireDef, PatternDef } from '../data/schemas';
import type { Enemy, EnemyContext, EnemyWarning } from './enemy';
import { laneOf, swerveOf, trailOf } from './lanes';
import { spreadOffset } from './patterns';
import { clearRun } from './sight';
import { stepsIn } from './time';

/**
 * How an attack comes: its windup, the warning it shows, the aim that locks
 * in the last part of it, and its end. attacks.ts and charges.ts say what it
 * does in between.
 */

/** Longer than any room, for a shot with no range. */
const FAR = 4000;

/** A windup in whole steps: the attack comes this many after it begins. */
export const windupSteps = ({ windupMs }: Pick<AttackDef, 'windupMs'>): number =>
  Math.ceil(stepsIn(windupMs));

/** The windup and the lock of the attack under way. A charge that follows another has its own. */
export function timesOf({ attack, chain }: Enemy): Pick<AttackDef, 'windupMs' | 'lockMs'> | null {
  if (attack?.kind !== 'charge' || chain === 0) return attack;
  return attack.again?.[chain - 1] ?? attack;
}

/** Whether its aim holds still in the coming step, so it neither turns nor follows you. */
export function isLocked(enemy: Enemy): boolean {
  const times = timesOf(enemy);
  if (!times || times.lockMs <= 0) return false;
  const { windup } = enemy;
  return windup === null || windupSteps(times) - windup - 1 < stepsIn(times.lockMs);
}

/** Whether it stays where it is in the coming step: it is winding up, or firing something it stands still for. */
export const isRooted = ({ attack, windup }: Enemy): boolean =>
  windup !== null || (attack?.kind === 'fire' && attack.still);

/** Begins an attack: settles how far off its aim will be, and starts its windup, which may be none. */
export function prepare(enemy: Enemy, attack: AttackDef, context: EnemyContext): void {
  const { rng, tally, arena } = context;
  enemy.attack = attack;
  enemy.windup = 0;
  enemy.skew = 0;
  if (attack.kind === 'fire' && attack.spreadDeg > 0) {
    enemy.skew = radians(attack.spreadDeg) * (2 * rng.next() - 1);
  } else if (attack.kind === 'charge') {
    enemy.skew = swerveOf(enemy, attack, arena, rng);
  }
  if (windupSteps(attack) === 0) return;
  tally.warnings += 1;
  enemy.warning = { kind: warningOf(attack), angle: enemy.facing, length: 0, width: 0, share: 0 };
}

function warningOf(attack: AttackDef): EnemyWarning['kind'] {
  if (attack.kind === 'charge') return 'lane';
  if (attack.kind === 'summon') return 'glow';
  return attack.stamp ? 'stamp' : attack.warning;
}

/** Brings the warning up to date: it shows what would happen if the attack came now. */
export function warn(enemy: Enemy, attack: AttackDef, { arena, content }: EnemyContext): void {
  const { warning, def } = enemy;
  if (!warning) return;
  warning.share = (enemy.windup ?? 0) / windupSteps(timesOf(enemy) ?? attack);
  if (attack.kind === 'charge') {
    warning.angle = enemy.facing + enemy.skew;
    warning.length = laneOf(enemy, attack, warning.angle, arena);
    warning.width = 2 * def.radius;
    // Only what stops it short sends anything back.
    if (attack.burst !== undefined) warning.bursts = warning.length < attack.distance;
    if (attack.trail) {
      const length = Math.min(warning.length, trailOf(enemy));
      warning.trail = { everyPx: attack.trail.everyPx, length };
    }
  } else if (attack.kind === 'fire') {
    const pattern = patternOf(attack, content.patterns);
    warning.angle = headingOf(enemy, pattern);
    if (warning.kind === 'line') {
      showLines(enemy, warning, pattern, arena);
    } else if (attack.stamp) {
      warning.length = attack.stamp.radius;
      warning.width = 2 * attack.stamp.radius;
    }
  }
}

/** A line along the way of each shot of the first volley. */
function showLines(
  enemy: Enemy,
  warning: EnemyWarning,
  pattern: PatternDef,
  arena: EnemyContext['arena'],
): void {
  const { bulletRadius, bulletsPerVolley, range = FAR } = pattern;
  const middle = warning.angle;
  const lines = Array.from({ length: bulletsPerVolley }, (_, i) => {
    const angle = middle + spreadOffset(pattern, i);
    return { angle, length: clearRun(enemy, angle, bulletRadius, range + enemy.def.radius, arena) };
  });
  warning.angle = lines[0].angle;
  warning.length = lines[0].length;
  warning.width = 2 * bulletRadius;
  if (lines.length > 1) warning.more = lines.slice(1);
}

/** The way the middle of a pattern's first volley would go now. */
export function headingOf(enemy: Enemy, { aim }: PatternDef): number {
  const { x, y, facing, skew, aimX, aimY } = enemy;
  if (aim !== 'player' || (aimX === x && aimY === y)) return facing + skew;
  return Math.atan2(aimY - y, aimX - x) + skew;
}

export function patternOf(
  { patternId }: Pick<FireDef, 'patternId'>,
  patterns: ReadonlyMap<string, PatternDef>,
): PatternDef {
  const pattern = patterns.get(patternId);
  // parseContent refuses enemies that use a missing pattern.
  if (!pattern) throw new Error(`no "${patternId}" pattern`);
  return pattern;
}

/** The attack is over, and its cooldown begins. */
export function finishAttack(enemy: Enemy): void {
  enemy.attack = null;
  enemy.chain = 0;
  enemy.goal = null;
  enemy.idle = 0;
}

/** Drops whatever an enemy was doing, as when a new phase begins. */
export function dropAttack(enemy: Enemy): void {
  finishAttack(enemy);
  enemy.windup = null;
  enemy.warning = null;
  enemy.charge = null;
  enemy.stun = 0;
  enemy.emitter.pattern = null;
}

const radians = (degrees: number): number => (degrees * Math.PI) / 180;
