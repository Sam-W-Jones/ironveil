import type { PatternDef, Point } from '../data/schemas';
import type { Arena } from './arena';
import { keepCircleInRect, pushCircleOutOfRect } from './collision';
import { MAX_SHELLS } from './limits';
import type { Deck } from './rays';
import { stepsIn } from './time';

/**
 * Lobbed shells (plan, Phase 4): a shell flies over walls, cover and
 * everyone from one point to another in a set time, and does its work where
 * it lands. The circle it will hurt is marked from the moment it is fired.
 * What a landing does is in ballistics.ts.
 */

/** Whose shell or bullet it is. */
export type Team = 'player' | 'enemy';

export interface Shell {
  readonly side: Team;
  /** Where it was fired from, and where it lands. */
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  /** Steps since it was fired: 0 in the step it is. */
  age: number;
  /** Its age at the start of the last step, so the game can draw between steps. */
  prevAge: number;
  /** The age it lands at. It is gone from the list in the step after. */
  readonly steps: number;
  /** How far from its landing point it hurts the other side. */
  readonly radius: number;
  /** The harm it does there. 0 for one that only bursts. */
  readonly damage: number;
  /** Whether a Warden's shield does nothing against it. */
  readonly pierces: boolean;
  /** How many times its own damage what bursts from it does. 1 when left out. */
  readonly hard?: number;
  /** The id of the pattern fired where it lands, or null. */
  readonly burst: string | null;
  /** The enemy type that fired it, or the slot of your arm that did, or null when neither is known. */
  readonly maker: string | null;
}

/** Where one side's shells go: the world's list, and whose they are. */
export interface Sky {
  readonly shells: Shell[];
  readonly side: Team;
  /** Whose shells these are, as they are fired: see the shell's own. */
  readonly maker?: string | null;
  /** Where its beams go: without one, a pattern that is a beam fires nothing. */
  readonly deck?: Deck;
}

/** How clear of walls and cover a shell lands, so that what bursts from it has room to start. */
const LANDING_CLEARANCE = 8;

/** Fires a shell of a pattern with a lob. Returns false, firing nothing, when too many are in the air. */
export function launchShell(
  { shells, side, maker }: Sky,
  { lob, burst, piercesShields }: PatternDef,
  from: Point,
  to: Point,
  arena: Arena,
  hard = 1,
): boolean {
  if (!lob || shells.length >= MAX_SHELLS) return false;
  const at = { x: to.x, y: to.y };
  for (const block of arena.cover) pushCircleOutOfRect(at, LANDING_CLEARANCE, block);
  keepCircleInRect(at, LANDING_CLEARANCE, arena.floor);
  shells.push({
    side,
    x0: from.x,
    y0: from.y,
    x1: at.x,
    y1: at.y,
    age: 0,
    prevAge: 0,
    steps: Math.max(1, Math.ceil(stepsIn(lob.flightMs))),
    radius: lob.landRadius,
    damage: lob.landDamage * hard,
    hard,
    pierces: piercesShields,
    burst: burst ?? null,
    maker: maker ?? null,
  });
  return true;
}

/** Whether a shell lands in this very step. */
export const isLanding = (shell: Shell): boolean => shell.age === shell.steps;

/**
 * Ages every shell by one step, after taking away those that landed in the
 * last. The enemies' get only `pace` of it, as under a stillness.
 */
export function stepShells(shells: Shell[], pace = 1): void {
  let kept = 0;
  for (const shell of shells) {
    if (isLanding(shell)) continue;
    shell.prevAge = shell.age;
    // Never past the age it lands at, which isLanding looks for.
    shell.age = Math.min(shell.steps, shell.age + (shell.side === 'enemy' ? pace : 1));
    shells[kept] = shell;
    kept += 1;
  }
  shells.length = kept;
}
