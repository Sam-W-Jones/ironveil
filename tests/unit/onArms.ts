import type { PerSlot } from '../../src/sim/slots';

/** What the two arms have, and nothing in the slots that only some cores give to an arm. */
export const onArms = <T>(left: T | null, right: T | null = null): PerSlot<T | null> => ({
  ...{ leftArm: left, rightArm: right, head: null, back: null },
});
