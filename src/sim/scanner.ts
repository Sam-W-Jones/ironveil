import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { PatternDef, Point } from '../data/schemas';
import type { Enemy } from './enemies';
import { isFiring, spreadOffset } from './patterns';
import { stepsIn } from './time';

/**
 * The scanner (plan, Phase 2: the head): it shows where each enemy's next
 * pattern will go, a moment before it starts. It reads the enemies' timing
 * and changes nothing, so a scanner never changes what happens.
 */

/** What the scanner shows of one enemy. */
export interface Forecast {
  /** The pattern it will start. */
  readonly pattern: PatternDef;
  /** Steps from now to the step it starts in: 1 is the next step. */
  readonly steps: number;
  /**
   * Each bullet's heading in its first volley, in radians, aimed at where
   * you are now. Empty for a pattern with a random aim, which no one can foresee.
   */
  readonly headings: number[];
}

/**
 * The next pattern an enemy will start, and how many steps from now, as
 * stepEnemies will run it: after any warmup left, once the cooldown of the
 * pattern before has passed. Null while a pattern is under way: the scanner
 * warns before a pattern, not between its volleys.
 */
export function nextPattern(
  enemy: Enemy,
  content: Content,
  settings: Tuning['enemies'],
): { readonly pattern: PatternDef; readonly steps: number } | null {
  if (isFiring(enemy.emitter)) return null;
  const entries = enemy.def.patterns;
  const previous = entries[(enemy.next + entries.length - 1) % entries.length];
  const pattern = content.patterns.get(entries[enemy.next].patternId);
  // parseContent refuses enemies that use a missing pattern.
  if (!pattern) return null;
  // Its age goes up first in each step, and it acts in every step from the
  // one its age reaches the warmup: the next step if it already has.
  const firstActive = Math.max(1, Math.ceil(stepsIn(settings.warmupMs) - enemy.age));
  // From then on, its idle count goes up each step, and the pattern starts
  // in the step it reaches the cooldown.
  const wait = Math.max(1, Math.ceil(stepsIn(previous.cooldownMs) - enemy.idle));
  return { pattern, steps: firstActive - 1 + wait };
}

/**
 * What the scanner shows of an enemy whose next pattern starts within
 * `warnMs`, aimed at `target`. Null for one further off, or mid-pattern.
 */
export function forecast(
  enemy: Enemy,
  content: Content,
  settings: Tuning['enemies'],
  target: Point,
  warnMs: number,
): Forecast | null {
  const next = nextPattern(enemy, content, settings);
  if (!next || next.steps > stepsIn(warnMs)) return null;
  return { ...next, headings: firstVolley(next.pattern, enemy, target) };
}

/**
 * The headings of a pattern's first volley from this enemy. A chasing enemy
 * turns to face you before it fires, so a 'fixed' pattern is centred on
 * you, like a 'player' one.
 */
function firstVolley(pattern: PatternDef, enemy: Enemy, target: Point): number[] {
  if (pattern.aim === 'random') return [];
  const dx = target.x - enemy.x;
  const dy = target.y - enemy.y;
  const centre = dx === 0 && dy === 0 ? enemy.facing : Math.atan2(dy, dx);
  return Array.from(
    { length: pattern.bulletsPerVolley },
    (_, i) => centre + spreadOffset(pattern, i),
  );
}
