import type { Content } from '../data/content';
import type { Family, PartDef } from '../data/schemas';
import { isSide } from './couplings';

/** Which parts go together (Phase 12): for the lean of what a run offers, and for the words of the bay. */

/** The kinds of arm a head or a back part works with. None for the other parts. */
const servesOf = (part: PartDef): readonly Family[] =>
  (part.slot === 'head' || part.slot === 'back' ? part.serves : undefined) ?? [];

/** A near sight leaves the arms that would carry you to your trigger, and only has others follow what they strike. */
const leaves = (part: PartDef, arm: PartDef): boolean =>
  part.slot === 'head' &&
  part.behaviour === 'near' &&
  part.followMs === undefined &&
  arm.slot === 'arm' &&
  (arm.saw !== undefined || arm.hook !== undefined);

const suits = (part: PartDef, arm: PartDef): boolean =>
  arm.slot === 'arm' && servesOf(part).includes(arm.family) && !leaves(part, arm);

/** Whether a head or a back part has work to do with an arm, `arms` being all there are. */
export function worksWith(part: PartDef, arm: PartDef, arms: readonly PartDef[]): boolean {
  if (!suits(part, arm)) return false;
  // A feed hands each gun the other's rounds, so it has nothing to do with one.
  const isFeed = part.slot === 'back' && part.behaviour === 'feed';
  return !isFeed || arms.filter((each) => suits(part, each)).length > 1;
}

/** Whether a part would go with any of those you wear: by its kind, or as the other half of a coupling. */
export const goesWithAny = (
  part: PartDef,
  worn: readonly PartDef[],
  { couplings, patterns }: Pick<Content, 'couplings' | 'patterns'>,
): boolean =>
  worn.some(
    (other) =>
      suits(part, other) ||
      suits(other, part) ||
      [...couplings.values()].some(
        ({ parts: [one, two] }) =>
          (isSide(one, part, patterns) && isSide(two, other, patterns)) ||
          (isSide(two, part, patterns) && isSide(one, other, patterns)),
      ),
  );
