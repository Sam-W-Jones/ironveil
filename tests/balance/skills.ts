/**
 * How well the pilot plays: a handful of plain numbers, and nothing else
 * differs between skills. They are chosen from what is known of people and
 * then left alone: they are not moved to make runs come out as wanted. The
 * plan's table says what the game should be tuned to; these say who plays it.
 */
export interface Skill {
  readonly id: SkillId;
  /**
   * The delay, in ms, before anything new is seen: a bullet, a warning or a
   * change of course. It sees the room as it was this long ago.
   */
  readonly seeMs: number;
  /** How often it decides where to go, in ms. Between decisions it holds its last move. */
  readonly thinkMs: number;
  /** How far ahead it looks, in ms. */
  readonly lookMs: number;
  /** The spread of its aim, as a standard deviation in degrees. The error drifts, not flickers. */
  readonly aimDeg: number;
  /** How much of an enemy's motion it leads a shot by, from 0 to 1. */
  readonly lead: number;
  /** The share of decisions at which it takes one of the next best moves, not the best. */
  readonly lapse: number;
  /** The share of enemy warnings it reads: those it does not, it meets as bullets after `seeMs`. */
  readonly reads: number;
  /** It dashes only for a hit this near, in ms, and forgets to this share of the times it should. */
  readonly dashWithinMs: number;
  readonly dashForgets: number;
  /** The same for the back part. */
  readonly backWithinMs: number;
  readonly backForgets: number;
  /** It lets go of the trigger at this share of the heat limit, and holds again below `heatResume`. */
  readonly heatEase: number;
  readonly heatResume: number;
}

export type SkillId = 'newcomer' | 'practised' | 'good';

export const SKILLS: Readonly<Record<SkillId, Skill>> = {
  newcomer: {
    id: 'newcomer',
    // Choice reaction time to an unexpected stimulus, untrained: 350 to 450 ms.
    seeMs: 400,
    // Untrained manual control corrects about four times a second.
    thinkMs: 250,
    // Looks about half a second ahead: what is on the screen right now.
    lookMs: 450,
    // A new mouse user tracks a moving target to within 4 to 5 degrees at gun range.
    aimDeg: 4.5,
    // Aims at the enemy, not where it will be, for the most part.
    lead: 0.3,
    // Choice tasks: 10 to 20% errors when speeded and unpractised.
    lapse: 0.2,
    // Reads the plain ones (a glow, a line) and misses a share while busy: assumed, no data.
    reads: 0.5,
    // A button under pressure: it waits until the hit is very near, and forgets a share of the times.
    dashWithinMs: 250,
    dashForgets: 0.4,
    backWithinMs: 250,
    backForgets: 0.5,
    // Holds the trigger until the gun locks.
    heatEase: 1.01,
    heatResume: 0,
  },
  practised: {
    id: 'practised',
    // Choice reaction time of a practised player: 280 to 350 ms.
    seeMs: 320,
    // About seven corrections a second.
    thinkMs: 150,
    // Reads a pattern a little under a second ahead.
    lookMs: 700,
    // Tracking error of a habitual mouse player: 2 to 3 degrees.
    aimDeg: 2.5,
    lead: 0.8,
    // Speeded choice tasks, practised: 5 to 10% errors.
    lapse: 0.08,
    reads: 0.85,
    dashWithinMs: 450,
    dashForgets: 0.12,
    backWithinMs: 450,
    backForgets: 0.2,
    // Eases off near the limit, a beat late.
    heatEase: 0.97,
    heatResume: 0.6,
  },
  good: {
    id: 'good',
    // Trained gamers' choice reaction time: 220 to 260 ms.
    seeMs: 240,
    // About ten corrections a second.
    thinkMs: 100,
    // Plans a full second ahead.
    lookMs: 1000,
    // Skilled aim-trainer tracking: about 1 degree.
    aimDeg: 1.2,
    lead: 1,
    // Experts: 1 to 3% errors.
    lapse: 0.02,
    reads: 1,
    dashWithinMs: 650,
    dashForgets: 0.03,
    backWithinMs: 650,
    backForgets: 0.05,
    heatEase: 0.88,
    heatResume: 0.5,
  },
};

export const SKILL_IDS: readonly SkillId[] = ['newcomer', 'practised', 'good'];
