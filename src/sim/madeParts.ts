import type { PartDef } from '../data/schemas';

/** Whether a part is a plain one, as parts.json has it. */
export const isPlain = ({ base }: Pick<PartDef, 'base'>): boolean => base === undefined;

/**
 * Whether a part or a pattern was made from a modifier, and is not in the
 * files: the parts and patterns made have a `base`, or a `+` in the id.
 */
export const isMade = ({ id, base }: { readonly id: string; readonly base?: string }): boolean =>
  base !== undefined || id.includes('+');

/** The id of the plain part a part is, or was made from. */
export const plainId = ({ id, base }: Pick<PartDef, 'id' | 'base'>): string => base ?? id;
