import * as z from 'zod';
import { isPlain, madeOf, MOD_MARK, UPGRADE_MARK, upgradedId } from '../sim/madeParts';
import { check, ContentError } from './checks';
import { copyOf, differs, finish, type MadePart } from './makePart';
import { work, type Loose } from './modEffects';
import { lowered } from './mods';
import { checkGun } from './patternChecks';
import {
  UpgradeDefSchema,
  type ModDef,
  type PartDef,
  type PatternDef,
  type UpgradeDef,
} from './schemas';

/**
 * Parts with upgrades (Phase 12). The files in src/data/upgrades list what each
 * one sets. An upgraded part is an ordinary PartDef, with `upgrade` and `base`
 * set, made whole from its plain part, so the simulation reads it like any other.
 *
 * There are about six for each plain part, counting those with a modifier as
 * well, and a run meets a few. So they are made when first asked for by id, and
 * stand in no list: loot, the codex and the bay's scales never see one unless
 * they are handed its id. A test makes every one of them.
 */

/** How many upgrades a part has a choice of. */
export const UPGRADES_EACH = 2;

/** What they are made from. */
export interface UpgradeSources {
  readonly defs: ReadonlyMap<string, UpgradeDef>;
  readonly mods: ReadonlyMap<string, ModDef>;
  /** The plain parts at least. */
  readonly parts: ReadonlyMap<string, PartDef>;
  readonly patterns: ReadonlyMap<string, PatternDef>;
}

/** Reads the files in src/data/upgrades, joined, and checks that each is for a part that may have one. */
export function readUpgrades(
  file: unknown,
  parts: ReadonlyMap<string, PartDef>,
): Map<string, UpgradeDef> {
  const defs = new Map<string, UpgradeDef>();
  for (const def of check('upgrades', z.array(UpgradeDefSchema), file)) {
    const { id, part: on } = def;
    const part = parts.get(on);
    if (defs.has(id)) throw new ContentError(`upgrades: the id "${id}" is used twice`);
    if (!part || !isPlain(part)) {
      throw new ContentError(`upgrades: ${id} is for "${on}", which is no part in parts.json`);
    }
    if (part.tier === 'veil') {
      throw new ContentError(`upgrades: ${id} is for ${on}, and no Veil-touched part has one`);
    }
    defs.set(id, def);
  }
  for (const [on, list] of byPart(defs)) {
    if (list.length <= UPGRADES_EACH) continue;
    throw new ContentError(`upgrades: ${on} has more than ${UPGRADES_EACH} upgrades`);
  }
  return defs;
}

/** The upgrades of each plain part, in the file's order, by its id. A part without any is not there. */
export function byPart(defs: ReadonlyMap<string, UpgradeDef>): Map<string, UpgradeDef[]> {
  const found = new Map<string, UpgradeDef[]>();
  for (const def of defs.values()) found.set(def.part, [...(found.get(def.part) ?? []), def]);
  return found;
}

/** The plain parts that have not yet both their upgrades. Veil-touched parts have none. */
export const lackingUpgrades = (parts: Iterable<PartDef>, of: ReadonlyMap<string, unknown[]>) =>
  [...parts]
    .filter((part) => isPlain(part) && part.tier !== 'veil')
    .filter(({ id }) => (of.get(id)?.length ?? 0) < UPGRADES_EACH)
    .map(({ id }) => id);

/** Lays `over` on `under`, in place and as deep as it goes. A null takes the field away. */
function lay(under: Loose, over: Readonly<Loose>): void {
  for (const [key, value] of Object.entries(over)) {
    const old = under[key];
    if (value === null) delete under[key];
    else if (isFields(value) && isFields(old)) lay(old, value);
    else under[key] = structuredClone(value);
  }
}

const isFields = (value: unknown): value is Loose =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Makes the upgraded part with an id such as `autocannon+twin^flakbelt`, or
 * says why it cannot be. The upgrade goes on first and the modifier after it,
 * so that a modifier's "one more" and "a tenth less" are counted from what the
 * upgrade made of the part. One that finds nothing left to change does nothing.
 */
export function makeUpgraded(id: string, { defs, mods, parts, patterns }: UpgradeSources) {
  const { plain: base, mod: modId, upgrade } = madeOf(id);
  const def = defs.get(upgrade ?? '');
  const plain = parts.get(base);
  const mod = modId === undefined ? undefined : mods.get(modId);
  const from = modId === undefined ? base : `${base}${MOD_MARK}${modId}`;
  if (def?.part !== base || !plain || !parts.has(from) || upgradedId(from, def.id) !== id) {
    throw new ContentError(`upgrades: there is no part "${id}"`);
  }
  const where = `upgrades: ${def.id} on ${from}`;
  const target = copyOf(plain, patterns);
  if (!target.pattern && Object.keys(def.pattern).length > 0) {
    throw new ContentError(`${where} sets a pattern, and ${base} fires none`);
  }
  lay(target.part, def.set);
  if (target.pattern) lay(target.pattern, def.pattern);
  if (!differs(target, copyOf(plain, patterns))) throw new ContentError(`${where} changes nothing`);
  for (const effect of mod?.effects ?? []) work(target, effect);
  const name = `${mod ? `${mod.name} ${lowered(plain.name)}` : plain.name}, ${lowered(def.name)}`;
  const mark = `${mod ? `${MOD_MARK}${mod.id}` : ''}${UPGRADE_MARK}${def.id}`;
  const made = finish(target, { mark, name, mod: mod?.id, upgrade: def.id, base }, where);
  if (made.part.slot === 'arm') {
    const own = made.pattern && new Map([...patterns, [made.pattern.id, made.pattern]]);
    checkGun('upgrades', made.part, own ?? patterns);
  }
  return made;
}

/** Every upgraded part there can be, by id. */
export function upgradedIds({ defs, parts }: Pick<UpgradeSources, 'defs' | 'parts'>): string[] {
  const of = byPart(defs);
  return [...parts.values()].flatMap(({ id, base }) =>
    (of.get(base ?? id) ?? []).map((def) => upgradedId(id, def.id)),
  );
}

/** The upgraded parts and patterns made so far, for both of the lists below. */
class Made {
  private readonly parts = new Map<string, PartDef>();
  private readonly patterns = new Map<string, PatternDef>();
  /** Those that cannot be made, so that asking again costs nothing. */
  private readonly broken = new Set<string>();

  constructor(private readonly sources: UpgradeSources) {}

  /** The upgraded part with an id, or undefined when there is none. */
  part(id: string): PartDef | undefined {
    if (!this.parts.has(id) && !this.broken.has(id)) this.make(id);
    return this.parts.get(id);
  }

  /** The pattern of the upgraded part it is named after. A saved bullet can ask for it before the part is. */
  pattern(id: string): PatternDef | undefined {
    if (!this.patterns.has(id)) {
      const { mod, upgrade } = madeOf(id);
      const on = this.sources.defs.get(upgrade ?? '')?.part;
      if (on === undefined) return undefined;
      this.part(upgradedId(mod === undefined ? on : `${on}${MOD_MARK}${mod}`, upgrade!));
    }
    return this.patterns.get(id);
  }

  /** Makes them all again, in place. The ids of those that keep their old numbers come back. */
  again(): string[] {
    this.broken.clear();
    return [...this.parts.keys()].filter((id) => !this.make(id));
  }

  /** False when the numbers as they are now break a rule. Only an edit in the debug panel can bring that about. */
  private make(id: string): boolean {
    let made: MadePart;
    try {
      made = makeUpgraded(id, this.sources);
    } catch {
      this.broken.add(id);
      return false;
    }
    keep(this.parts, made.part);
    if (made.pattern) keep(this.patterns, made.pattern);
    return true;
  }
}

/** Puts a new one in a list, or its fields in the one there: the simulation may hold that. */
function keep<T extends { readonly id: string }>(list: Map<string, T>, def: T): void {
  const old = list.get(def.id);
  if (old) Object.assign(old, def);
  else list.set(def.id, def);
}

/** A list that answers for upgraded ones too when asked by id, and never lists them. */
class WithUpgraded<T> extends Map<string, T> {
  constructor(
    entries: Iterable<readonly [string, T]>,
    private readonly more: (id: string) => T | undefined,
    /** What to make again after an edit. */
    readonly made: Made,
  ) {
    super(entries);
  }

  override get(id: string): T | undefined {
    const listed = super.get(id);
    return listed === undefined && id.includes(UPGRADE_MARK) ? this.more(id) : listed;
  }

  override has(id: string): boolean {
    return super.has(id) || this.get(id) !== undefined;
  }
}

/** The lists of parts and patterns, able to answer for every upgraded one by its id. */
export function withUpgraded(sources: UpgradeSources): Pick<UpgradeSources, 'parts' | 'patterns'> {
  const made = new Made(sources);
  return {
    parts: new WithUpgraded(sources.parts, (id) => made.part(id), made),
    patterns: new WithUpgraded(sources.patterns, (id) => made.pattern(id), made),
  };
}

/** Makes the upgraded parts again after an edit in the debug panel, as remakeMods does. */
export const remakeUpgraded = ({ parts }: Pick<UpgradeSources, 'parts'>): string[] =>
  parts instanceof WithUpgraded ? (parts as WithUpgraded<PartDef>).made.again() : [];
