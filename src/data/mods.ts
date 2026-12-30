import * as z from 'zod';
import { check, ContentError } from './checks';
import {
  ModDefSchema,
  PartDefSchema,
  PatternDefSchema,
  type ModDef,
  type ModEffect,
  type PartDef,
  type PatternDef,
} from './schemas';

/**
 * Parts with modifiers (Phase 10). mods.json lists what each modifier does;
 * `makeMods` makes a whole part from each plain one it suits, as the content
 * loads, and a pattern of its own for each gun that needs one. A made part is
 * an ordinary PartDef with `mod` and `base` set, and goes through the same
 * checks as any in parts.json, so the simulation reads it like any other.
 */

/** Parts and patterns made from the plain ones. */
export interface MadeMods {
  /** The modifiers, by id. */
  readonly defs: ReadonlyMap<string, ModDef>;
  /** The made parts, grouped by the plain part they came from. */
  readonly parts: ReadonlyMap<string, readonly PartDef[]>;
  /** The patterns made for them. */
  readonly patterns: readonly PatternDef[];
}

export { isMade, isPlain, plainId } from '../sim/madeParts';
import { isPlain, plainId } from '../sim/madeParts';

/** The id a part gets with a modifier. Nothing in parts.json may have a `+` in its id. */
export const modifiedId = (base: string, mod: string): string => `${base}+${mod}`;

/** A part with its first letter in lower case, for after a modifier's name. */
const lowered = (name: string): string => name.charAt(0).toLowerCase() + name.slice(1);

/** A part or a pattern as plain data, whose fields the effects read by name. */
type Loose = Record<string, unknown>;

/** Reads a number, or says it is not there. */
const num = (from: Loose, key: string): number | undefined =>
  typeof from[key] === 'number' ? from[key] : undefined;

/** A number to the hundredth. */
const round = (value: number): number => Math.round(value * 100) / 100;

/** The value an effect makes of one that is there: rounded to a hundredth, so that words and numbers agree. */
const changed = (old: number, { add, mul }: ModEffect): number =>
  round(add !== undefined ? old + add : old * (mul ?? 1));

/** What the effects work on: the made part, and its own copy of its gun's pattern. */
interface Target {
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
function work({ part, pattern }: Target, effect: ModEffect): boolean {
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

/** Whether a modifier is made for a plain part. */
function suits(mod: ModDef, part: PartDef): boolean {
  if (!isPlain(part) || !(mod.tiers as string[]).includes(part.tier)) return false;
  if (!mod.slots.includes(part.slot)) return false;
  if (mod.skip.some((skip) => skip.part === part.id)) return false;
  switch (mod.needs) {
    case undefined:
      return true;
    case 'gun':
      return part.slot === 'arm' && part.patternId !== undefined;
    case 'heat':
      return part.slot === 'arm' && part.heatPerShot > 0;
    case 'recharge':
      return part.slot === 'back' && 'cooldownMs' in part;
  }
}

/** The part and pattern with the ids and words of their maker taken off, to see what a modifier really changed. */
const essence = (part: Loose, pattern: Loose | undefined): string =>
  JSON.stringify([
    { ...part, id: 0, name: 0, mod: 0, base: 0, patternId: 0 },
    pattern && { ...pattern, id: 0 },
  ]);

/** Makes the part a modifier gives a plain one, and its own pattern if it is a gun. */
function make(mod: ModDef, plain: PartDef, patterns: ReadonlyMap<string, PatternDef>) {
  const where = `mods.json: ${mod.id} on ${plain.id}`;
  const part: Loose = structuredClone(plain);
  const own = plain.slot === 'arm' ? patterns.get(plain.patternId ?? '') : undefined;
  const pattern: Loose | undefined = own && structuredClone(own);
  for (const effect of mod.effects) {
    if (!work({ part, pattern }, effect) && !effect.optional) {
      throw new ContentError(`${where}: nothing for ${effect.stat} to change (add a skip?)`);
    }
  }
  const before = essence(plain, own);
  if (essence(part, pattern) === before) throw new ContentError(`${where} changes nothing`);
  const id = modifiedId(plain.id, mod.id);
  Object.assign(part, { id, name: `${mod.name} ${lowered(plain.name)}`, mod: mod.id });
  part.base = plain.id;
  if (pattern) {
    pattern.id = modifiedId(String(pattern.id), mod.id);
    part.patternId = pattern.id;
  }
  try {
    return {
      part: PartDefSchema.parse(part),
      pattern: pattern && PatternDefSchema.parse(pattern),
    };
  } catch (error) {
    const why = error instanceof z.ZodError ? z.prettifyError(error) : String(error);
    throw new ContentError(`${where} makes a part that breaks the rules (add a skip?):\n${why}`);
  }
}

/**
 * Reads mods.json and makes every modified part from the plain ones. Each
 * plain part of a modifier's tiers and kind that it suits gets one, except
 * those it lists in `skip`; none has more than one modifier.
 */
export function makeMods(
  file: unknown,
  parts: ReadonlyMap<string, PartDef>,
  patterns: ReadonlyMap<string, PatternDef>,
): MadeMods {
  const list = check('mods.json', z.array(ModDefSchema), file);
  const defs = new Map<string, ModDef>();
  for (const mod of list) {
    if (defs.has(mod.id)) throw new ContentError(`mods.json: the id "${mod.id}" is used twice`);
    defs.set(mod.id, mod);
    for (const { part } of mod.skip) {
      if (!parts.has(part)) throw new ContentError(`mods.json: ${mod.id} skips no part "${part}"`);
    }
  }
  for (const id of [...parts.keys(), ...patterns.keys()]) {
    if (id.includes('+')) throw new ContentError(`"${id}" has a +, which only a modifier may add`);
  }
  const made = new Map<string, PartDef[]>();
  const fresh = new Map<string, PatternDef>();
  for (const plain of parts.values()) {
    for (const mod of defs.values()) {
      if (!suits(mod, plain)) continue;
      const { part, pattern } = make(mod, plain, patterns);
      made.set(plain.id, [...(made.get(plain.id) ?? []), part]);
      if (pattern) fresh.set(pattern.id, pattern);
    }
  }
  return { defs, parts: made, patterns: [...fresh.values()] };
}

/**
 * Makes the modified parts again from the plain ones as they are now, in
 * place, so that an edit to a plain part, its pattern or a modifier in the
 * debug panel reaches them. A made part that an edit would leave breaking the
 * rules is left as it was, and its id is returned.
 */
export function remakeMods(
  defs: ReadonlyMap<string, ModDef>,
  parts: ReadonlyMap<string, PartDef>,
  patterns: ReadonlyMap<string, PatternDef>,
): string[] {
  const kept: string[] = [];
  for (const part of parts.values()) {
    if (isPlain(part) || part.mod === undefined) continue;
    const mod = defs.get(part.mod);
    const plain = parts.get(plainId(part));
    if (!mod || !plain) continue;
    try {
      const made = make(mod, plain, patterns);
      Object.assign(part, made.part);
      const own = made.pattern && patterns.get(made.pattern.id);
      if (made.pattern && own) Object.assign(own, made.pattern);
    } catch {
      kept.push(part.id);
    }
  }
  return kept;
}
