import * as z from 'zod';

/**
 * The shape of threats.json (plan, Phase 10): the levels a run can be played
 * at, each adding one rule to those before. Level 0, with none, is not in the
 * file. What the rules do is in src/sim, which reads them from world.threat.
 */

/** Every rule a level can change. Level 0 has the values in src/sim/threat.ts. */
export const ThreatRulesSchema = z.strictObject({
  /** Whether the last wave of every plain fight holds an elite. */
  lateElite: z.boolean(),
  /** Multiplies the waits between an enemy's attacks. Their warnings stay as long as ever. */
  restScale: z.number().positive(),
  /** How many rooms you clear for each time one mends your armour. */
  mendEvery: z.int().min(1),
  /** How many traits an elite has, in sectors that do not already give it more. */
  eliteTraits: z.int().min(1).max(2),
  /** Multiplies every enemy's health, a boss's too. */
  healthScale: z.number().positive(),
  /** Whether a salvage bay's bench mends pips as well as parts. */
  benchMendsPips: z.boolean(),
  /** The shares of its health at which a boss's later phases begin, or null for its own. */
  bossPhases: z.array(z.number().gt(0).lt(1)).nullable(),
  /** Multiplies the speed of enemy bullets. */
  bulletSpeed: z.number().positive(),
});
export type ThreatRules = Readonly<z.infer<typeof ThreatRulesSchema>>;

export const ThreatDefSchema = z.strictObject({
  /** Names it in the debug panel: level-1, from the first. */
  id: z.string().min(1),
  /** What it adds, in one plain line for the New run screen. */
  text: z.string().min(1),
  adds: ThreatRulesSchema.partial().refine((rules) => Object.keys(rules).length > 0, {
    message: 'a level must change a rule',
  }),
});
export type ThreatDef = z.infer<typeof ThreatDefSchema>;
