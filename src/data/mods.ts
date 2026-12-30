import * as z from 'zod';
import { isMade, isPlain, MOD_MARK, plainId } from '../sim/madeParts';
import { check, ContentError } from './checks';
import { copyOf, differs, finish, type MadePart } from './makePart';
import { work } from './modEffects';
import { ModDefSchema, type ModDef, type PartDef, type PatternDef } from './schemas';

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

/** A part's name with its first letter in lower case, for after a modifier's. */
export const lowered = (name: string): string => name.charAt(0).toLowerCase() + name.slice(1);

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

/** Makes the part a modifier gives a plain one, and its own pattern if it is a gun. */
function make(mod: ModDef, plain: PartDef, patterns: ReadonlyMap<string, PatternDef>): MadePart {
  const where = `mods.json: ${mod.id} on ${plain.id}`;
  const target = copyOf(plain, patterns);
  for (const effect of mod.effects) {
    if (!work(target, effect) && !effect.optional) {
      throw new ContentError(`${where}: nothing for ${effect.stat} to change (add a skip?)`);
    }
  }
  if (!differs(target, copyOf(plain, patterns))) throw new ContentError(`${where} changes nothing`);
  const name = `${mod.name} ${lowered(plain.name)}`;
  return finish(target, { mark: `${MOD_MARK}${mod.id}`, name, mod: mod.id, base: plain.id }, where);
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
    if (!isMade({ id })) continue;
    throw new ContentError(`"${id}" has a mark in it which only a modifier or an upgrade may add`);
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
