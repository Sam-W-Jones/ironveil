import { describe, expect, it } from 'vitest';
import { freshContent, freshTuning } from './heatMeasure';
import { beats, dominated, measureParts, TIER_ORDER, type Measured } from './partMeasure';

/**
 * No part may be worse than another of its slot, of its own or a lower tier,
 * in every way that counts (plan, Phase 8): all its numbers, weight and power
 * included. For cores, legs and arms nothing else is counted, so a part that
 * does something no number says is not excused by it. A head or back part
 * does one thing of its own, and only a part that does the same can beat it.
 *
 * A strange part may be worse in its numbers, as they are not what it is for.
 * It is still held to beating no other.
 */

const measured = measureParts(freshContent(), freshTuning());
const bare = (list: readonly Measured[]): Measured[] =>
  list.map((one) => ({ ...one, tags: new Set<string>() }));

const strange = new Set(measured.filter(({ part }) => part.strange).map(({ part }) => part.id));
/** The pairs [worse, better] that are at fault. */
const faults = (list: readonly Measured[]) => dominated(list).filter(([id]) => !strange.has(id));

describe('the parts of a slot', () => {
  it('leave no core, legs or arm beaten in every number by one of its tier or lower', () => {
    const numeric = measured.filter(({ part }) => ['core', 'legs', 'arm'].includes(part.slot));
    expect(faults(bare(numeric))).toEqual([]);
  });

  it('leave no head or back part beaten by one that does what it does', () => {
    expect(faults(measured.filter(({ part }) => ['head', 'back'].includes(part.slot)))).toEqual([]);
  });

  it('can see a part that is worse in every way', () => {
    const [first] = measured.filter(({ part }) => part.slot === 'core');
    const worse: Measured = {
      ...first!,
      numbers: Object.fromEntries(Object.entries(first!.numbers).map(([k, v]) => [k, v - 1])),
    };
    expect(beats(first!, worse)).toBe(true);
    expect(beats(worse, first!)).toBe(false);
    expect(TIER_ORDER).toHaveLength(4);
  });
});
