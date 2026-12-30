import type { Content } from '../../src/data/content';
import { MELEE_USES } from '../../src/data/meleeSchemas';
import type { PartDef } from '../../src/data/schemas';
import type { Tuning } from '../../src/config/tuning';
import { meleeDps, meleeReach } from '../../src/bay/meleeDamage';
import { mechStats } from '../../src/sim/build';
import { buildOf, damageOfShot, measure, tweakHeat } from './heatMeasure';

/**
 * Measures every part against the others of its slot (Phase 8): a vector of
 * numbers where more is better (costs are negated), and the things a part
 * does that no number says (`tags`). part-dominance.test.ts asserts that no
 * part is worse than one of its own or a lower tier in every way.
 */

export const TIER_ORDER = ['civil', 'military', 'prototype', 'veil'] as const;

export interface Measured {
  readonly part: PartDef;
  /** More is better in every one. */
  readonly numbers: Readonly<Record<string, number>>;
  /** What it does that others may not: another part must do it too to beat it. */
  readonly tags: ReadonlySet<string>;
}

/** What an arm deals a second with no limit on heat, against one enemy that every bullet hits. */
function peakDps(content: Content, tuning: Tuning, id: string): number {
  tweakHeat((heat) => ({ ...heat, capacity: 1e9, coolRate: 1e9, coolDelayMs: 0, floor: 0 }));
  const rate = measure(content, tuning, buildOf({ leftArm: id }), { kind: 'held' }).rate;
  tweakHeat(null);
  return rate;
}

/** What it deals a second with the starting core's heat and the trigger held. */
function heldDps(content: Content, tuning: Tuning, id: string): number {
  return measure(content, tuning, buildOf({ leftArm: id }), { kind: 'held' }).rate;
}

/** What one blow of a melee arm of Phase 12 does at its hardest, or null for any other arm. */
function strikeOf(part: Extract<PartDef, { slot: 'arm' }>): number | null {
  const { ball, saw, pile, hook, maul } = part;
  if (ball) return ball.fullDamage * ball.weights;
  if (saw) return saw.damage * saw.times;
  if (pile) return part.charge!.fullDamage;
  return hook?.damage ?? maul?.damage ?? null;
}

function armTags(part: Extract<PartDef, { slot: 'arm' }>, content: Content): Set<string> {
  const tags = new Set<string>();
  if (part.sweep) tags.add('sweep');
  if (part.shield) tags.add('shield');
  for (const use of MELEE_USES) if (part[use]) tags.add(use);
  if (part.charge) tags.add('charge');
  if (part.spinUpMs !== undefined) tags.add('spin');
  if (part.auto) tags.add('auto');
  if (part.echoMs !== undefined) tags.add('echo');
  const pattern = part.patternId ? content.patterns.get(part.patternId) : undefined;
  if (!pattern) return tags;
  if (pattern.pierce > 0) tags.add('pierce');
  if (pattern.homing > 0) tags.add('homing');
  if (pattern.lob) tags.add('lob');
  if (pattern.hollow) tags.add('hollow');
  if (pattern.piercesShields) tags.add('breaks shields');
  if (pattern.bulletsPerVolley > 1) tags.add('spread');
  if (pattern.burst) tags.add('burst');
  return tags;
}

/** Every part, with what counts about it. */
export function measureParts(content: Content, tuning: Tuning): Measured[] {
  const out: Measured[] = [];
  for (const part of content.parts.values()) {
    const costs = {
      power: -('powerDraw' in part ? part.powerDraw : 0),
      weight: -('weight' in part ? part.weight : 0),
      heatLoad: -part.heatLoad,
      exposure: -part.exposure,
    };
    const tags = new Set<string>();
    let numbers: Record<string, number> = costs;
    if (part.slot === 'core') {
      numbers = {
        ...costs,
        power: part.powerSupply,
        pips: part.pips,
        capacity: part.heatCapacity,
        cooling: part.coolRate,
        wait: -part.coolDelayMs,
      };
      if (part.heatPerPip !== undefined) tags.add('never locks');
    } else if (part.slot === 'legs') {
      const { dash } = part;
      numbers = {
        ...costs,
        carry: part.carry,
        speed: part.moveSpeed,
        distance: dash.distance,
        shield: dash.invulnMs,
        wait: -dash.cooldownMs,
        charges: dash.charges,
      };
      if (part.steady) tags.add('steady');
      if (part.glide) tags.add('glide');
      if (dash.slips) tags.add('slips');
    } else if (part.slot === 'arm') {
      const pattern = part.patternId ? content.patterns.get(part.patternId) : undefined;
      const gun = mechStats(buildOf({ leftArm: part.id }), content, tuning).guns.leftArm!;
      // All of one shot, if it all hits, and how much of it each heat buys.
      const shot = strikeOf(part) ?? damageOfShot(content, part.id, gun, 1);
      const struck = meleeDps(part);
      // What the starting core's cooling lets it keep up.
      const { coolRate } = mechStats(buildOf({}), content, tuning).heat;
      const lasting =
        struck !== null && Math.min(1, (coolRate * shot) / (struck * part.heatPerShot));
      numbers = {
        ...costs,
        peak: part.shield ? 0 : (struck ?? peakDps(content, tuning, part.id)),
        held: part.shield ? 0 : lasting ? struck! * lasting : heldDps(content, tuning, part.id),
        reach: part.sweep?.radius ?? meleeReach(part) ?? pattern?.range ?? Infinity,
        shot,
        perHeat: part.heatPerShot > 0 ? shot / part.heatPerShot : Infinity,
        // What a modifier gives or costs that no damage against one enemy shows.
        pierce: pattern?.pierce ?? 0,
        homing: pattern?.homing ?? 0,
        speed: pattern?.speed ?? 0,
      };
      for (const tag of armTags(part, content)) tags.add(tag);
    } else {
      tags.add(part.behaviour);
      // How a back part compares with another of its own kind: its reach, its damage and how soon it is ready.
      if (part.slot === 'back') {
        const { radius, fullDamage, cooldownMs, dashCharges } = part as unknown as Partial<
          Record<string, number>
        >;
        numbers = {
          ...costs,
          reach: radius ?? 0,
          damage: fullDamage ?? 0,
          charges: dashCharges ?? 0,
          wait: -(cooldownMs ?? 0),
        };
      }
    }
    out.push({ part, numbers, tags });
  }
  return out;
}

/** Whether `b` is at least as good as `a` in every way and better in one, with all that `a` does. */
export function beats(b: Measured, a: Measured): boolean {
  if ([...a.tags].some((tag) => !b.tags.has(tag))) return false;
  let better = false;
  for (const [key, value] of Object.entries(a.numbers)) {
    const other = b.numbers[key];
    if (other < value) return false;
    if (other > value) better = true;
  }
  return better;
}

/** Pairs [worse, better] where a part is beaten by another of its own slot and its own or a lower tier. */
export function dominated(measured: readonly Measured[]): [string, string][] {
  const found: [string, string][] = [];
  for (const a of measured) {
    for (const b of measured) {
      if (a === b || a.part.slot !== b.part.slot) continue;
      if (TIER_ORDER.indexOf(b.part.tier) > TIER_ORDER.indexOf(a.part.tier)) continue;
      if (beats(b, a)) found.push([a.part.id, b.part.id]);
    }
  }
  return found;
}
