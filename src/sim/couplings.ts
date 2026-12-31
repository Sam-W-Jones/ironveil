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
  /** Every slot whose part is its first, and its second. */
  readonly sides: readonly [readonly SlotName[], readonly SlotName[]];
}

/** Whether a part is one of a coupling's two. An upgraded or modified one is the plain one still. */
export function isSide(
  { part: id, family, bursts }: CouplingSide,
  part: PartDef,
  patterns: Content['patterns'],
): boolean {
  if (bursts) return doesBurst(part, patterns);
  if (id === undefined) return part.slot === 'arm' && part.family === family;
  return (part.base ?? part.id) === id;
}

/** Whether what a part fires, throws or sends off bursts, always or now and then. */
export function doesBurst(part: PartDef, patterns: Content['patterns']): boolean {
  const does = (id: string | undefined): boolean =>
    id !== undefined && patterns.get(id)?.burst !== undefined;
  if (part.slot === 'back') return part.behaviour === 'cradle' && does(part.expend?.patternId);
  if (part.slot !== 'arm') return false;
  const { patternId, every, charge, ball } = part;
  return (
    ball?.burst !== undefined || does(patternId) || does(every?.patternId) || does(charge?.full)
  );
}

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
export function couplingsAmong(
  parts: Parts,
  { couplings, patterns }: Pick<Content, 'couplings' | 'patterns'>,
): Coupled[] {
  const found: Coupled[] = [];
  const slotsOf = (side: CouplingSide): SlotName[] =>
    SLOT_NAMES.filter((slot) => {
      const part = parts[slot];
      return part !== null && isSide(side, part, patterns);
    });
  for (const def of couplings.values()) {
    const [ones, others] = [slotsOf(def.parts[0]), slotsOf(def.parts[1])];
    for (const one of ones) {
      const other = others.find((slot) => slot !== one);
      if (other === undefined) continue;
      found.push({ def, slots: [one, other], sides: [ones, others] });
      break;
    }
  }
  return found;
}

/** The parts with what their couplings set on them. A part in none of them is the same object. */
export function coupled(parts: Parts, held: readonly Coupled[]): Parts {
  if (held.length === 0) return parts;
  const made: Record<SlotName, PartDef | null> = { ...parts };
  for (const { def, sides } of held) {
    const [first, second] = def.parts;
    const [ones, others] = sides;
    // Each needs a partner that is not itself, as with two of one part.
    const pairsUp = (slot: SlotName, with_: readonly SlotName[]): boolean =>
      with_.some((o) => o !== slot);
    for (const slot of ones) {
      if (pairsUp(slot, others)) made[slot] = withSide(made[slot]!, first);
    }
    for (const slot of others) {
      if (!ones.includes(slot) && pairsUp(slot, ones)) made[slot] = withSide(made[slot]!, second);
    }
  }
  return made;
}
