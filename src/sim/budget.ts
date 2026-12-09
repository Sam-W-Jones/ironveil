import type { Tuning } from '../config/tuning';
import type { PartDef } from '../data/schemas';

/**
 * A build's budgets (plan, Phase 2): power, weight and heat.
 *
 * - **Power** is a hard limit on what can be fitted. The core supplies it,
 *   and every other part draws on it.
 * - **Weight** slows the mech once the parts above the legs weigh more than
 *   the legs carry, down to a floor.
 * - **Heat load** is each part's standing heat. The heat never cools below
 *   the total, so a hot build has less room to fire.
 */
export interface Budget {
  /** The power the core supplies. */
  readonly powerSupply: number;
  /** The power every other part draws. */
  readonly powerDraw: number;
  /** What the core, arms, head and back weigh together. */
  readonly weight: number;
  /** The weight the legs carry at full speed. */
  readonly carry: number;
  /** The heat the build never cools below: every part's heat load added up. */
  readonly heatLoad: number;
}

/** The budgets of a build with these parts fitted. */
export function budgetOf(parts: readonly PartDef[]): Budget {
  let powerSupply = 0;
  let powerDraw = 0;
  let weight = 0;
  let carry = 0;
  let heatLoad = 0;
  for (const part of parts) {
    heatLoad += part.heatLoad;
    if (part.slot === 'core') {
      powerSupply += part.powerSupply;
      weight += part.weight;
    } else if (part.slot === 'legs') {
      powerDraw += part.powerDraw;
      carry += part.carry;
    } else {
      powerDraw += part.powerDraw;
      weight += part.weight;
    }
  }
  return { powerSupply, powerDraw, weight, carry, heatLoad };
}

/** The power left over. Below zero, the build draws more than its core supplies. */
export function powerLeft(budget: Budget): number {
  return budget.powerSupply - budget.powerDraw;
}

/** How much more the build weighs than its legs carry: 0 within their limit. */
export function overweight(budget: Budget): number {
  return Math.max(0, budget.weight - budget.carry);
}

/**
 * The share of the legs' walking speed and dash distance the mech keeps: 1
 * within the legs' limit, less for each unit over, but never below the
 * tuning's floor.
 */
export function speedShare(budget: Budget, rules: Tuning['weight']): number {
  const share = 1 - overweight(budget) * rules.slowPerUnit;
  return Math.max(rules.minSpeedShare, Math.min(1, share));
}
