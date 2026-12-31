import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { PatternDef, Point } from '../data/schemas';
import { headingOf, windupSteps } from './attacks';
import { attacksOf, plateOf, restAfter, warmupMsOf, type Enemy } from './enemy';
import { isChangingPlaces } from './pair';
import { spreadOffset } from './patterns';
import { stepsIn } from './time';
import { facingAfter, turnsItself } from './turning';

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
 * attack before has passed and its own windup is over. Null while a pattern
 * is under way, since the scanner warns before a pattern, not between its
 * volleys, null when what comes next fires nothing, and null for one of a pair
 * that is about to change places: it begins nothing until then, and has other
 * attacks after. An attack that waits for you, by range or sight, may come later
 * than this says.
 */
export function nextPattern(
  enemy: Enemy,
  content: Content,
  settings: Tuning['enemies'],
): { readonly pattern: PatternDef; readonly steps: number } | null {
  if (!enemy.attack && isChangingPlaces(enemy)) return null;
  const attacks = attacksOf(enemy);
  const attack = enemy.attack ?? attacks[enemy.next];
  if (attack.kind !== 'fire' || enemy.stun > 0) return null;
  const pattern = content.patterns.get(attack.patternId);
  // parseContent refuses enemies that use a missing pattern.
  if (!pattern) return null;
  const windup = windupSteps(attack);
  if (enemy.attack) return enemy.windup === null ? null : { pattern, steps: windup - enemy.windup };
  // Its age goes up first in each step, and it acts in every step from the
  // one its age reaches the warmup: the next step if it already has.
  const firstActive = Math.max(1, Math.ceil(stepsIn(warmupMsOf(enemy, settings)) - enemy.age));
  // From then on, its idle count goes up each step, and the attack begins
  // in the step it reaches the cooldown.
  const wait = Math.max(1, Math.ceil(restAfter(enemy, attacks[enemy.last]) - enemy.idle));
  return { pattern, steps: firstActive - 1 + enemy.pause + wait + windup };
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
  return { ...next, headings: firstVolley(next.pattern, enemy, target, next.steps) };
}

/**
 * The headings of a pattern's first volley from this enemy. An enemy turns to
 * face you before it fires, so a 'fixed' pattern is centred on you, like a
 * 'player' one. A lobbed shell shows where it will land once it is fired.
 */
function firstVolley(pattern: PatternDef, enemy: Enemy, target: Point, steps: number): number[] {
  const attack = enemy.attack ?? attacksOf(enemy)[enemy.next];
  const fromEdges = attack.kind === 'fire' && attack.origin === 'edges';
  if (pattern.aim === 'random' || pattern.lob || fromEdges) return [];
  // One line at you would say nothing true of a mine, or of a wall with a gap somewhere in it.
  if (pattern.speed === 0 || pattern.wall) return [];
  const dx = target.x - enemy.x;
  const dy = target.y - enemy.y;
  // A plate turns slowly, and an attack that winds up has its aim already.
  const turned = (dx === 0 && dy === 0) || (plateOf(enemy) && pattern.aim === 'fixed');
  let centre = turned ? enemy.facing : Math.atan2(dy, dx);
  if (enemy.attack) centre = headingOf(enemy, pattern);
  // One that turns by itself will have gone on turning by then.
  if (turnsItself(enemy) && pattern.aim === 'fixed') centre = facingAfter(enemy, steps);
  return Array.from(
    { length: pattern.bulletsPerVolley },
    (_, i) => centre + spreadOffset(pattern, i),
  );
}
