import * as z from 'zod';
import { isSide, withSide } from '../sim/couplings';
import { isPlain } from '../sim/madeParts';
import { check, ContentError, indexById } from './checks';
import { CouplingDefSchema, type CouplingDef, type CouplingSide } from './couplingSchemas';
import { PartDefSchema, type PartDef, type PatternDef } from './schemas';

/** Reading couplings.json: src/sim/couplings.ts says when each holds. */

/** What there is to be a side of one. */
interface Known {
  readonly parts: ReadonlyMap<string, PartDef>;
  readonly patterns: ReadonlyMap<string, PatternDef>;
}

/** The plain parts a side may be. What is made of one is as good, and has the same fields. */
const partsOf = (side: CouplingSide, { parts, patterns }: Known): PartDef[] =>
  [...parts.values()].filter((part) => isPlain(part) && isSide(side, part, patterns));

/** Reads the file, and checks that each side's fields make a whole part of every part it may be. */
export function readCouplings(file: unknown, known: Known): Map<string, CouplingDef> {
  const defs = indexById('couplings.json', z.array(CouplingDefSchema), file);
  for (const { id, parts: sides } of defs.values()) {
    for (const side of sides) {
      const fits = partsOf(side, known);
      if (fits.length === 0) {
        throw new ContentError(`couplings.json: ${id} is for "${side.part}", which is no part`);
      }
      for (const part of fits) {
        const made = withSide(part, side);
        const whole = check(`couplings.json: ${id} on ${part.id}`, PartDefSchema, made);
        // Nothing fills a gap in play, so nothing may be left to a default.
        if (JSON.stringify(sorted(whole)) === JSON.stringify(sorted(made))) continue;
        throw new ContentError(`couplings.json: ${id} leaves something out on ${part.id}`);
      }
    }
  }
  return defs;
}

/** Whether each side still makes a part of every part it may be, once a number has been changed in the panel. */
export const isSound = ({ parts: sides }: CouplingDef, known: Known): boolean =>
  sides.every((side) =>
    partsOf(side, known).every((part) => PartDefSchema.safeParse(withSide(part, side)).success),
  );

/** The same fields in one order, however deep, so that two can be compared. */
const sorted = (value: unknown): unknown =>
  typeof value !== 'object' || value === null || Array.isArray(value)
    ? value
    : Object.fromEntries(
        Object.entries(value)
          .filter(([, inner]) => inner !== undefined)
          .sort(([a], [b]) => (a < b ? -1 : 1))
          .map(([key, inner]) => [key, sorted(inner)]),
      );
