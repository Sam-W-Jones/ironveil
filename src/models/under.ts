import { CRAWLER } from './crawler';
import type { UnderId } from './frame';
import type { MachineModel } from './machine';
import { FOUR_LEGS } from './quadLegs';
import { SIX_LEGS } from './sixLegs';

/** What a mech can stand on in place of two legs. Each is a machine of its own with a hip frame for a body. */
export const UNDERS: Readonly<Record<UnderId, MachineModel>> = {
  quad: FOUR_LEGS,
  six: SIX_LEGS,
  tracks: CRAWLER,
};
