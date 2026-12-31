import type { BackPart, HeadPart } from '../data/schemas';
import type { Family } from '../data/families';
import type { MechStats } from './build';
import { GEAR_SLOTS, type GearSlot } from './slots';
import type { GunSettings } from './weapon';

/** Which head and back parts are fitted and working, asked for by what they do. */

type HeadOf<B extends HeadPart['behaviour']> = Extract<HeadPart, { behaviour: B }>;
type BackOf<B extends BackPart['behaviour']> = Extract<BackPart, { behaviour: B }>;

/** The working head, if this is what it does. */
export const headAs = <B extends HeadPart['behaviour']>(
  { headPart }: Pick<MechStats, 'headPart'>,
  behaviour: B,
): HeadOf<B> | null => (headPart?.behaviour === behaviour ? (headPart as HeadOf<B>) : null);

/** The working back part in a slot, if this is what it does. */
export const backAs = <B extends BackPart['behaviour']>(
  { backs }: Pick<MechStats, 'backs'>,
  slot: GearSlot,
  behaviour: B,
): BackOf<B> | null =>
  backs[slot].part?.behaviour === behaviour ? (backs[slot].part as BackOf<B>) : null;

/** The first working back part that does this, and its slot. Some cores take more than one. */
export function firstBack<B extends BackPart['behaviour']>(
  stats: Pick<MechStats, 'backs'>,
  behaviour: B,
): { readonly slot: GearSlot; readonly part: BackOf<B> } | null {
  for (const slot of GEAR_SLOTS) {
    const part = backAs(stats, slot, behaviour);
    if (part) return { slot, part };
  }
  return null;
}

/** Whether a head or a back part works with this arm. An offline arm is worked with by nothing. */
export const serves = (
  { serves: families }: { readonly serves?: readonly Family[] },
  gun: GunSettings | null,
): gun is GunSettings =>
  gun !== null &&
  !gun.single &&
  gun.family !== undefined &&
  families?.includes(gun.family) === true;

/** The slots whose arms a head or a back part works with. */
export const servedBy = (
  part: { readonly serves?: readonly Family[] },
  { guns }: Pick<MechStats, 'guns'>,
): GearSlot[] => GEAR_SLOTS.filter((slot) => serves(part, guns[slot]));
