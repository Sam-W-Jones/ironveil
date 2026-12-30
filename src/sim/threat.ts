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

/** The rules at a level, from 0. Past the last one, they are the last one's. */
export const rulesAt = (threats: readonly ThreatDef[], level: number): ThreatRules =>
  threats.slice(0, level).reduce((rules, { adds }) => ({ ...rules, ...adds }), NO_THREAT);
