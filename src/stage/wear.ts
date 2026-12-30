import type { Content } from '../data/content';
import type { Gait } from '../data/partSchemas';
import type { LegJets } from '../models/forms/legJets';
import type { UnderId } from '../models/frame';
import type { MechChoice, MechSlot } from '../models/mech';
import { isVeilTouched, partOf, SLOT_NAMES, type Build, type SlotName } from '../sim/build';

/** The model's name for each of the game's slots. */
export const MODEL_SLOT: Readonly<Record<SlotName, MechSlot>> = {
  core: 'core',
  legs: 'legs',
  leftArm: 'left',
  rightArm: 'right',
  head: 'head',
  back: 'back',
};

/** What a mech stands on in place of two legs, for the legs that are not a pair. */
export const UNDER_OF: Readonly<Partial<Record<Gait, UnderId>>> = {
  quad: 'quad',
  six: 'six',
  tracks: 'tracks',
};

/** What a pair of legs flies on. */
export const JETS_OF: Readonly<Partial<Record<Gait, LegJets>>> = {
  fly: 'bell',
  hover: 'skirt',
  dart: 'needle',
  slip: 'slip',
};

/**
 * What a build looks like, from its parts' models. A mech with no head part
 * still has its core's own head, with nothing lit in it.
 */
export function wearOf(build: Build, content: Content): MechChoice {
  const core = partOf(content, build.core, 'core').model.frame;
  const legs = partOf(content, build.legs, 'legs').model;
  const under = UNDER_OF[legs.gait];
  const jets = JETS_OF[legs.gait];
  const arm = (id: string | null) => (id === null ? null : partOf(content, id, 'arm').model);
  return {
    body: {
      core,
      // What is not a pair of legs is measured from the Kestrel's waist.
      legs: under ? 'kestrel' : legs.frame,
      ...(under ? { under } : { jets }),
      head: build.head === null ? core : partOf(content, build.head, 'head').model.frame,
    },
    left: arm(build.leftArm),
    right: arm(build.rightArm),
    back: build.back === null ? null : partOf(content, build.back, 'back').model.form,
    veiled: SLOT_NAMES.filter((slot) => {
      const part = content.parts.get(build[slot] ?? '');
      return part !== undefined && isVeilTouched(part);
    }).map((slot) => MODEL_SLOT[slot]),
  };
}
