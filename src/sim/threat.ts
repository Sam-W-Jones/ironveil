import type { ThreatDef, ThreatRules } from '../data/schemas';

/**
 * Threat levels (plan, Phase 10): a run can be played at a level, which adds
 * its rule to those of every level below. The levels are data, in
 * threats.json. A world keeps the rules it is played by in `world.threat`.
 */

/** The rules of a run at level 0, and of the sandbox. */
export const NO_THREAT: ThreatRules = {
  lateElite: false,
  restScale: 1,
  mendEvery: 1,
  eliteTraits: 1,
  healthScale: 1,
  benchMendsPips: true,
  bossPhases: null,
  bulletSpeed: 1,
};

/**
 * The rules at a level, from 0. Past the last one, they are the last one's.
 * A level below 0, as a damaged save may hold, is 0 and not the last but one.
 */
export const rulesAt = (threats: readonly ThreatDef[], level: number): ThreatRules =>
  threats
    .slice(0, Math.max(0, level))
    .reduce((rules, { adds }) => ({ ...rules, ...adds }), NO_THREAT);

/**
 * The highest level a build may be played at: one past the highest won with
 * it, and 0 for a build that has not won. `won` is undefined for one that has not.
 */
export const openLevel = (won: number | undefined, levels: number): number =>
  won === undefined ? 0 : Math.min(won + 1, levels);
