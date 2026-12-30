import type { Content } from '../data/content';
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

/**
 * What a build looks like, from its parts' models. A mech with no head part
 * still has its core's own head, with nothing lit in it.
 */
export function wearOf(build: Build, content: Content): MechChoice {
  const core = partOf(content, build.core, 'core').model.frame;
  const legs = partOf(content, build.legs, 'legs').model;
  const four = legs.gait === 'quad';
  const arm = (id: string | null) => (id === null ? null : partOf(content, id, 'arm').model);
  return {
    body: {
      core,
      // Four legs carry the waist just as high as the Kestrel's two.
      legs: four ? 'kestrel' : legs.frame,
      ...(four && { four }),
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
