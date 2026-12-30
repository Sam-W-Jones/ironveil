import type { ModEffect } from './schemas';

/** What each effect of a modifier does to a part being made: see mods.ts. */

/** A part or a pattern as plain data, whose fields the effects read by name. */
export type Loose = Record<string, unknown>;

/** Reads a number, or says it is not there. */
const num = (from: Loose, key: string): number | undefined =>
  typeof from[key] === 'number' ? from[key] : undefined;

/** A number to the hundredth. */
const round = (value: number): number => Math.round(value * 100) / 100;

/** The value an effect makes of one that is there: rounded to a hundredth, so that words and numbers agree. */
const changed = (old: number, { add, mul }: ModEffect): number =>
  round(add !== undefined ? old + add : old * (mul ?? 1));

/** What the effects work on: a part being made, and its own copy of its gun's pattern. */
export interface Target {
  readonly part: Loose;
  readonly pattern: Loose | undefined;
}

/** Sets one number of `from` by an effect. False when there is no such number. */
function set(from: Loose | undefined, key: string, effect: ModEffect, whole = false): boolean {
  const old = from && num(from, key);
  if (!from || old === undefined) return false;
  const next = changed(old, effect);
  from[key] = whole ? Math.max(1, Math.round(next)) : next;
  return true;
}

/**
 * Adds bullets to a volley, and sets the gun's rhythm to suit: its volleys
 * come less often so that its bullets a second rise by `pace`, and each
 * shot's heat so that its heat a second rises by `heat`. A charged arm has no
 * rhythm of its own, so its damage and heat take the same shares instead.
 */
function addBullets({ part, pattern }: Target, effect: ModEffect): boolean {
  const was = pattern && num(pattern, 'bulletsPerVolley');
  if (!pattern || was === undefined || !set(pattern, 'bulletsPerVolley', effect, true))
    return false;
  const now = num(pattern, 'bulletsPerVolley') ?? was;
  const { pace = 1, heat = 1 } = effect;
  // Bullets that would overlap fly side by side instead.
  if (pattern.spreadDeg === 0 && pattern.wall === undefined && effect.row !== undefined) {
    pattern.wall = { width: effect.row, gap: 0 };
  }
  const charge = part.charge as Loose | undefined;
  const rate = num(part, 'fireRate') ?? 0;
  const each = (pace * was) / now;
  if (charge) {
    const full = num(charge, 'fullDamage') ?? 1;
    charge.fullDamage = Math.max(1, Math.round(full * each));
    part.heatPerShot = round((num(part, 'heatPerShot') ?? 0) * heat);
  } else {
    part.fireRate = round(rate * each);
    part.heatPerShot = round(((num(part, 'heatPerShot') ?? 0) * heat) / each);
  }
  return true;
}

/** Puts an effect to work on a target. False when the part has nothing for it to change. */
export function work({ part, pattern }: Target, effect: ModEffect): boolean {
  const dash = part.dash as Loose | undefined;
  switch (effect.stat) {
    case 'heatPerShot':
      return set(part, 'heatPerShot', effect);
    case 'weight':
      return set(part, 'weight', effect);
    case 'powerDraw':
      return set(part, 'powerDraw', effect);
    case 'heatLoad':
      return set(part, 'heatLoad', effect);
    case 'bullets':
      return addBullets({ part, pattern }, effect);
    case 'pierce':
      return set(pattern, 'pierce', effect, false);
    case 'homing':
      return set(pattern, 'homing', effect);
    case 'bulletSpeed':
      return set(pattern, 'speed', effect);
    case 'recharge':
      return set(part, 'cooldownMs', effect);
    case 'dashRecharge':
      return set(dash, 'cooldownMs', effect);
    case 'dashCharges':
      return set(dash, 'charges', effect);
    case 'pips':
      return set(part, 'pips', effect);
  }
}
