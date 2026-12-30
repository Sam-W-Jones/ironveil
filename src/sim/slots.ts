/**
 * The mech's slots, and what each takes. A core may give the arms, the head or
 * the back other work (Phase 12): see slotKinds in build.ts, which every rule
 * that asks what fits goes by.
 */

/** The six slots, in the order the panel and the refit screen list them. */
export const SLOT_NAMES = ['core', 'legs', 'leftArm', 'rightArm', 'head', 'back'] as const;
export type SlotName = (typeof SLOT_NAMES)[number];

/** The kinds of part. */
export type PartKind = 'core' | 'legs' | 'arm' | 'head' | 'back';

/** The kind of part each slot takes, unless the core says otherwise. */
export const USUAL_KINDS: Readonly<Record<SlotName, PartKind>> = {
  core: 'core',
  legs: 'legs',
  leftArm: 'arm',
  rightArm: 'arm',
  head: 'head',
  back: 'back',
};

/** Whether a slot must always hold a part. A mech has no speed or heat without its core and legs. */
export const isRequired = (slot: SlotName): boolean => slot === 'core' || slot === 'legs';

/**
 * The slots a core may give to an arm or to a back part. An arm fires, and a
 * back part does its work, from whichever of them it is in, so what an arm or a
 * back part is doing is kept for each: the two arms first, left before right.
 */
export const GEAR_SLOTS = ['leftArm', 'rightArm', 'head', 'back'] as const;
export type GearSlot = (typeof GEAR_SLOTS)[number];

/** One value for each of them. */
export type PerSlot<T> = Readonly<Record<GearSlot, T>>;

/** Makes one value for each of them. */
export const perSlot = <T>(make: (slot: GearSlot) => T): Record<GearSlot, T> => ({
  leftArm: make('leftArm'),
  rightArm: make('rightArm'),
  head: make('head'),
  back: make('back'),
});
