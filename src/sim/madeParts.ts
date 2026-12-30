import type { PartDef } from '../data/schemas';

/**
 * What a part is, by its id. A part made from a plain one says so in it:
 * `autocannon+twin` has a modifier, `autocannon^flakbelt` an upgrade, and
 * `autocannon+twin^flakbelt` both. Nothing in the files may have either mark.
 */

/** Before a modifier's id. */
export const MOD_MARK = '+';
/** Before an upgrade's id. */
export const UPGRADE_MARK = '^';

type Origin = Pick<PartDef, 'id' | 'base'>;

/** Whether a part is a plain one, as parts.json has it. */
export const isPlain = ({ base }: Pick<PartDef, 'base'>): boolean => base === undefined;

/**
 * Whether a part or a pattern was made from a modifier or an upgrade, and is
 * not in the files: those made have a `base`, or a mark in the id.
 */
export const isMade = ({ id, base }: { readonly id: string; readonly base?: string }): boolean =>
  base !== undefined || id.includes(MOD_MARK) || id.includes(UPGRADE_MARK);

/** The id of the plain part a part is, or was made from. */
export const plainId = ({ id, base }: Origin): string => base ?? id;

/** The id a part gets with an upgrade. */
export const upgradedId = (id: string, upgrade: string): string => `${id}${UPGRADE_MARK}${upgrade}`;

/** What an id is made of. */
export interface MadeOf {
  readonly plain: string;
  readonly mod: string | undefined;
  readonly upgrade: string | undefined;
}

export function madeOf(id: string): MadeOf {
  const [rest, upgrade] = id.split(UPGRADE_MARK) as [string, string?];
  const [plain, mod] = rest.split(MOD_MARK) as [string, string?];
  return { plain, mod, upgrade };
}
