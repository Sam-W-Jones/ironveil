import type { Content } from '../data/content';
import type { CouplingDef, CouplingSide, PartDef } from '../data/schemas';
import { layOn, type Loose } from './lay';
import { SLOT_NAMES, type SlotName } from './slots';
import { countOne, type Tally } from './tally';

/**
 * Couplings (Phase 12): two parts that do something together. One holds while
 * both are fitted and working, whatever has been made of either, and lays its
 * fields over them as they go into the mech's numbers.
 */

/** A coupling that holds, and the two slots it is between. */
export interface Coupled {
  readonly def: CouplingDef;
  readonly slots: readonly [SlotName, SlotName];
}

/** Whether a part is one of a coupling's two. An upgraded or modified one is the plain one still. */
export const isSide = ({ part: id, family }: CouplingSide, part: PartDef): boolean =>
  id === undefined ? part.slot === 'arm' && part.family === family : (part.base ?? part.id) === id;

/** A part with what its side of a coupling sets on it. */
export function withSide<T extends PartDef>(part: T, { set }: CouplingSide): T {
  if (Object.keys(set).length === 0) return part;
  const made = structuredClone(part);
  layOn(made as unknown as Loose, set);
  return made;
}

type Parts = Readonly<Record<SlotName, PartDef | null>>;

/** Notes the couplings a mech has, once each in a run, for the record. */
export function noteCouplings(tally: Tally, held: readonly Coupled[]): void {
  for (const { def } of held) {
    if (tally.couplingsOf[def.id] === undefined) countOne(tally.couplingsOf, def.id);
  }
}

/** The parts of a build, slot by slot, with those that work and those that do not told apart by the caller. */
export function couplingsAmong(parts: Parts, { couplings }: Pick<Content, 'couplings'>): Coupled[] {
  const found: Coupled[] = [];
  for (const def of couplings.values()) {
    const [ones, others] = def.parts.map((side) =>
      SLOT_NAMES.filter((slot) => {
        const part = parts[slot];
        return part !== null && isSide(side, part);
      }),
    );
    for (const one of ones) {
      const other = others.find((slot) => slot !== one);
      if (other === undefined) continue;
      found.push({ def, slots: [one, other] });
      break;
    }
  }
  return found;
}

/** The parts with what their couplings set on them. A part in none of them is the same object. */
export function coupled(parts: Parts, held: readonly Coupled[]): Parts {
  if (held.length === 0) return parts;
  const made: Record<SlotName, PartDef | null> = { ...parts };
  for (const { def } of held) {
    const [first, second] = def.parts;
    const slotsOf = (side: typeof first): SlotName[] =>
      SLOT_NAMES.filter((slot) => parts[slot] !== null && isSide(side, parts[slot]));
    const [ones, others] = [slotsOf(first), slotsOf(second)];
    // Each needs a partner that is not itself, as with two of one part.
    const pairsUp = (slot: SlotName, with_: SlotName[]): boolean => with_.some((o) => o !== slot);
    for (const slot of ones) {
      if (pairsUp(slot, others)) made[slot] = withSide(made[slot]!, first);
    }
    for (const slot of others) {
      if (!ones.includes(slot) && pairsUp(slot, ones)) made[slot] = withSide(made[slot]!, second);
    }
  }
  return made;
}
