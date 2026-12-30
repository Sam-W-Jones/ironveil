import * as z from 'zod';
import { ContentError } from './checks';
import type { Loose, Target } from './modEffects';
import { PartDefSchema, PatternDefSchema, type PartDef, type PatternDef } from './schemas';

/** What is the same in making a part from another, whether by a modifier (mods.ts) or an upgrade (upgrades.ts). */

/** A made part, and the pattern made for it if it is a gun. */
export interface MadePart {
  readonly part: PartDef;
  readonly pattern: PatternDef | undefined;
}

/** A plain part, and the pattern it fires, as copies to change. */
export function copyOf(plain: PartDef, patterns: ReadonlyMap<string, PatternDef>): Target {
  const own = plain.slot === 'arm' ? patterns.get(plain.patternId ?? '') : undefined;
  return { part: structuredClone(plain) as Loose, pattern: own && structuredClone(own) };
}

/** Whether anything at all sets two of them apart. */
export const differs = (a: Target, b: Target): boolean => JSON.stringify(a) !== JSON.stringify(b);

/** What a made part says of where it came from. */
export interface Origin {
  /** What its id, and its pattern's, get after the plain one's. */
  readonly mark: string;
  readonly name: string;
  readonly mod?: string;
  readonly upgrade?: string;
  /** The plain part's id. */
  readonly base: string;
}

/** Names a part that has been changed, and puts it and its pattern through the checks that parts.json's go through. */
export function finish(
  { part, pattern }: Target,
  { mark, ...said }: Origin,
  where: string,
): MadePart {
  Object.assign(part, said, { id: `${said.base}${mark}` });
  if (pattern) {
    pattern.id = `${String(pattern.id)}${mark}`;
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
